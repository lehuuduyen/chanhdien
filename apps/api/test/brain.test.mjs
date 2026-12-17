import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { createAccountStore } from '@chanh-dien/accounts';
import { createSessionToken, internalKey } from '@chanh-dien/session-token';
import { createBrainStore } from '../brain.mjs';
import { bellReverse, BELL_START, BRAIN_GAMES, BRAIN_LIMITS, BRAIN_SLACK_MS, buildPuzzle, DAILY_KINDS, DUEL_ITEMS, gradePuzzle, HARD_LEVEL, HARD_SHARE, IQ_ITEMS, IQ_KINDS, IQ_PER_KIND, IQ_PERCENT_MIN, IQ_PRIOR, IQ_SAMPLE_MIN, iqIndex, NUMFIG_RULES, NUMGRID_RULES, percentileOf, QUIZ_ITEMS, SPEED_ITEMS } from '../brain-puzzles.mjs';
import { handleApiRequest } from '../server.mjs';

const SECRET = 'test-secret-with-at-least-thirty-two-characters';

async function request(options, method, url, { body, headers = {} } = {}) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  Object.assign(req, { method, url, headers: { host: 'chanh-dien.test', ...headers } });
  const res = {
    status: 0, headers: {}, body: '',
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); return this; },
    end(chunk = '') { this.body += chunk; },
  };
  await handleApiRequest(req, res, options);
  return { status: res.status, json: res.body ? JSON.parse(res.body) : null };
}

function setup() {
  const clock = { now: Date.UTC(2026, 10, 20, 18, 0) };
  const accounts = createAccountStore();
  const brain = createBrainStore({ db: accounts.database, secret: SECRET, now: () => clock.now, timeZone: 'America/Los_Angeles' });
  const options = { secret: SECRET, accounts, brain };
  const cookieOf = (username, displayName) => {
    const account = accounts.register({ username, password: 'matkhau123', displayName }).account;
    return `cd_session=${createSessionToken({ accountId: account.id, version: account.sessionVersion ?? 0 }, SECRET)}`;
  };
  const an = cookieOf('an.tritue', 'An');
  const binh = cookieOf('binh.tritue', 'Bình');
  const post = (action, body, cookie = an) => request(options, 'POST', `/api/v1/brain/${action}`, { body, headers: cookie ? { cookie } : {} });
  const view = async (cookie = an) => (await request(options, 'GET', '/api/v1/brain', { headers: cookie ? { cookie } : {} })).json;
  const seedOf = (roundId) => accounts.database.prepare('SELECT seed FROM brain_rounds WHERE id = ?').get(roundId).seed;
  // Một lượt: ra đề, chờ waitMs, nộp bài (answers(problem, solution) → mảng nộp).
  const play = async (game, answers, { waitMs = 20_000, cookie = an } = {}) => {
    const round = await post('round', { game }, cookie);
    assert.equal(round.status, 200, JSON.stringify(round.json));
    const solution = buildPuzzle(game, seedOf(round.json.roundId)).answers;
    clock.now += waitMs;
    const answer = await post('answer', { roundId: round.json.roundId, answers: answers(solution, round.json.problem) }, cookie);
    return { round: round.json, answer };
  };
  return { clock, options, accounts, post, view, play, an, binh };
}

// Ma trận: với ô cuối là phương án `option`, mỗi thuộc tính phải theo một luật (cả bảng giống nhau, mỗi hàng giống nhau,
// mỗi cột giống nhau, mỗi hàng / cột đủ 3 giá trị khác nhau, hoặc số lượng cột 3 = cột 1 + cột 2). Viết riêng ở test,
// không dùng hàm của bộ sinh đề.
function matrixValid(cells, option) {
  const grid = [...cells, option];
  if (!grid.every((cell) => cell.f === grid[0].f)) return false;
  return ['s', 'c', 'n', 'z'].every((attr) => {
    const at = (r, k) => grid[r * 3 + k][attr];
    const rows = [0, 1, 2].map((r) => [0, 1, 2].map((k) => at(r, k)));
    const cols = [0, 1, 2].map((k) => [0, 1, 2].map((r) => at(r, k)));
    const same = (list) => list.every((value) => value === list[0]);
    const distinct = (list) => new Set(list).size === 3;
    if (same(grid.map((cell) => cell[attr]))) return true;
    if (rows.every(same) && distinct(rows.map((row) => row[0]))) return true;
    if (cols.every(same) && distinct(cols.map((col) => col[0]))) return true;
    if (rows.every(distinct) && cols.every(distinct) && new Set(grid.map((cell) => cell[attr])).size === 3) return true;
    if (attr === 'n' && rows.every((row) => row[2] === row[0] + row[1])) return true;
    return false;
  });
}

// Xoay hình: các dạng xoay 90° của một hình ô vuông, so bằng chuỗi sau khi dời về góc.
function turnsOf(shape) {
  const key = (cells) => {
    const minX = Math.min(...cells.map(([x]) => x));
    const minY = Math.min(...cells.map(([, y]) => y));
    return cells.map(([x, y]) => `${x - minX},${y - minY}`).sort().join(';');
  };
  const out = [];
  let cells = shape;
  for (let turn = 0; turn < 4; turn += 1) {
    out.push(key(cells));
    cells = cells.map(([x, y]) => [-y, x]);
  }
  return { key, out };
}

