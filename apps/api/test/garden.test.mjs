import assert from 'node:assert/strict';
import http from 'node:http';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { createAccountStore } from '@chanh-dien/accounts';
import { internalKey } from '@chanh-dien/session-token';
import { handleApiRequest } from '../server.mjs';
import { openGardenStore } from '../garden.mjs';

// Phần hỏi tuổi + đồng ý điều khoản bắt buộc khi đăng ký qua API.
const SIGNUP = { birthYear: 1990, birthMonth: 5, acceptTerms: true };

const SECRET = 'test-secret-with-at-least-thirty-two-characters';

async function request(options, method, url, { body, headers = {} } = {}) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  Object.assign(req, { method, url, headers: { host: 'chanh-dien.test', ...headers } });
  const res = {
    status: 0,
    headers: {},
    body: '',
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); return this; },
    end(chunk = '') { this.body += chunk; },
  };
  await handleApiRequest(req, res, options);
  return { status: res.status, headers: res.headers, json: res.body ? JSON.parse(res.body) : null };
}

function setup(extra = {}) {
  const accounts = createAccountStore();
  return { secret: SECRET, accounts, garden: openGardenStore(accounts, 'America/Los_Angeles'), ...extra };
}

async function signUp(options, username) {
  const response = await request(options, 'POST', '/api/v1/auth/register', { body: { username, password: 'matkhau123', ...SIGNUP, displayName: username } });
  return response.headers['set-cookie'].split(';')[0];
}