const ATTRS5 = ['s', 'c', 'n', 'z', 'f'];

// Tương quan hình: thuộc tính nào đổi từ A sang B thì C phải giống A ở thuộc tính đó (đọc được "đổi X thành Y" mà không
// cần thứ tự ẩn); đáp án là C với các thuộc tính đó lấy giá trị của B. Trả null nếu đề vi phạm điều kiện.
function analogyAnswer(item) {
  const out = {};
  for (const attr of ATTRS5) {
    if (item.a[attr] !== item.b[attr]) {
      if (item.c[attr] !== item.a[attr]) return null;
      out[attr] = item.b[attr];
    } else out[attr] = item.c[attr];
  }
  return out;
}

// Khác loại: hình i "lẻ" nếu 4 hình còn lại cùng một giá trị ở một thuộc tính còn i khác.
const oddOnes = (cells) => cells.map((_, index) => index).filter((index) => ATTRS5.some((attr) => {
  const rest = cells.filter((_, other) => other !== index).map((cell) => cell[attr]);
  return new Set(rest).size === 1 && cells[index][attr] !== rest[0];
}));

// Dãy hình: mỗi vật đi đều một bước (mod 8) qua 4 khung; khung kế tiếp suy từ bước đó. null nếu bước không đều.
function figseqNext(frames) {
  const out = {};
  for (const key of ['d', 't', 'r']) {
    const values = frames.map((frame) => frame[key]);
    if (values.every((value) => value === null)) {
      out[key] = null;
      continue;
    }
    const step = (values[1] - values[0] + 8) % 8;
    if (!values.every((value, index) => index === 0 || (value - values[index - 1] + 8) % 8 === step)) return null;
    out[key] = (values.at(-1) + step) % 8;
  }
  return out;
}

// Mã chữ: cách hiểu giữ thứ tự / đảo ngược, độ dời từng vị trí phải có quy luật (xen kẽ hoặc cấp số cộng).
function codeAnswers(item) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const answers = new Set();
  for (const reverse of [false, true]) {
    const order = (word) => (reverse ? [...word].reverse() : [...word]);
    const offsets = order(item.word).map((letter, index) => abc.indexOf(item.coded[index]) - abc.indexOf(letter));
    const alternating = offsets.every((value, index) => value === offsets[index % 2]);
    const arithmetic = offsets.every((value, index) => index === 0 || value - offsets[index - 1] === offsets[1] - offsets[0]);
    if (!alternating && !arithmetic) continue;
    const letters = order(item.target).map((letter, index) => abc[abc.indexOf(letter) + offsets[index]]);
    answers.add(letters.every(Boolean) ? letters.join('') : null);
  }
  return answers;
}

// Cân hình: vét mọi trọng lượng nguyên dương 1–12; đề hợp lý phải có đúng một bộ nghiệm và một giá trị đích.
function balanceSolutions(item) {
  const solutions = [];
  const weights = Array(item.symbols.length).fill(1);
  const total = (icons) => icons.reduce((sum, icon) => sum + weights[icon], 0);
  const visit = (index) => {
    if (index < weights.length) {
      for (let value = 1; value <= 12; value += 1) {
        weights[index] = value;
        visit(index + 1);
      }
      return;
    }
    if (item.equations.every((equation) => total(equation.icons) === equation.total)) solutions.push({ weights: [...weights], target: total(item.target) });
  };
  visit(0);
  return solutions;
}

// Tính nhẩm: tự tính biểu thức (không dùng hàm của bộ sinh đề).
const mathValue = (text) => Function(`return ${text.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/(\d+)²/g, '($1*$1)').replace(/(\d+)%/g, '($1/100)')}`)();

test('trí tuệ: đề sinh từ seed — cùng seed cùng đề, phương án không trùng, mỗi câu chỉ một đáp án', () => {
  for (const game of [...BRAIN_GAMES, 'iq']) {
    assert.deepEqual(buildPuzzle(game, 12345), buildPuzzle(game, 12345), game);
    assert.notDeepEqual(buildPuzzle(game, 12345).problem, buildPuzzle(game, 54321).problem, game);
  }
  for (let seed = 1; seed <= 300; seed += 1) {
    for (const game of ['iq', 'matrix', 'series', 'duel']) {
      const { problem, answers } = buildPuzzle(game, seed * 104729);
      problem.items.forEach((item, index) => {
        const where = `${game} seed ${seed} câu ${index} (${item.kind})`;
        assert.equal(new Set(item.options.map((option) => JSON.stringify(option))).size, item.options.length, where);
        assert.equal(item.options.length, item.kind === 'matrix' ? 6 : item.kind === 'oddone' ? 5 : 4, where);
        assert.ok(!('answer' in item), 'đề gửi trình duyệt không có đáp án');
        if (item.kind === 'matrix') {
          const valid = item.options.map((option) => matrixValid(item.cells, option));
          assert.equal(valid.filter(Boolean).length, 1, `${where}: chỉ một phương án hợp luật`);
          assert.equal(valid.indexOf(true), answers[index], where);
        }
        if (item.kind === 'rotation') {
          const { key, out } = turnsOf(item.shape);
          const isTurn = item.options.map((option) => out.includes(key(option)));
          assert.equal(isTurn.filter(Boolean).length, 1, `${where}: chỉ một phương án là hình xoay`);
          assert.equal(isTurn.indexOf(true), answers[index], where);
          assert.notEqual(key(item.options[answers[index]]), key(item.shape), `${where}: đáp án phải xoay thật`);
        }
        if (item.kind === 'numgrid') {
          const rows = [item.cells.slice(0, 3), item.cells.slice(3, 6)];
          const [a, b] = item.cells.slice(6, 8);
          const sum = rows[0][0] + rows[0][1] + rows[0][2];
          const fits = Object.values(NUMGRID_RULES).filter((rule) => rows.every(([x, y, z]) => rule(x, y) === z)).map((rule) => rule(a, b));
          if (rows.every((row) => row[0] + row[1] + row[2] === sum)) fits.push(sum - a - b);
          assert.ok(fits.length >= 1, `${where}: có phép khớp hai hàng đầu`);
          assert.ok(fits.every((value) => value === item.options[answers[index]]), `${where}: mọi cách hiểu cùng một đáp án`);
        }
        if (item.kind === 'analogy') {
          const expected = analogyAnswer(item);
          assert.ok(expected, `${where}: C giống A ở mọi thuộc tính A → B có đổi`);
          assert.notDeepEqual(item.c, item.a, `${where}: C khác A`);
          const expectedKey = JSON.stringify(ATTRS5.map((attr) => expected[attr]));
          const keys = item.options.map((option) => JSON.stringify(ATTRS5.map((attr) => option[attr])));
          assert.equal(keys.filter((key) => key === expectedKey).length, 1, `${where}: đúng một hình áp dụng cùng biến đổi`);
          assert.equal(keys[answers[index]], expectedKey, where);
        }
        if (item.kind === 'oddone') {
          assert.deepEqual(oddOnes(item.options), [answers[index]], `${where}: đúng một hình khác loại`);
        }
        if (item.kind === 'figseq') {
          const next = figseqNext(item.frames);
          assert.ok(next, `${where}: mỗi vật đi đều một bước`);
          const keyOf = (frame) => ['d', 't', 'r'].map((key) => frame[key]).join();
          const keys = item.options.map(keyOf);
          assert.equal(keys.filter((key) => key === keyOf(next)).length, 1, `${where}: đúng một khung kế tiếp`);
          assert.equal(keys[answers[index]], keyOf(next), where);
          for (const frame of [...item.frames, ...item.options]) assert.ok(frame.d === null || frame.d !== frame.t, `${where}: chấm và tam giác không chung ô`);
        }
        if (item.kind === 'numfig') {
          const [a, b, c] = item.figures[2];
          const fits = Object.values(NUMFIG_RULES).filter((rule) => item.figures.slice(0, 2).every(([x, y, z, d]) => rule(x, y, z) === d)).map((rule) => rule(a, b, c));
          assert.ok(fits.length >= 1, `${where}: có phép khớp hai tam giác đầu`);
          assert.ok(fits.every((value) => value === item.options[answers[index]]), `${where}: mọi cách hiểu cùng một đáp án`);
          assert.equal(item.options.filter((value) => value === item.options[answers[index]]).length, 1, where);
        }
        if (item.kind === 'code') {
          const found = codeAnswers(item);
          assert.equal(found.size, 1, `${where}: mọi cách hiểu có quy luật cùng một đáp án`);
          assert.equal([...found][0], item.options[answers[index]], where);
          assert.ok([item.word, item.coded, item.target, ...item.options].every((word) => /^[A-Z]{4}$/.test(word)), `${where}: chữ A–Z`);
        }
        if (item.kind === 'balance') {
          const solutions = balanceSolutions(item);
          assert.equal(solutions.length, 1, `${where}: hệ cân có đúng một nghiệm nguyên dương`);
          const answer = item.options[answers[index]];
          assert.equal(solutions[0].target, answer, `${where}: đáp án bằng giá trị nhóm cuối`);
          assert.equal(item.options.filter((value) => value === answer).length, 1, `${where}: đúng một phương án đúng`);
        }
        if (item.kind === 'series') assert.ok(item.terms.every((value) => Number.isInteger(value) && value >= 0), where);
      });
    }
    // Tính nhẩm: đáp án đúng phép tính; màu mực: đáp án theo luật của câu (màu mực / chữ).
    const math = buildPuzzle('math', seed);
    math.problem.items.forEach((item, index) => assert.equal(item.options[math.answers[index]], mathValue(item.text), item.text));
    const stroop = buildPuzzle('stroop', seed);
    stroop.problem.items.forEach((item, index) => {
      assert.equal(stroop.answers[index], item.mode === 'word' ? item.word : item.ink);
      if (item.level >= HARD_LEVEL) assert.notEqual(item.word, item.ink, 'câu khó: chữ luôn khác màu mực');
    });
  }
});