async function waitFor(predicate, timeoutMs = 3_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Hết ${timeoutMs} ms vẫn chưa nhận đủ tin realtime`);
}

const closeServer = (server) => new Promise((resolve, reject) => {
  if (!server.listening) return resolve();
  server.close((error) => (error ? reject(error) : resolve()));
});

let serial = 0;
const key = () => `test-key-${(serial += 1).toString().padStart(6, '0')}`;

test('vườn: khách xem được 50 luống nhưng không gieo / mua được', async () => {
  const options = setup();
  const view = await request(options, 'GET', '/api/v1/garden');
  assert.equal(view.status, 200);
  assert.equal(view.json.plots.length, 50);
  assert.equal(view.json.plants.apple.seedPrice, 10);
  assert.equal((await request(options, 'POST', '/api/v1/garden/buy', { body: { plantType: 'apple', quantity: 1 }, headers: { 'idempotency-key': key() } })).status, 401);
  assert.equal((await request(options, 'GET', '/api/v1/garden/me')).status, 401);
});

test('API nội bộ công việc: cần khóa máy, cộng xu idempotent và áp giới hạn ngày', async () => {
  const options = setup();
  const accountId = options.accounts.register({ username: 'cong.viec', password: 'matkhau123', displayName: 'Công Việc' }).account.id;
  const url = '/internal/chores/reward';
  const denied = await request(options, 'POST', url, { body: { accountId, chore: 'sweep', key: 'chore-api-1' } });
  assert.equal(denied.status, 403);
  const headers = { 'x-internal-key': internalKey(SECRET) };
  const first = await request(options, 'POST', url, { body: { accountId, chore: 'sweep', key: 'chore-api-1' }, headers });
  assert.deepEqual([first.status, first.json.reward, first.json.count], [200, 20, 1]);
  const replay = await request(options, 'POST', url, { body: { accountId, chore: 'sweep', key: 'chore-api-1' }, headers });
  assert.equal(replay.json.replayed, true);
  await request(options, 'POST', url, { body: { accountId, chore: 'sweep', key: 'chore-api-2' }, headers });
  await request(options, 'POST', url, { body: { accountId, chore: 'sweep', key: 'chore-api-3' }, headers });
  const capped = await request(options, 'POST', url, { body: { accountId, chore: 'sweep', key: 'chore-api-4' }, headers });
  assert.deepEqual([capped.json.reward, capped.json.count, capped.json.limited], [0, 3, true]);
  assert.equal(options.garden.me(accountId).coins, 110);
});

test('vườn: thao tác cần khóa idempotency, cùng origin; số liệu do server quyết định', async () => {
  const options = setup();
  const cookie = await signUp(options, 'an.lac');
  const noKey = await request(options, 'POST', '/api/v1/garden/buy', { body: { plantType: 'apple', quantity: 1 }, headers: { cookie } });
  assert.equal(noKey.json.code, 'IDEMPOTENCY_KEY_REQUIRED');
  const foreign = await request(options, 'POST', '/api/v1/garden/buy', { body: { plantType: 'apple', quantity: 1 }, headers: { cookie, origin: 'https://evil.example', 'idempotency-key': key() } });
  assert.equal(foreign.status, 403);
  // Client gửi kèm số dư / chủ luống giả: bị bỏ qua.
  const idem = key();
  const bought = await request(options, 'POST', '/api/v1/garden/buy', { body: { plantType: 'apple', quantity: 2, coins: 99999, owner: 'x' }, headers: { cookie, 'idempotency-key': idem } });
  assert.equal(bought.status, 200);
  assert.equal(bought.json.me.coins, 30);
  const replay = await request(options, 'POST', '/api/v1/garden/buy', { body: { plantType: 'apple', quantity: 2 }, headers: { cookie, 'idempotency-key': idem } });
  assert.equal(replay.json.replayed, true);
  assert.equal(replay.json.me.coins, 30, 'gửi lại không trừ lần hai');
  const me = await request(options, 'GET', '/api/v1/garden/me', { headers: { cookie } });
  assert.deepEqual(me.json.me.seeds, { apple: 2 });
  // Xu khởi đầu, mua hạt, quà chào mừng (tặng ở lần đọc /garden/me đầu tiên).
  assert.equal(me.json.history.length, 3);
});

test('quà chào mừng: lần đọc /garden/me đầu tiên trong ngày tặng 500 xu (tối đa 4 ngày), kèm welcomeGift trong 24 giờ', async () => {
  const options = setup();
  const cookie = await signUp(options, 'qua.moi');
  const first = await request(options, 'GET', '/api/v1/garden/me', { headers: { cookie } });
  assert.equal(first.status, 200);
  assert.equal(first.json.me.coins, 50 + 500, 'số xu trả về đã gồm quà');
  const { at, ...gift } = first.json.welcomeGift;
  assert.deepEqual(gift, { coins: 500, part: 1, days: 4 });
  assert.ok(Math.abs(at - Date.now()) < 5_000);
  assert.deepEqual(first.json.history.map((row) => [row.kind, row.plantType, row.amount, row.quantity]), [['grant', 'welcome', 500, 1], ['grant', null, 50, null]]);
  // Tải lại / trang khác cùng ngày: không tặng thêm, vẫn báo quà (trang tự nhớ đã hiện) để lần tặng rơi vào yêu cầu khác vẫn hiện được.
  const again = await request(options, 'GET', '/api/v1/garden/me', { headers: { cookie } });
  assert.equal(again.json.me.coins, 550);
  assert.deepEqual(again.json.welcomeGift, first.json.welcomeGift);
  // Lần nhận cuối đã quá 24 giờ và đủ 4 phần: không kèm nữa, không tặng thêm.
  const accountId = options.accounts.login({ username: 'qua.moi', password: 'matkhau123' }).account.id;
  options.accounts.database.prepare('UPDATE coin_wallets SET welcome_parts = 4, welcome_at = ? WHERE account_id = ?').run(Date.now() - 25 * 3_600_000, accountId);
  const later = await request(options, 'GET', '/api/v1/garden/me', { headers: { cookie } });
  assert.equal(later.json.welcomeGift, undefined);
  assert.equal(later.json.me.coins, 550);
});

test('vườn: gieo / tưới báo MỌI máy realtime kèm mốc thứ tự; người thứ hai không chiếm được luống', async () => {
  const received = [];
  // Hai máy realtime (production chạy 4001 + 4002): phòng nằm ở máy nào cũng phải nhận tin.
  const nodes = [0, 1].map((node) => http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      received.push({ node, url: req.url, key: req.headers['x-internal-key'], body: JSON.parse(raw) });
      res.end('{}');
    });
  }));
  await Promise.all(nodes.map((node) => new Promise((resolve) => node.listen(0, '127.0.0.1', resolve))));
  let planted;
  let watered;
  try {
    const urls = nodes.map((node) => `http://127.0.0.1:${node.address().port}`);
    const options = setup({ realtimeInternalUrl: urls[0], realtimeBroadcastUrls: urls.join(',') });
    const an = await signUp(options, 'an.lac');
    const binh = await signUp(options, 'binh.an');
    for (const cookie of [an, binh]) await request(options, 'POST', '/api/v1/garden/buy', { body: { plantType: 'orange', quantity: 1 }, headers: { cookie, 'idempotency-key': key() } });
    const before = await request(options, 'GET', '/api/v1/garden');
    planted = await request(options, 'POST', '/api/v1/garden/plant', { body: { plotId: 4, plantType: 'orange' }, headers: { cookie: an, 'idempotency-key': key() } });
    assert.equal(planted.status, 200);
    const taken = await request(options, 'POST', '/api/v1/garden/plant', { body: { plotId: 4, plantType: 'orange' }, headers: { cookie: binh, 'idempotency-key': key() } });
    assert.equal(taken.status, 409);
    assert.equal(taken.json.code, 'PLOT_TAKEN');
    watered = await request(options, 'POST', '/api/v1/garden/water', { body: { plotId: 4 }, headers: { cookie: binh, 'idempotency-key': key() } });
    assert.equal(watered.json.plots[0].crop.stage, 'sprout');
    // Mốc tăng dần theo thứ tự thao tác: tải vườn < gieo < tưới; câu trả lời cho người bấm cũng có mốc.
    assert.ok(Number.isInteger(before.json.at) && before.json.at < planted.json.at && planted.json.at < watered.json.at);
    // Gửi realtime là việc nền: CI tải cao không đảm bảo xong trong một khoảng ngủ cố định 100 ms.
    await waitFor(() => nodes.every((_, node) => received.filter((item) => item.node === node).length >= 2));
  } finally {
    await Promise.all(nodes.map(closeServer));
  }
  for (const node of [0, 1]) {
    // Hai fetch chạy độc lập nên thứ tự tới qua mạng có thể đảo; `at` mới là thứ tự trạng thái mà client sử dụng.
    const mine = received.filter((item) => item.node === node).sort((a, b) => a.body.at - b.body.at);
    assert.deepEqual(mine.map((item) => [item.url, item.body.effect?.kind]), [['/internal/garden', 'plant'], ['/internal/garden', 'water']], `máy ${node + 1} nhận đủ tin`);
    assert.deepEqual(mine.map((item) => item.body.at), [planted.json.at, watered.json.at]);
    assert.equal(mine[0].body.plots[0].crop.ownerName, 'an.lac');
    assert.ok(mine[0].key, 'gọi realtime có khóa nội bộ');
  }
});