test('trí tuệ: 80 % câu khó — Test IQ 24 / 30 (10 loại × 3 câu), Đố hình / Đố số 8 / 10 (5 loại × 2 câu), Tính nhẩm / Màu mực 4 / 5', () => {
  const hard = (items) => items.filter((item) => item.level >= HARD_LEVEL).length;
  for (const seed of [1, 99, 4242]) {
    const iq = buildPuzzle('iq', seed).problem.items;
    assert.equal(iq.length, IQ_ITEMS);
    assert.equal(hard(iq), IQ_ITEMS * HARD_SHARE);
    assert.equal(IQ_KINDS.length * IQ_PER_KIND, IQ_ITEMS);
    for (const kind of IQ_KINDS) assert.equal(iq.filter((item) => item.kind === kind).length, IQ_PER_KIND, kind);
    for (const game of ['matrix', 'series']) {
      const items = buildPuzzle(game, seed).problem.items;
      assert.equal(items.length, QUIZ_ITEMS);
      assert.equal(hard(items), QUIZ_ITEMS * HARD_SHARE, game);
      for (const kind of DAILY_KINDS[game]) assert.equal(items.filter((item) => item.kind === kind).length, 2, `${game}: mỗi loại 2 câu (${kind})`);
      assert.notEqual(items[0].kind === 'rotation' || items[1].kind === 'rotation', true, 'câu dễ không phải xoay hình');
    }
    const duel = buildPuzzle('duel', seed).problem.items;
    assert.deepEqual([duel.length, hard(duel)], [DUEL_ITEMS, 8]);
    assert.deepEqual([...new Set(duel.map((item) => item.kind))].sort(), [...IQ_KINDS].sort(), 'Đấu trí đủ 10 loại');
    for (const game of ['math', 'stroop']) assert.equal(hard(buildPuzzle(game, seed).problem.items), SPEED_ITEMS * HARD_SHARE, game);
  }
  // Dãy số / tính nhẩm có nhiều kiểu câu khó: đếm số "dạng" khác nhau qua nhiều đề.
  const mathShapes = new Set();
  for (let seed = 1; seed <= 40; seed += 1) {
    for (const item of buildPuzzle('math', seed).problem.items) if (item.level >= HARD_LEVEL) mathShapes.add(item.text.replace(/\d+/g, 'n'));
  }
  assert.ok(mathShapes.size >= 8, `tính nhẩm có ${mathShapes.size} dạng câu khó`);
});

test('trí tuệ: chấm điểm từng trò, lượt gõ ngược của chuông, làm nhanh hơn sức người thì không nhận', () => {
  const seed = 777;
  const bells = buildPuzzle('bells', seed).answers;
  assert.deepEqual([bellReverse(4), bellReverse(5), bellReverse(6), bellReverse(7)], [false, true, false, true]);
  assert.equal(gradePuzzle('bells', seed, bells.slice(0, 6), 60_000).points, 40);
  assert.equal(gradePuzzle('bells', seed, bells.slice(0, 7).reverse(), 60_000).points, 50, 'chuỗi 7 tiếng gõ ngược');
  assert.equal(gradePuzzle('bells', seed, bells.slice(0, 7), 60_000).points, 0, 'chuỗi 7 tiếng gõ xuôi là sai');
  assert.equal(gradePuzzle('bells', seed, [...bells.slice(0, 3), (bells[3] + 1) % 4], 60_000).points, 0, 'gõ sai thì không tính');
  assert.equal(gradePuzzle('bells', seed, bells.slice(0, 12), 2_000).code, 'TOO_FAST');
  const matrix = buildPuzzle('matrix', seed).answers;
  assert.deepEqual([gradePuzzle('matrix', seed, matrix, 60_000).points, gradePuzzle('matrix', seed, [matrix[0], null, matrix[2]], 60_000).points], [100, 20]);
  assert.equal(gradePuzzle('matrix', seed, matrix, 2_000).code, 'TOO_FAST');
  const math = buildPuzzle('math', seed).answers;
  const fast = gradePuzzle('math', seed, math.slice(0, 22), 50_000);
  assert.deepEqual([fast.points, fast.correct, fast.total], [100, 22, 22]);
  const sloppy = gradePuzzle('math', seed, math.slice(0, 10).map((value, index) => (index < 4 ? (value + 1) % 4 : value)), 50_000);
  assert.deepEqual([sloppy.correct, sloppy.wrong, sloppy.points], [6, 4, 24]);
  assert.equal(gradePuzzle('stroop', seed, buildPuzzle('stroop', seed).answers.slice(0, 30), 3_000).code, 'TOO_FAST');
  const iq = buildPuzzle('iq', seed).answers;
  const graded = gradePuzzle('iq', seed, iq, 300_000);
  assert.deepEqual([graded.points, graded.byKind], [30, Object.fromEntries(IQ_KINDS.map((kind) => [kind, IQ_PER_KIND]))]);
  assert.equal(gradePuzzle('series', seed, [9], 10_000).code, 'INVALID');
  assert.equal(gradePuzzle('series', seed, 'x', 10_000).code, 'INVALID');
});

test('trí tuệ: Đề hôm nay — lần đầu ai cũng cùng đề, chơi lại là đề mới và giữ điểm cao nhất, khách chơi được nhưng không lưu', async () => {
  const { view, play, post, binh, accounts } = setup();
  const seedOf = (roundId) => accounts.database.prepare('SELECT seed FROM brain_rounds WHERE id = ?').get(roundId).seed;
  const first = await view();
  assert.deepEqual(first.games, BRAIN_GAMES);
  assert.deepEqual([first.me.today, first.me.streak, first.me.bestIq], [{}, 0, null]);
  const { round, answer } = await play('matrix', (solution) => solution.map((value, index) => (index < 4 ? null : value)));
  assert.deepEqual([round.practice, round.previous, round.replay], [false, null, false]);
  assert.equal(round.problem.items.length, QUIZ_ITEMS);
  assert.ok(round.problem.items.every((item) => !('answer' in item)));
  const firstPoints = answer.json.points;
  assert.ok(firstPoints > 0 && firstPoints < 100, `lần đầu ${firstPoints} điểm`);
  assert.deepEqual([answer.status, answer.json.saved, answer.json.previous, answer.json.today], [200, true, null, { matrix: firstPoints }]);
  assert.equal(answer.json.solution.length, QUIZ_ITEMS, 'nộp xong mới có đáp án để xem lại');
  // Người khác cùng ngày nhận đúng đề đó.
  const other = await post('round', { game: 'matrix' }, binh);
  assert.deepEqual(other.json.problem, round.problem);
  // Chơi lại: đề mới (đáp án đề chung đã lộ sau khi nộp), thấp hơn thì giữ điểm cũ.
  const lower = await play('matrix', () => []);
  assert.deepEqual([lower.round.practice, lower.round.previous, lower.round.replay], [false, firstPoints, true]);
  assert.notDeepEqual(lower.round.problem, round.problem);
  assert.deepEqual([lower.answer.json.points, lower.answer.json.saved, lower.answer.json.previous, lower.answer.json.today.matrix], [0, false, firstPoints, firstPoints]);
  // Cao hơn thì thay điểm cao nhất, Bảng vàng tính theo điểm đó.
  const higher = await play('matrix', (solution) => solution);
  assert.deepEqual([higher.round.previous, higher.answer.json.points, higher.answer.json.saved, higher.answer.json.previous, higher.answer.json.today.matrix],
    [firstPoints, 100, true, firstPoints, 100]);
  const same = await play('matrix', (solution) => solution);
  assert.deepEqual([same.answer.json.points, same.answer.json.saved, same.answer.json.today.matrix], [100, false, 100]);
  // Xin hai đề cùng lúc: chỉ đề đầu là đề chung, nộp đề đó xem đáp án rồi chép sang đề kia không được trọn điểm.
  const opened = [(await post('round', { game: 'math' })).json, (await post('round', { game: 'math' })).json];
  assert.deepEqual(opened.map((item) => item.replay), [false, true]);
  assert.notEqual(seedOf(opened[0].roundId), seedOf(opened[1].roundId));
  // Khách: chơi tập, không lưu, không lên Bảng vàng.
  const guest = await play('series', (solution) => solution, { cookie: null });
  assert.deepEqual([guest.round.practice, guest.answer.json.points, guest.answer.json.saved, guest.answer.json.today], [true, 100, false, null]);
  const seen = await view(null);
  assert.equal(seen.me, null);
  assert.deepEqual(seen.board.today, [{ name: 'An', points: 100, games: 1 }]);
  assert.equal(seen.players, 1);
});

test('trí tuệ: mỗi đề nộp một lần, quá giờ / đề người khác / làm quá nhanh không nhận', async () => {
  const { post, clock, binh, accounts } = setup();
  const seedOf = (roundId) => accounts.database.prepare('SELECT seed FROM brain_rounds WHERE id = ?').get(roundId).seed;
  const round = (await post('round', { game: 'series' })).json;
  clock.now += 10_000;
  assert.equal((await post('answer', { roundId: round.roundId, answers: [] }, binh)).json.code, 'ROUND_NOT_FOUND');
  assert.equal((await post('answer', { roundId: round.roundId, answers: [] })).status, 200);
  assert.equal((await post('answer', { roundId: round.roundId, answers: [] })).json.code, 'ROUND_NOT_FOUND');
  const late = (await post('round', { game: 'stroop' })).json;
  clock.now += BRAIN_LIMITS.stroop + BRAIN_SLACK_MS + 1_000;
  assert.equal((await post('answer', { roundId: late.roundId, answers: [] })).json.code, 'ROUND_EXPIRED');
  // Nhớ tiếng chuông không giới hạn giờ: gõ đủ 14 tiếng mất vài phút vẫn được tính.
  const bells = (await post('round', { game: 'bells' })).json;
  assert.equal(bells.limitMs, null);
  clock.now += 10 * 60_000;
  const slow = await post('answer', { roundId: bells.roundId, answers: buildPuzzle('bells', seedOf(bells.roundId)).answers });
  assert.deepEqual([slow.status, slow.json.points, slow.json.saved], [200, 100, true]);
  const quick = (await post('round', { game: 'matrix' })).json;
  clock.now += 500;
  const result = await post('answer', { roundId: quick.roundId, answers: buildPuzzle('matrix', seedOf(quick.roundId)).answers });
  assert.deepEqual([result.status, result.json.code], [409, 'TOO_FAST']);
  assert.equal((await post('round', { game: 'chess' })).json.code, 'INVALID');
  assert.equal((await post('answer', { roundId: '../x', answers: [] })).json.code, 'ROUND_NOT_FOUND');
});