test('API nội bộ bot làm vườn: cần khóa máy, gieo luống trống và báo realtime', async () => {
  const notified = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    notified.push({ url: String(url), body: JSON.parse(init.body) });
    return new Response('{}');
  };
  try {
    const options = setup({ realtimeInternalUrl: 'http://realtime.test' });
    const url = '/internal/garden/bot';
    assert.equal((await request(options, 'POST', url, { body: { op: 'task', name: 'Minh Tâm' } })).status, 403);
    const headers = { 'x-internal-key': internalKey(SECRET) };
    const task = await request(options, 'POST', url, { body: { op: 'task', name: 'Minh Tâm' }, headers });
    assert.equal(task.status, 200);
    assert.equal(task.json.task.action, 'plant');
    const done = await request(options, 'POST', url, { body: { op: 'act', name: 'Minh Tâm', ...task.json.task }, headers });
    assert.equal(done.status, 200);
    assert.equal(done.json.plots[0].crop.ownerName, 'Minh Tâm');
    assert.deepEqual(notified.at(-1).body.effect, { plotId: task.json.task.plotId, kind: 'plant', by: 'Minh Tâm' });
    assert.equal((await request(options, 'POST', url, { body: { op: 'act', name: 'Minh Tâm', ...task.json.task }, headers })).json.code, 'PLOT_TAKEN');
    assert.equal((await request(options, 'POST', url, { body: { op: 'act', name: '', action: 'plant', plotId: 1, plantType: 'apple' }, headers })).status, 400);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