test('trí tuệ: chơi lần lượt cả 5 trò, xen chơi lại cao / thấp, người khác và khách — điểm trò cũ không mất', async () => {
  const { view, play, binh } = setup();
  // Câu trả lời theo số câu đúng mong muốn (bells: số tiếng nhớ được, ít nhất BELL_START mới có điểm).
  const answersFor = (game, right) => (solution) => (game === 'bells'
    ? (right < BELL_START ? [] : (bellReverse(right) ? solution.slice(0, right).reverse() : solution.slice(0, right)))
    : solution.map((value, index) => (index < right ? value : null)));
  const expected = {};
  const check = async (label, result) => {
    assert.deepEqual(result.answer.json.today, expected, `${label}: today trong câu trả lời`);
    assert.deepEqual((await view()).me.today, expected, `${label}: GET /api/v1/brain`);
  };
  const steps = [['matrix', 6], ['bells', 7], ['matrix', 3], ['series', 5], ['bells', 12], ['math', 10], ['matrix', 9], ['stroop', 12], ['series', 2], ['math', 14]];
  for (const [game, right] of steps) {
    // Người khác và khách chơi xen giữa không ảnh hưởng điểm của mình.
    await play(game, answersFor(game, right), { cookie: binh, waitMs: 40_000 });
    await play(game, answersFor(game, right), { cookie: null, waitMs: 40_000 });
    const result = await play(game, answersFor(game, right), { waitMs: 40_000 });
    assert.equal(result.answer.status, 200, `${game} ${right}: ${JSON.stringify(result.answer.json)}`);
    const points = result.answer.json.points;
    const before = expected[game];
    if (before === undefined || points > before) expected[game] = points;
    assert.equal(result.answer.json.saved, before === undefined || points > before, `${game} ${right}: saved`);
    await check(`${game} ${right}`, result);
  }
  assert.deepEqual(Object.keys(expected).sort(), [...BRAIN_GAMES].sort());
  const total = Object.values(expected).reduce((sum, value) => sum + value, 0);
  assert.deepEqual((await view()).board.today.find((row) => row.name === 'An'), { name: 'An', points: total, games: 5 });
});

test('trí tuệ: qua 0h — đề bắt đầu trước 0h vẫn tính cho ngày đó, ngày mới bắt đầu lại, điểm hôm qua còn nguyên', async () => {
  const { view, play, clock, accounts } = setup();
  // 23:55 ngày 20/11 giờ California (múi giờ của setup).
  clock.now = Date.UTC(2026, 10, 21, 7, 55);
  const first = await view();
  assert.deepEqual([first.day, first.nextAt, first.me.yesterday], ['2026-11-20', Date.UTC(2026, 10, 21, 8, 0), { points: 0, games: 0 }]);
  const matrix = await play('matrix', (solution) => solution, { waitMs: 60_000 });
  assert.deepEqual([matrix.answer.json.pastDay, matrix.answer.json.today], [false, { matrix: 100 }]);
  // Đố số mở lúc 23:59, nộp lúc 00:01: vẫn được tính cho ngày 20 (trước đây bị bỏ mà không báo).
  clock.now = Date.UTC(2026, 10, 21, 7, 59);
  const late = await play('series', (solution) => solution.map((value, index) => (index < 7 ? value : null)), { waitMs: 120_000 });
  const lateJson = late.answer.json;
  assert.deepEqual([late.answer.status, lateJson.points, lateJson.saved, lateJson.best, lateJson.day, lateJson.pastDay, lateJson.today],
    [200, 70, true, 70, '2026-11-20', true, {}]);
  // Ngày mới: Đề hôm nay trống, hôm qua còn đủ, mốc đổi ngày kế tiếp.
  const next = await view();
  assert.deepEqual([next.day, next.me.today, next.me.yesterday, next.nextAt], ['2026-11-21', {}, { points: 170, games: 2 }, Date.UTC(2026, 10, 22, 8, 0)]);
  // Trò đầu tiên của ngày mới là đề chung mới; chỉ tính cho hôm nay.
  const math = await play('math', (solution) => solution.slice(0, 10));
  assert.deepEqual([math.round.replay, math.round.previous, math.answer.json.pastDay, math.answer.json.today], [false, null, false, { math: 60 }]);
  assert.deepEqual((await view()).me.yesterday, { points: 170, games: 2 });
  const stored = accounts.database.prepare('SELECT day, game, points FROM brain_daily ORDER BY day, game').all().map((row) => [row.day, row.game, row.points]);
  assert.deepEqual(stored, [['2026-11-20', 'matrix', 100], ['2026-11-20', 'series', 70], ['2026-11-21', 'math', 60]]);
  // Ngày đổi giờ mùa đông (1/11/2026 ở California): mốc 0h vẫn đúng.
  clock.now = Date.UTC(2026, 10, 1, 6, 0);
  assert.equal((await view()).nextAt, Date.UTC(2026, 10, 1, 7, 0));
  clock.now = Date.UTC(2026, 10, 1, 12, 0);
  assert.equal((await view()).nextAt, Date.UTC(2026, 10, 2, 8, 0));
});

test('trí tuệ: chuỗi ngày làm đủ 5 trò, bỏ một ngày là tính lại', async () => {
  const { view, play, clock } = setup();
  const finishDay = async () => {
    for (const game of BRAIN_GAMES) await play(game, (solution) => (game === 'bells' ? solution.slice(0, BELL_START) : []));
  };
  await finishDay();
  assert.equal((await view()).me.streak, 1);
  clock.now += 24 * 3_600_000;
  assert.equal((await view()).me.streak, 1, 'hôm nay chưa làm vẫn giữ chuỗi tới hôm qua');
  await finishDay();
  assert.equal((await view()).me.streak, 2);
  clock.now += 2 * 24 * 3_600_000;
  assert.equal((await view()).me.streak, 0);
  await finishDay();
  assert.equal((await view()).me.streak, 1);
});

test('trí tuệ: dữ liệu bài IQ 20 câu cũ được giữ tổng và quy đổi được sang bài 30 câu', () => {
  const accounts = createAccountStore();
  accounts.database.exec(`
    CREATE TABLE brain_iq (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id TEXT,
      display_name TEXT NOT NULL,
      correct INTEGER NOT NULL,
      iq INTEGER NOT NULL,
      ms INTEGER NOT NULL,
      at INTEGER NOT NULL
    );
    INSERT INTO brain_iq (account_id, display_name, correct, iq, ms, at)
    VALUES ('old-account', 'Bài cũ', 10, 103, 300000, 1);
  `);
  createBrainStore({ db: accounts.database, secret: SECRET });
  const old = accounts.database.prepare('SELECT correct, total FROM brain_iq').get();
  assert.deepEqual([old.correct, old.total], [10, 20]);
  assert.equal((old.correct * IQ_ITEMS) / old.total, 15, '10/20 được quy thành 15/30 khi lập mẫu so sánh');
});

test('trí tuệ: Test IQ vui — chỉ số theo số câu đúng, lưu kết quả tốt nhất, Bảng vàng chỉ có thành viên', async () => {
  const { view, play, binh } = setup();
  const { round, answer } = await play('iq', (solution) => solution.map((value, index) => (index < 15 ? value : null)), { waitMs: 300_000 });
  assert.equal(round.problem.items.length, IQ_ITEMS);
  assert.equal(round.limitMs, BRAIN_LIMITS.iq);
  const expected = iqIndex(15, []);
  assert.deepEqual([answer.json.correct, answer.json.total, answer.json.index, answer.json.percent, answer.json.calibrated], [15, IQ_ITEMS, expected.index, null, false]);
  assert.equal(IQ_KINDS.reduce((sum, kind) => sum + answer.json.strengths[kind], 0), 15);
  assert.equal(answer.json.strengths.seconds, 300);
  assert.equal(answer.json.best, expected.index);
  await play('iq', () => [], { waitMs: 60_000, cookie: binh });
  await play('iq', (solution) => solution, { waitMs: 400_000, cookie: null });
  const seen = await view();
  assert.equal(seen.me.bestIq, expected.index);
  assert.equal(seen.me.iq.length, 1);
  assert.deepEqual(seen.board.iq.map((row) => row.name), ['An', 'Bình'], 'khách không lên Bảng vàng');
});

test('trí tuệ: chỉ số tham khảo tăng theo số câu đúng, kẹp 70–145, đủ mẫu thì theo người chơi thật', () => {
  let last = 0;
  for (let correct = 0; correct <= IQ_ITEMS; correct += 1) {
    const { index } = iqIndex(correct, []);
    assert.ok(index >= last && index >= 70 && index <= 145, `${correct} → ${index}`);
    last = index;
  }
  assert.equal(iqIndex(IQ_PRIOR.mean, []).index, 100);
  assert.equal(percentileOf(5, [1, 5, 9, 9]), 0.375);
  const small = Array.from({ length: IQ_PERCENT_MIN }, (_, index) => index % (IQ_ITEMS + 1));
  assert.equal(typeof iqIndex(10, small).percent, 'number');
  assert.equal(iqIndex(10, small).calibrated, false);
  const big = Array.from({ length: IQ_SAMPLE_MIN }, () => 5);
  const top = iqIndex(6, big);
  assert.deepEqual([top.calibrated, top.percent], [true, 100]);
  assert.ok(top.index > iqIndex(6, []).index, 'mẫu thật toàn người 5 câu thì 6 câu đứng đầu');
});

test('trí tuệ: Đấu trí — chỉ máy realtime tạo trận, mỗi người chỉ lấy đề của mình, kết quả để phân thắng thua', async () => {
  const { options, accounts, post, clock, an, binh } = setup();
  const anId = accounts.database.prepare("SELECT id FROM accounts WHERE username = 'an.tritue'").get().id;
  const internal = (method, url, body, key = internalKey(SECRET)) => request(options, method, url, { body, headers: key ? { 'x-internal-key': key } : {} });
  const challengeId = 'g-12345678-1234-1234-1234-123456789abc';
  assert.equal((await internal('POST', '/internal/brain/duel', { challengeId, from: { accountId: anId }, to: { bot: true } }, null)).status, 403);
  assert.equal((await internal('POST', '/internal/brain/duel', { challengeId, from: { bot: true }, to: { bot: true } })).json.code, 'INVALID');
  const created = await internal('POST', '/internal/brain/duel', { challengeId, from: { accountId: anId }, to: { accountId: null } });
  assert.deepEqual([created.status, Object.keys(created.json.rounds), created.json.limitMs, created.json.total], [200, ['from', 'to'], BRAIN_LIMITS.duel, DUEL_ITEMS]);
  const again = await internal('POST', '/internal/brain/duel', { challengeId, from: { accountId: anId }, to: { accountId: null } });
  assert.deepEqual(again.json.rounds, created.json.rounds, 'gọi lại trả đúng trận cũ');
  // Trang không tự tạo được đề đấu; người khác không lấy được đề của An; khách lấy được đề bên khách.
  assert.equal((await post('round', { game: 'duel' })).json.code, 'INVALID');
  assert.equal((await post('duel', { roundId: created.json.rounds.from }, binh)).json.code, 'ROUND_NOT_FOUND');
  const mine = await post('duel', { roundId: created.json.rounds.from }, an);
  assert.equal(mine.json.problem.items.length, DUEL_ITEMS);
  assert.ok(mine.json.problem.items.every((item) => !('answer' in item)));
  const guest = await post('duel', { roundId: created.json.rounds.to }, null);
  assert.deepEqual(guest.json.problem, mine.json.problem, 'hai bên cùng một đề');
  let status = await internal('GET', `/internal/brain/duel?challengeId=${challengeId}`);
  assert.deepEqual([status.json.from, status.json.to], [{ done: false }, { done: false }]);
  const seed = accounts.database.prepare('SELECT seed FROM brain_rounds WHERE id = ?').get(created.json.rounds.from).seed;
  const solution = buildPuzzle('duel', seed).answers;
  clock.now += 95_000;
  const answered = await post('answer', { roundId: created.json.rounds.from, answers: solution.map((value, index) => (index < 6 ? value : null)) }, an);
  assert.deepEqual([answered.json.correct, answered.json.total, answered.json.ms, answered.json.solution.length], [6, DUEL_ITEMS, 95_000, DUEL_ITEMS]);
  status = await internal('GET', `/internal/brain/duel?challengeId=${challengeId}`);
  assert.deepEqual([status.json.from, status.json.to], [{ done: true, correct: 6, ms: 95_000 }, { done: false }]);
  assert.equal((await post('duel', { roundId: created.json.rounds.from }, an)).json.code, 'ROUND_NOT_FOUND', 'đã nộp thì không lấy lại đề');
  assert.equal((await internal('GET', '/internal/brain/duel?challengeId=g-x')).json.code, 'INVALID');
});

test('trí tuệ: Đố vui — chỉ máy realtime xin được bộ đề kèm đáp án, 12 câu, 80 % trở lên là câu khó', async () => {
  const { options } = setup();
  const denied = await request(options, 'POST', '/internal/brain/quiz', { body: {} });
  assert.equal(denied.status, 403);
  const { status, json } = await request(options, 'POST', '/internal/brain/quiz', { body: {}, headers: { 'x-internal-key': internalKey(SECRET) } });
  assert.equal(status, 200);
  assert.equal(json.items.length, 12);
  assert.ok(json.items.filter((item) => item.problem.level >= HARD_LEVEL).length >= 12 * HARD_SHARE);
  assert.ok(json.items.every((item) => Number.isInteger(item.answer) && item.answer >= 0 && item.answer < item.problem.options.length));
  assert.deepEqual([...new Set(json.items.map((item) => item.problem.kind))].sort(), [...IQ_KINDS].sort());
});

test('trí tuệ: Bảng vàng Đố vui — máy realtime báo kết quả, gửi lại không tính hai lần, xếp theo số ván thắng 7 ngày', async () => {
  const { options, accounts, view, clock, an } = setup();
  const idOf = (username) => accounts.database.prepare('SELECT id FROM accounts WHERE username = ?').get(username).id;
  const [anId, binhId] = [idOf('an.tritue'), idOf('binh.tritue')];
  const report = (key, players, withKey = true) => request(options, 'POST', '/internal/brain/quiz/result', { body: { key, players }, headers: withKey ? { 'x-internal-key': internalKey(SECRET) } : {} });
  assert.equal((await report('quiz-thien-1-1-1', [], false)).status, 403);
  assert.equal((await report('bad key', [])).json.code, 'INVALID');
  assert.equal((await report('quiz-thien-1-1-1', [{ accountId: anId }])).json.code, 'INVALID', 'thiếu won');
  assert.equal((await report('quiz-thien-1-1-1', [{ accountId: anId, displayName: 'An', won: true }, { accountId: binhId, displayName: 'Bình', won: false }])).json.saved, 2);
  assert.equal((await report('quiz-thien-1-1-1', [{ accountId: anId, displayName: 'An', won: true }])).json.saved, 0, 'gửi lại không tính');
  await report('quiz-thien-1-1-2', [{ accountId: binhId, displayName: 'Bình', won: true }]);
  await report('quiz-thien-1-1-3', [{ accountId: binhId, displayName: 'Bình', won: true }, { accountId: anId, displayName: 'An', won: false }]);
  let seen = await view(an);
  assert.deepEqual(seen.board.quiz, [{ name: 'Bình', wins: 2, plays: 3 }, { name: 'An', wins: 1, plays: 2 }]);
  assert.deepEqual(seen.me.quiz, { wins: 1, plays: 2 });
  clock.now += 8 * 24 * 3_600_000;
  seen = await view(an);
  assert.deepEqual([seen.board.quiz, seen.me.quiz], [[], { wins: 0, plays: 0 }], 'quá 7 ngày thì không tính');
});
