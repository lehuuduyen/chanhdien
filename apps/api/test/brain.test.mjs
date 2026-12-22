import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { createAccountStore } from '@chanh-dien/accounts';
import { THIEN_RULES } from '@chanh-dien/room-rules';
import { createSessionToken, internalKey } from '@chanh-dien/session-token';
import { createBrainStore } from '../brain.mjs';
import {
  bellReverse, BELL_START, BRAIN_GAMES, BRAIN_GROUPS, BRAIN_LIMITS, BRAIN_SLACK_MS, buildPuzzle, CUBE_NETS, DAILY_COUNTS, DAILY_KINDS, dailyGames, DUEL_ITEMS,
  gradePuzzle, GRID_LIVES, GRID_ROUNDS, HARD_LEVEL, HARD_SHARE, HEXOMINOES, IQ_ITEMS, IQ_KINDS, IQ_PER_KIND, IQ_PERCENT_MIN, IQ_PRIOR, IQ_SAMPLE_MIN, iqIndex,
  LEGACY_DAILY, NUMFIG_RULES, NUMGRID_RULES, PAPER, percentileOf, QUIZ_ITEMS, SPEED_ITEMS, SUDOKU_PLAN,
} from '../brain-puzzles.mjs';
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

// Câu trả lời cho mọi trò của kho theo số câu / lượt / ô đúng mong muốn: bells số tiếng nhớ được (ít nhất BELL_START mới
// có điểm), grid số lượt đầu chạm đúng, sudoku số ô trống đầu tiên điền đúng (theo thứ tự bàn, ô), trò khác số câu đầu
// chọn đúng (còn lại bỏ qua).
function answersFor(game, right) {
  return (solution, problem) => {
    if (game === 'bells') return right < BELL_START ? [] : (bellReverse(right) ? solution.slice(0, right).reverse() : solution.slice(0, right));
    if (game === 'grid') return solution.slice(0, right);
    if (game === 'sudoku') {
      let left = right;
      return problem.puzzles.map((puzzle, index) => puzzle.cells.map((value, cell) => {
        if (value || left <= 0) return value;
        left -= 1;
        return solution[index][cell];
      }));
    }
    return solution.map((value, index) => (index < right ? value : null));
  };
}
const previousDay = (day) => new Date(Date.parse(`${day}T00:00:00Z`) - 24 * 3_600_000).toISOString().slice(0, 10);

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

// Gấp giấy: gấp từng ô của tờ giấy thật (ô ở nửa bị lật thì đổi sang vị trí đối xứng), đục lỗ ở phần cuối; ô nào nằm dưới
// một lỗ là ô thủng khi mở ra. Không dùng hàm mở giấy của bộ sinh đề.
function punchedCells(folds, holes) {
  let [x0, y0, x1, y1] = [0, 0, PAPER, PAPER];
  const spots = Array.from({ length: PAPER * PAPER }, (_, cell) => [cell % PAPER, Math.floor(cell / PAPER)]);
  for (const { axis, from } of folds) {
    if (axis === 'v') {
      const middle = (x0 + x1) / 2;
      for (const spot of spots) if (from === 'a' ? spot[0] < middle : spot[0] >= middle) spot[0] = x0 + x1 - 1 - spot[0];
      [x0, x1] = from === 'a' ? [middle, x1] : [x0, middle];
    } else {
      const middle = (y0 + y1) / 2;
      for (const spot of spots) if (from === 'a' ? spot[1] < middle : spot[1] >= middle) spot[1] = y0 + y1 - 1 - spot[1];
      [y0, y1] = from === 'a' ? [middle, y1] : [y0, middle];
    }
  }
  assert.ok(spots.every(([x, y]) => x >= x0 && x < x1 && y >= y0 && y < y1), 'mọi ô giấy nằm trong phần đã gấp');
  assert.ok(holes.every((cell) => cell % PAPER >= x0 && cell % PAPER < x1 && Math.floor(cell / PAPER) >= y0 && Math.floor(cell / PAPER) < y1), 'lỗ đục trên phần đã gấp');
  return spots.flatMap(([x, y], cell) => (holes.includes(y * PAPER + x) ? [cell] : []));
}

// Gấp hình hộp: lăn khối lập phương bằng ma trận xoay (khác cách đổi tên mặt của bộ sinh đề); 6 ô chạm đất bằng 6 mặt
// khác nhau thì gấp được.
const ROLLS = {
  '1,0': [[0, 0, 1], [0, 1, 0], [-1, 0, 0]],
  '-1,0': [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
  '0,1': [[1, 0, 0], [0, 0, 1], [0, -1, 0]],
  '0,-1': [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
};
function rollsIntoCube(shape) {
  const times = (a, b) => a.map((row) => b[0].map((_, col) => row.reduce((sum, value, k) => sum + value * b[k][col], 0)));
  const key = ([x, y]) => `${x},${y}`;
  const cells = new Map(shape.map((cell) => [key(cell), cell]));
  const turn = new Map([[key(shape[0]), [[1, 0, 0], [0, 1, 0], [0, 0, 1]]]]);
  const queue = [shape[0]];
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = key([x + dx, y + dy]);
      if (!cells.has(next) || turn.has(next)) continue;
      turn.set(next, times(ROLLS[`${dx},${dy}`], turn.get(key([x, y]))));
      queue.push([x + dx, y + dy]);
    }
  }
  // Mặt đang chạm đất (theo hệ của khối) = hàng thứ ba của ma trận, đổi dấu.
  return new Set([...turn.values()].map((matrix) => matrix[2].map((value) => -value).join())).size === 6;
}
const shapeKeyOf = (shape) => {
  const minX = Math.min(...shape.map(([x]) => x));
  const minY = Math.min(...shape.map(([, y]) => y));
  return shape.map(([x, y]) => `${x - minX},${y - minY}`).sort().join(';');
};

// Sudoku: đếm lời giải bằng thử lần lượt từng ô (không dùng hàm giải của bộ sinh đề), dừng ở 2.
function countSudoku(cells, { size, rows, cols }) {
  const grid = [...cells];
  let count = 0;
  const fits = (index, value) => {
    const [row, col] = [Math.floor(index / size), index % size];
    for (let other = 0; other < size * size; other += 1) {
      if (other === index || grid[other] !== value) continue;
      const [r, c] = [Math.floor(other / size), other % size];
      if (r === row || c === col || (Math.floor(r / rows) === Math.floor(row / rows) && Math.floor(c / cols) === Math.floor(col / cols))) return false;
    }
    return true;
  };
  const visit = (index) => {
    if (count >= 2) return;
    if (index === grid.length) {
      count += 1;
      return;
    }
    if (grid[index]) {
      visit(index + 1);
      return;
    }
    for (let value = 1; value <= size; value += 1) {
      if (!fits(index, value)) continue;
      grid[index] = value;
      visit(index + 1);
      grid[index] = 0;
    }
  };
  visit(0);
  return count;
}

// Tính nhẩm: tự tính biểu thức (không dùng hàm của bộ sinh đề).
const mathValue = (text) => Function(`return ${text.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/(\d+)²/g, '($1*$1)').replace(/(\d+)%/g, '($1/100)')}`)();

test('trí tuệ: đề sinh từ seed — cùng seed cùng đề, phương án không trùng, mỗi câu chỉ một đáp án', () => {
  for (const game of [...BRAIN_GAMES, 'iq']) {
    assert.deepEqual(buildPuzzle(game, 12345), buildPuzzle(game, 12345), game);
    assert.notDeepEqual(buildPuzzle(game, 12345).problem, buildPuzzle(game, 54321).problem, game);
  }
  for (let seed = 1; seed <= 300; seed += 1) {
    for (const game of ['iq', 'matrix', 'series', 'duel', 'space']) {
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
        if (item.kind === 'fold') {
          const punched = punchedCells(item.folds, item.holes).join();
          const keys = item.options.map((option) => option.join());
          assert.equal(keys.filter((key) => key === punched).length, 1, `${where}: đúng một tờ giấy mở ra khớp`);
          assert.equal(keys[answers[index]], punched, where);
          assert.equal(item.options[answers[index]].length, item.holes.length * 2 ** item.folds.length, `${where}: mỗi nếp gấp nhân đôi số lỗ`);
        }
        if (item.kind === 'net') {
          const folds = item.options.map(rollsIntoCube);
          assert.equal(folds.filter((value) => value === !item.not).length, 1, `${where}: đúng một hình ${item.not ? 'không ' : ''}gấp được`);
          assert.equal(folds[answers[index]], !item.not, where);
          assert.ok(item.options.every((shape) => shape.length === 6), where);
          assert.equal(new Set(item.options.map(shapeKeyOf)).size, 4, `${where}: 4 hình khác nhau`);
        }
        if (item.kind === 'mirror') {
          const { size, cells, side } = item;
          const image = cells.map((_, cell) => {
            const [x, y] = [cell % size, Math.floor(cell / size)];
            return side === 'right' ? cells[y * size + size - 1 - x] : cells[(size - 1 - y) * size + x];
          }).join();
          const keys = item.options.map((option) => option.join());
          assert.equal(keys.filter((key) => key === image).length, 1, `${where}: đúng một ảnh trong gương`);
          assert.equal(keys[answers[index]], image, where);
        }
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
    // So nhanh: đáp án theo giá trị hai vế (tự tính); câu khó hai vế chênh nhau ít.
    const compare = buildPuzzle('compare', seed);
    compare.problem.items.forEach((item, index) => {
      const [left, right] = [item.left, item.right].map((text) => Math.round(mathValue(text) * 1000) / 1000);
      assert.ok(Number.isInteger(left) && Number.isInteger(right) && left > 0 && right > 0, `${item.left} | ${item.right}`);
      assert.equal(compare.answers[index], left > right ? 0 : left === right ? 1 : 2, `${item.left} | ${item.right}`);
      assert.notEqual(item.left, item.right);
      if (item.level >= HARD_LEVEL) assert.ok(Math.abs(left - right) <= Math.max(1, Math.round(Math.max(left, right) * 0.07)), `chênh ít: ${item.left} | ${item.right}`);
    });
    // Tìm hình lạ: hình lạ nằm trong bảng, bảng lớn dần, khác biệt đúng kiểu.
    const search = buildPuzzle('search', seed);
    search.problem.items.forEach((item, index) => {
      assert.equal(search.answers[index], item.odd);
      assert.ok(item.odd >= 0 && item.odd < item.size * item.size);
      assert.ok(index === 0 || item.size >= search.problem.items[index - 1].size, 'bảng không nhỏ lại');
      if (item.diff === 'mirror') assert.ok(['flag', 'key'].includes(item.glyph), 'lật gương chỉ dùng hình có trái phải');
      if (item.diff === 'rotate') assert.notEqual(item.value % 360, 0);
      if (item.diff === 'size') assert.notEqual(item.value, 1);
    });
  }
});

test('trí tuệ: Sudoku — mỗi bàn đúng số ô trống, chỉ một lời giải, lưới đáp án hợp lệ; Nhớ ô sáng đúng số ô mỗi lượt', () => {
  for (let seed = 1; seed <= 80; seed += 1) {
    const { problem, answers } = buildPuzzle('sudoku', seed * 7919);
    assert.equal(problem.puzzles.length, SUDOKU_PLAN.length);
    problem.puzzles.forEach((puzzle, index) => {
      const spec = SUDOKU_PLAN[index];
      const where = `sudoku seed ${seed} bàn ${index}`;
      assert.deepEqual([puzzle.size, puzzle.rows, puzzle.cols], [spec.size, spec.rows, spec.cols], where);
      assert.equal(puzzle.cells.filter((value) => !value).length, spec.blanks, `${where}: số ô trống`);
      const solution = answers[index];
      assert.ok(puzzle.cells.every((value, cell) => !value || value === solution[cell]), `${where}: ô đề cho khớp lời giải`);
      const groups = [];
      for (let k = 0; k < spec.size; k += 1) {
        groups.push(solution.slice(k * spec.size, (k + 1) * spec.size));
        groups.push(solution.filter((_, cell) => cell % spec.size === k));
        groups.push(solution.filter((_, cell) => Math.floor(Math.floor(cell / spec.size) / spec.rows) * (spec.size / spec.cols) + Math.floor((cell % spec.size) / spec.cols) === k));
      }
      assert.ok(groups.every((group) => group.length === spec.size && new Set(group).size === spec.size && group.every((value) => value >= 1 && value <= spec.size)), `${where}: lưới đáp án hợp lệ`);
      assert.equal(countSudoku(puzzle.cells, spec), 1, `${where}: đúng một lời giải`);
    });
    const grid = buildPuzzle('grid', seed);
    assert.equal(grid.problem.lives, GRID_LIVES);
    grid.problem.rounds.forEach((round, index) => {
      const [size, count] = GRID_ROUNDS[index];
      assert.equal(round.size, size);
      assert.equal(new Set(round.cells).size, count);
      assert.ok(round.cells.every((cell) => Number.isInteger(cell) && cell >= 0 && cell < size * size));
    });
  }
  // Gấp hình hộp: đủ 35 hình 6 ô, đúng 11 lưới gấp được (cách lăn khối riêng của test cũng ra đúng 11 lưới đó).
  assert.equal(HEXOMINOES.length, 35);
  assert.equal(CUBE_NETS.length, 11);
  assert.deepEqual(HEXOMINOES.filter(rollsIntoCube).map(shapeKeyOf).sort(), CUBE_NETS.map(shapeKeyOf).sort());
});

test('trí tuệ: 80 % câu khó — Test IQ 24 / 30 (10 loại × 3 câu), Đố hình / Đố số / Không gian 8 / 10, trò tính nhanh 4 / 5', () => {
  const hard = (items) => items.filter((item) => item.level >= HARD_LEVEL).length;
  for (const seed of [1, 99, 4242]) {
    const iq = buildPuzzle('iq', seed).problem.items;
    assert.equal(iq.length, IQ_ITEMS);
    assert.equal(hard(iq), IQ_ITEMS * HARD_SHARE);
    assert.equal(IQ_KINDS.length * IQ_PER_KIND, IQ_ITEMS);
    for (const kind of IQ_KINDS) assert.equal(iq.filter((item) => item.kind === kind).length, IQ_PER_KIND, kind);
    for (const game of ['matrix', 'series', 'space']) {
      const items = buildPuzzle(game, seed).problem.items;
      assert.equal(items.length, QUIZ_ITEMS);
      assert.equal(hard(items), QUIZ_ITEMS * HARD_SHARE, game);
      for (const kind of DAILY_KINDS[game]) assert.equal(items.filter((item) => item.kind === kind).length, DAILY_COUNTS[game]?.[kind] ?? 2, `${game}: số câu loại ${kind}`);
      assert.notEqual(items[0].kind === 'rotation' || items[1].kind === 'rotation', true, 'câu dễ không phải xoay hình');
    }
    const duel = buildPuzzle('duel', seed).problem.items;
    assert.deepEqual([duel.length, hard(duel)], [DUEL_ITEMS, 8]);
    assert.deepEqual([...new Set(duel.map((item) => item.kind))].sort(), [...IQ_KINDS].sort(), 'Đấu trí đủ 10 loại');
    for (const game of ['math', 'stroop', 'compare', 'search']) assert.equal(hard(buildPuzzle(game, seed).problem.items), SPEED_ITEMS * HARD_SHARE, game);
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

  // Nhớ ô sáng: điểm = tổng số ô các lượt đúng; lượt sai mất một mạng rồi chơi tiếp; hết 3 mạng thì dừng; lượt dở thì dừng.
  const grid = buildPuzzle('grid', seed).answers;
  const cellsOf = (count) => GRID_ROUNDS.slice(0, count).reduce((sum, [, cells]) => sum + cells, 0);
  // Một ô không sáng của lượt index.
  const miss = (index) => [[...Array(GRID_ROUNDS[index][0] ** 2).keys()].find((cell) => !grid[index].includes(cell))];
  assert.deepEqual(gradePuzzle('grid', seed, grid.slice(0, 5), 60_000).points, cellsOf(5));
  const all = gradePuzzle('grid', seed, grid, 90_000);
  assert.deepEqual([all.points, all.correct, all.wrong, all.cells], [100, 12, 0, cellsOf(12)], 'đủ 12 lượt: 102 ô, kẹp 100 điểm');
  const twoMiss = gradePuzzle('grid', seed, [grid[0], miss(1), grid[2], [grid[3][0], ...miss(3)], grid[4]], 60_000);
  assert.deepEqual([twoMiss.points, twoMiss.correct, twoMiss.wrong], [3 + 5 + 7, 3, 2], 'lượt sai bỏ qua, lượt sau vẫn tính');
  const out = gradePuzzle('grid', seed, [miss(0), miss(1), miss(2), grid[3], grid[4]], 60_000);
  assert.deepEqual([out.points, out.correct, out.wrong], [0, 0, GRID_LIVES], 'hết mạng thì các lượt sau không tính');
  assert.equal(gradePuzzle('grid', seed, [grid[0], grid[1].slice(0, 2), grid[2]], 60_000).points, 3, 'lượt chạm chưa đủ thì dừng');
  assert.equal(gradePuzzle('grid', seed, grid, 5_000).code, 'TOO_FAST');
  assert.equal(gradePuzzle('grid', seed, [[grid[0][0], grid[0][0]]], 60_000).code, 'INVALID', 'chạm trùng ô');
  assert.equal(gradePuzzle('grid', seed, [[9]], 60_000).code, 'INVALID', 'ô ngoài bảng 3 × 3');

  // Sudoku: trọng số 20 / 35 / 45 theo ô đúng trừ ô sai; ô đề cho không tính; điền sai bị trừ.
  const sudoku = buildPuzzle('sudoku', seed);
  const solved = gradePuzzle('sudoku', seed, sudoku.answers, 200_000);
  assert.deepEqual([solved.points, solved.correct, solved.wrong, solved.solved, solved.total], [100, 47, 0, 3, 47]);
  const firstOnly = gradePuzzle('sudoku', seed, [sudoku.answers[0]], 60_000);
  assert.deepEqual([firstOnly.points, firstOnly.solved], [20, 1]);
  const sloppySudoku = sudoku.problem.puzzles[0].cells.map((value, cell) => value || (sudoku.answers[0][cell] % 4) + 1);
  const bad = gradePuzzle('sudoku', seed, [sloppySudoku], 60_000);
  assert.deepEqual([bad.correct, bad.wrong, bad.points], [0, 10, 0], 'điền sai hết: 0 điểm, không âm');
  assert.equal(gradePuzzle('sudoku', seed, sudoku.answers, 10_000).code, 'TOO_FAST');
  assert.equal(gradePuzzle('sudoku', seed, [[1, 2, 3]], 60_000).code, 'INVALID');
  assert.equal(gradePuzzle('sudoku', seed, [sudoku.answers[0].map(() => 7)], 60_000).code, 'INVALID', 'số ngoài 1–4');

  // So nhanh / Tìm hình lạ: đúng +5, sai −5.
  const compare = buildPuzzle('compare', seed).answers;
  const quick = gradePuzzle('compare', seed, compare.slice(0, 12).map((value, index) => (index < 2 ? (value + 1) % 3 : value)), 40_000);
  assert.deepEqual([quick.correct, quick.wrong, quick.points], [10, 2, 40]);
  assert.equal(gradePuzzle('compare', seed, compare.slice(0, 20), 3_000).code, 'TOO_FAST');
  const search = buildPuzzle('search', seed).answers;
  assert.deepEqual(gradePuzzle('search', seed, search.slice(0, 20), 40_000).points, 100);
  assert.equal(gradePuzzle('search', seed, [36], 40_000).code, 'INVALID');
});

test('trí tuệ: Đề hôm nay — lần đầu ai cũng cùng đề, chơi lại là đề mới và giữ điểm cao nhất, khách chơi được nhưng không lưu', async () => {
  const { view, play, post, binh, accounts } = setup();
  const seedOf = (roundId) => accounts.database.prepare('SELECT seed FROM brain_rounds WHERE id = ?').get(roundId).seed;
  const first = await view();
  assert.deepEqual(first.pool, BRAIN_GAMES);
  assert.equal(first.games.length, BRAIN_GROUPS.length);
  first.games.forEach((game, index) => assert.ok(BRAIN_GROUPS[index].includes(game), `nhóm ${index}: ${game}`));
  assert.deepEqual([first.me.today, first.me.streak, first.me.bestIq], [{}, 0, null]);
  // visual: Đố hình hoặc Không gian (cùng kiểu 10 câu); quick: Tính nhẩm hoặc So nhanh; numbers: Đố số hoặc Sudoku.
  const [, visual, numbers, quick] = first.games;
  const { round, answer } = await play(visual, (solution) => solution.map((value, index) => (index < 4 ? null : value)));
  assert.deepEqual([round.practice, round.previous, round.replay], [false, null, false]);
  assert.equal(round.problem.items.length, QUIZ_ITEMS);
  assert.ok(round.problem.items.every((item) => !('answer' in item)));
  const firstPoints = answer.json.points;
  assert.ok(firstPoints > 0 && firstPoints < 100, `lần đầu ${firstPoints} điểm`);
  assert.deepEqual([answer.status, answer.json.saved, answer.json.previous, answer.json.extra, answer.json.today], [200, true, null, false, { [visual]: firstPoints }]);
  assert.equal(answer.json.solution.length, QUIZ_ITEMS, 'nộp xong mới có đáp án để xem lại');
  // Người khác cùng ngày nhận đúng đề đó.
  const other = await post('round', { game: visual }, binh);
  assert.deepEqual(other.json.problem, round.problem);
  // Chơi lại: đề mới (đáp án đề chung đã lộ sau khi nộp), thấp hơn thì giữ điểm cũ.
  const lower = await play(visual, () => []);
  assert.deepEqual([lower.round.practice, lower.round.previous, lower.round.replay], [false, firstPoints, true]);
  assert.notDeepEqual(lower.round.problem, round.problem);
  assert.deepEqual([lower.answer.json.points, lower.answer.json.saved, lower.answer.json.previous, lower.answer.json.today[visual]], [0, false, firstPoints, firstPoints]);
  // Cao hơn thì thay điểm cao nhất, Bảng vàng tính theo điểm đó.
  const higher = await play(visual, (solution) => solution);
  assert.deepEqual([higher.round.previous, higher.answer.json.points, higher.answer.json.saved, higher.answer.json.previous, higher.answer.json.today[visual]],
    [firstPoints, 100, true, firstPoints, 100]);
  const same = await play(visual, (solution) => solution);
  assert.deepEqual([same.answer.json.points, same.answer.json.saved, same.answer.json.today[visual]], [100, false, 100]);
  // Xin hai đề cùng lúc: chỉ đề đầu là đề chung, nộp đề đó xem đáp án rồi chép sang đề kia không được trọn điểm.
  const opened = [(await post('round', { game: quick })).json, (await post('round', { game: quick })).json];
  assert.deepEqual(opened.map((item) => item.replay), [false, true]);
  assert.notEqual(seedOf(opened[0].roundId), seedOf(opened[1].roundId));
  // Khách: chơi tập, không lưu, không lên Bảng vàng.
  const guest = await play(numbers, (solution) => solution, { cookie: null, waitMs: 60_000 });
  assert.deepEqual([guest.round.practice, guest.answer.json.points, guest.answer.json.saved, guest.answer.json.today], [true, 100, false, null]);
  // Trò không có trong đề hôm nay: luyện thêm — đề ngẫu nhiên mỗi lần, không lưu điểm, không có "cao hơn X %".
  const extraGame = BRAIN_GROUPS[1].find((game) => game !== visual);
  const extra = await play(extraGame, (solution) => solution);
  const extraAgain = await play(extraGame, (solution) => solution);
  assert.deepEqual([extra.round.extra, extra.round.practice, extra.round.previous, extra.round.replay], [true, true, null, false]);
  assert.notDeepEqual(extra.round.problem, extraAgain.round.problem, 'luyện thêm: đề ngẫu nhiên');
  assert.deepEqual([extra.answer.json.points, extra.answer.json.saved, extra.answer.json.extra, extra.answer.json.percent, extra.answer.json.today],
    [100, false, true, null, { [visual]: 100 }]);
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
  const games = (await view()).games;
  const expected = {};
  const check = async (label, result) => {
    assert.deepEqual(result.answer.json.today, expected, `${label}: today trong câu trả lời`);
    assert.deepEqual((await view()).me.today, expected, `${label}: GET /api/v1/brain`);
  };
  // [nhóm, số câu / lượt / ô đúng]: nhóm 0 trí nhớ, 1 hình, 2 số, 3 tính nhanh, 4 tập trung.
  const steps = [[1, 6], [0, 7], [1, 3], [2, 5], [0, 12], [3, 10], [1, 9], [4, 12], [2, 2], [3, 14]];
  for (const [group, right] of steps) {
    const game = games[group];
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
  assert.deepEqual(Object.keys(expected).sort(), [...games].sort());
  const total = Object.values(expected).reduce((sum, value) => sum + value, 0);
  assert.deepEqual((await view()).board.today.find((row) => row.name === 'An'), { name: 'An', points: total, games: 5, you: true });
});

test('trí tuệ: qua 0h — đề bắt đầu trước 0h vẫn tính cho ngày đó, ngày mới bắt đầu lại, điểm hôm qua còn nguyên', async () => {
  const { view, play, clock, accounts } = setup();
  // 23:55 ngày 20/11 giờ California (múi giờ của setup).
  clock.now = Date.UTC(2026, 10, 21, 7, 55);
  const first = await view();
  assert.deepEqual([first.day, first.nextAt, first.me.yesterday], ['2026-11-20', Date.UTC(2026, 10, 21, 8, 0), { points: 0, games: 0 }]);
  const [, visual, numbers] = first.games;
  const full = await play(visual, (solution) => solution, { waitMs: 60_000 });
  assert.deepEqual([full.answer.json.pastDay, full.answer.json.today], [false, { [visual]: 100 }]);
  // Trò nhóm số mở lúc 23:59, nộp lúc 00:01: vẫn được tính cho ngày 20 (trước đây bị bỏ mà không báo).
  clock.now = Date.UTC(2026, 10, 21, 7, 59);
  const late = await play(numbers, answersFor(numbers, 7), { waitMs: 120_000 });
  const lateJson = late.answer.json;
  const latePoints = lateJson.points;
  assert.ok(latePoints > 0 && latePoints < 100, `${numbers}: ${latePoints}`);
  assert.deepEqual([late.answer.status, lateJson.saved, lateJson.best, lateJson.day, lateJson.pastDay, lateJson.today],
    [200, true, latePoints, '2026-11-20', true, {}]);
  // Ngày mới: Đề hôm nay trống (trò của ngày mới), hôm qua còn đủ, mốc đổi ngày kế tiếp.
  const next = await view();
  assert.deepEqual([next.day, next.me.today, next.me.yesterday, next.nextAt], ['2026-11-21', {}, { points: 100 + latePoints, games: 2 }, Date.UTC(2026, 10, 22, 8, 0)]);
  // Trò đầu tiên của ngày mới là đề chung mới; chỉ tính cho hôm nay.
  const quick = next.games[3];
  const fast = await play(quick, answersFor(quick, 10));
  const fastPoints = fast.answer.json.points;
  assert.deepEqual([fast.round.replay, fast.round.previous, fast.answer.json.pastDay, fast.answer.json.today], [false, null, false, { [quick]: fastPoints }]);
  assert.deepEqual((await view()).me.yesterday, { points: 100 + latePoints, games: 2 });
  const stored = accounts.database.prepare('SELECT day, game, points FROM brain_daily ORDER BY day, game').all().map((row) => [row.day, row.game, row.points]);
  const rows = [['2026-11-20', visual, 100], ['2026-11-20', numbers, latePoints], ['2026-11-21', quick, fastPoints]];
  assert.deepEqual(stored, rows.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])));
  // Ngày đổi giờ mùa đông (1/11/2026 ở California): mốc 0h vẫn đúng.
  clock.now = Date.UTC(2026, 10, 1, 6, 0);
  assert.equal((await view()).nextAt, Date.UTC(2026, 10, 1, 7, 0));
  clock.now = Date.UTC(2026, 10, 1, 12, 0);
  assert.equal((await view()).nextAt, Date.UTC(2026, 10, 2, 8, 0));
});

test('trí tuệ: chuỗi ngày làm đủ 5 trò của đề ngày đó (trò luyện thêm không tính; ngày cũ đủ 5 trò cũ vẫn tính), bỏ một ngày là tính lại', async () => {
  const { view, play, clock, accounts, binh } = setup();
  const finishDay = async (cookie) => {
    for (const game of (await view(cookie)).games) await play(game, answersFor(game, game === 'bells' ? BELL_START : 0), { cookie });
  };
  await finishDay();
  assert.equal((await view()).me.streak, 1);
  clock.now += 24 * 3_600_000;
  assert.equal((await view()).me.streak, 1, 'hôm nay chưa làm vẫn giữ chuỗi tới hôm qua');
  // Chơi đủ 5 trò luyện thêm (không có trong đề) không thành ngày đủ.
  const today = (await view()).games;
  for (const game of BRAIN_GAMES.filter((name) => !today.includes(name))) await play(game, answersFor(game, 0));
  assert.equal((await view()).me.streak, 1);
  await finishDay();
  assert.equal((await view()).me.streak, 2);
  clock.now += 2 * 24 * 3_600_000;
  assert.equal((await view()).me.streak, 0);
  await finishDay();
  assert.equal((await view()).me.streak, 1);
  // Ngày trước khi có kho trò (Bình chưa chơi ngày nào): đủ 5 trò cũ là ngày đủ; thiếu một trò thì không.
  await finishDay(binh);
  const { day } = await view(binh);
  const accountId = accounts.database.prepare("SELECT id FROM accounts WHERE username = 'binh.tritue'").get().id;
  const insert = accounts.database.prepare('INSERT INTO brain_daily (account_id, day, game, points, display_name, at) VALUES (?, ?, ?, 10, ?, 0)');
  const [one, two, three] = [previousDay(day), previousDay(previousDay(day)), previousDay(previousDay(previousDay(day)))];
  for (const game of LEGACY_DAILY) insert.run(accountId, one, game, 'Bình');
  for (const game of LEGACY_DAILY.slice(1)) insert.run(accountId, three, game, 'Bình');
  assert.equal((await view(binh)).me.streak, 2);
  for (const game of LEGACY_DAILY) insert.run(accountId, two, game, 'Bình');
  assert.equal((await view(binh)).me.streak, 3, 'ngày thiếu một trò cũ chặn chuỗi');
  assert.deepEqual((await view(binh)).me.yesterday, { points: 50, games: 5 }, 'hôm qua tính 5 trò cũ');
});

test('trí tuệ: kho trò — mỗi ngày mỗi nhóm một trò, đổi theo ngày, trò nào cũng có ngày được chọn', async () => {
  const counts = Object.fromEntries(BRAIN_GAMES.map((game) => [game, 0]));
  for (let seed = 0; seed < 400; seed += 1) {
    const games = dailyGames(seed * 2_654_435_761);
    assert.deepEqual(games, dailyGames(seed * 2_654_435_761));
    games.forEach((game, index) => {
      assert.ok(BRAIN_GROUPS[index].includes(game));
      counts[game] += 1;
    });
  }
  for (const [game, count] of Object.entries(counts)) assert.ok(count > 140 && count < 260, `${game} được chọn ${count}/400 ngày`);
  // API: 30 ngày liên tiếp, trò của ngày đổi theo ngày, ai xem cũng thấy cùng 5 trò.
  const { view, clock, binh } = setup();
  const seen = new Set();
  const sets = new Set();
  for (let day = 0; day < 30; day += 1) {
    const mine = await view();
    assert.deepEqual((await view(binh)).games, mine.games);
    assert.deepEqual((await view(null)).games, mine.games);
    for (const game of mine.games) seen.add(game);
    sets.add(mine.games.join());
    clock.now += 24 * 3_600_000;
  }
  assert.equal(seen.size, BRAIN_GAMES.length, 'trò nào cũng có ngày vào đề');
  assert.ok(sets.size >= 10, `${sets.size} bộ trò khác nhau trong 30 ngày`);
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
  assert.deepEqual(seen.board.quiz, [{ name: 'Bình', wins: 2, plays: 3 }, { name: 'An', wins: 1, plays: 2, you: true }]);
  assert.deepEqual(seen.me.ranks.quiz, { rank: 2, name: 'An', wins: 1, plays: 2 });
  assert.deepEqual(seen.me.quiz, { wins: 1, plays: 2 });
  clock.now += 8 * 24 * 3_600_000;
  seen = await view(an);
  assert.deepEqual([seen.board.quiz, seen.me.quiz], [[], { wins: 0, plays: 0 }], 'quá 7 ngày thì không tính');
});

test('trí tuệ: Bảng vàng nhiều tiêu chí — từng trò hôm nay, 7 ngày, chuỗi ngày, Đấu trí, hạng của mình ngoài top', async () => {
  const { options, accounts, view, play, clock, an, binh } = setup();
  const idOf = (username) => accounts.database.prepare('SELECT id FROM accounts WHERE username = ?').get(username).id;
  const [anId, binhId] = [idOf('an.tritue'), idOf('binh.tritue')];
  const { day, games } = await view();
  const days = [day];
  while (days.length < 8) days.push(previousDay(days.at(-1)));
  const insert = accounts.database.prepare('INSERT INTO brain_daily (account_id, day, game, points, display_name, at) VALUES (?, ?, ?, ?, ?, ?)');
  // 25 người làm đủ đề hôm nay (X01 cao nhất), Tuần chỉ chơi 6 ngày trước (và 7 ngày trước — ngoài bảng tuần), Chuỗi đủ 5
  // trò cũ 3 ngày liền tới hôm qua (ngày trước khi có kho trò).
  for (let index = 1; index <= 25; index += 1) {
    const name = `X${String(index).padStart(2, '0')}`;
    for (const game of games) insert.run(`x-${index}`, day, game, 100 - index, name, clock.now - 60_000 + index);
  }
  for (const date of [days[6], days[7]]) for (const game of LEGACY_DAILY) insert.run('w-1', date, game, 100, 'Tuần', 0);
  for (const date of days.slice(1, 4)) for (const game of LEGACY_DAILY) insert.run('s-1', date, game, 20, 'Chuỗi', 0);
  // An làm trọn một trò Hình (điểm mới làm Bảng vàng tính lại).
  const visual = games[1];
  await play(visual, (solution) => solution);

  let seen = await view();
  const { board, me: { ranks } } = seen;
  assert.equal(board.today.length, 20, 'top 20');
  assert.deepEqual(board.today[0], { name: 'X01', points: 5 * 99, games: 5 });
  assert.equal(board.today.some((row) => row.you), false);
  assert.deepEqual(ranks.today, { rank: 26, name: 'An', points: 100, games: 1 }, 'ngoài top vẫn biết hạng');
  assert.equal(seen.players, 26);
  // Từng trò hôm nay: top 10, An làm trọn trò Hình nên đứng đầu trò đó.
  assert.deepEqual(Object.keys(board.games), games);
  assert.equal(board.games[games[0]].length, 10);
  assert.deepEqual(board.games[visual][0], { name: 'An', points: 100, you: true });
  assert.deepEqual(ranks.games, { [visual]: { rank: 1, name: 'An', points: 100 } });
  // 7 ngày: Tuần 500 điểm (ngày thứ 8 không tính) đứng đầu, X01 495.
  assert.deepEqual(board.week.slice(0, 2), [{ name: 'Tuần', points: 500, days: 1 }, { name: 'X01', points: 495, days: 1 }]);
  assert.deepEqual(ranks.week, { rank: 28, name: 'An', points: 100, days: 1 }, 'sau Tuần, 25 người X, Chuỗi (300 điểm)');
  // Chuỗi ngày: Chuỗi 3 ngày (5 trò cũ) trên những người mới đủ hôm nay; An chưa đủ ngày nào nên không có hạng.
  assert.deepEqual(board.streak[0], { name: 'Chuỗi', days: 3 });
  assert.deepEqual(board.streak[1], { name: 'X01', days: 1 });
  assert.equal(ranks.streak, undefined);

  // Đấu trí: máy realtime báo kết quả; chỉ nhận người có đề trong trận, gửi lại không tính hai lần.
  const internal = (path, body) => request(options, 'POST', path, { body, headers: { 'x-internal-key': internalKey(SECRET) } });
  const duelId = (index) => `g-${String(index).padStart(8, '0')}-0000-4000-8000-000000000000`;
  assert.equal((await internal('/internal/brain/duel', { challengeId: duelId(1), from: { accountId: anId }, to: { accountId: binhId } })).status, 200);
  assert.equal((await internal('/internal/brain/duel', { challengeId: duelId(2), from: { accountId: anId }, to: { bot: true } })).status, 200);
  const result = (challengeId, players) => internal('/internal/brain/duel/result', { challengeId, players });
  assert.equal((await request(options, 'POST', '/internal/brain/duel/result', { body: { challengeId: duelId(1), players: [] } })).status, 403);
  assert.equal((await result(duelId(1), [{ accountId: anId, outcome: 2 }])).json.code, 'INVALID');
  assert.equal((await result(duelId(9), [{ accountId: anId, outcome: 1 }])).json.code, 'ROUND_NOT_FOUND');
  assert.equal((await result(duelId(1), [{ accountId: anId, displayName: 'An', outcome: 1 }, { accountId: binhId, displayName: 'Bình', outcome: -1 }])).json.saved, 2);
  assert.equal((await result(duelId(1), [{ accountId: anId, displayName: 'An', outcome: 1 }])).json.saved, 0, 'gửi lại không tính');
  assert.equal((await result(duelId(2), [{ accountId: binhId, displayName: 'Bình', outcome: 1 }])).json.saved, 0, 'không có đề trong trận');
  assert.equal((await result(duelId(2), [{ accountId: anId, displayName: 'An', outcome: 1 }])).json.saved, 1);
  seen = await view();
  assert.deepEqual([seen.board.duel, seen.me.duel, seen.me.ranks.duel], [[{ name: 'An', wins: 2, plays: 2, you: true }], { wins: 2, plays: 2 }, { rank: 1, name: 'An', wins: 2, plays: 2 }]);
  assert.deepEqual((await view(binh)).me.duel, { wins: 0, plays: 1 }, 'chưa thắng trận nào thì không lên bảng');

  // Khách: thấy bảng, không có dòng "của bạn"; dữ liệu không lộ mã tài khoản.
  const guest = await view(null);
  assert.equal(guest.me, null);
  const text = JSON.stringify(guest.board);
  assert.equal(text.includes('"you"'), false);
  for (const id of [anId, binhId, 'x-1', 's-1', 'w-1']) assert.equal(text.includes(`"${id}"`), false);
  assert.equal(JSON.stringify(seen).includes(anId), false);
  // Quá 7 ngày: Đấu trí và bảng tuần trống dần.
  clock.now += 8 * 24 * 3_600_000;
  seen = await view();
  assert.deepEqual([seen.board.duel, seen.board.week, seen.board.today, seen.board.streak], [[], [], [], []]);
});

test('trí tuệ: quản trị xem / đặt / xóa điểm qua Telegram (/diemtt), Bảng vàng và chuỗi ngày đổi theo ngay', async () => {
  const { options, accounts, view, binh } = setup();
  Object.assign(options, { telegramWebhookSecret: 'telegram-secret-123', telegramChatId: '-100123' });
  let updateId = 7000;
  const hook = async (text) => {
    updateId += 1;
    const message = { chat: { id: -100123 }, from: { username: 'quantri' }, text };
    const reply = await request(options, 'POST', '/api/v1/telegram', { body: { update_id: updateId, message }, headers: { 'x-telegram-bot-api-secret-token': 'telegram-secret-123' } });
    assert.equal(reply.status, 200);
    return reply.json.text;
  };
  const anId = accounts.database.prepare('SELECT id FROM accounts WHERE username = ?').get('an.tritue').id;
  const { day, games } = await view();
  const yesterday = previousDay(day);

  assert.match(await hook('/diemtt'), /Cú pháp/);
  assert.match(await hook('xin chào'), /\/diemtt <tài_khoản>/, 'có trong danh sách cú pháp');
  assert.match(await hook('/diemtt ai.do'), /Không tìm thấy tài khoản: ai\.do/);
  let text = await hook('/diemtt an.tritue');
  assert.match(text, new RegExp(`An \\(an\\.tritue\\) · đề ngày ${day}`));
  for (const [index, game] of games.entries()) assert.match(text, new RegExp(`${index + 1}\\. .+\\(${game}\\): —`));
  assert.match(text, /Tổng 0\/500 · 0\/5 trò · chuỗi 0 ngày/);

  // Đặt theo mã trò và theo số thứ tự; đặt lại là ghi đè (kể cả thấp hơn), không giữ điểm cao nhất.
  text = await hook(`/diemtt an.tritue ${games[2]} 90`);
  assert.match(text, /Đã đặt điểm Trí tuệ:\n.+: — → 90/);
  assert.match(text, /hạng hôm nay 1\/1/);
  assert.match(await hook(`/diemtt an.tritue ${games[2]} 30`), /: 90 → 30/);
  assert.match(await hook(`/diemtt ${anId} 1 75`), /: — → 75/, 'nhận cả mã tài khoản');
  let seen = await view();
  assert.deepEqual(seen.me.today, { [games[0]]: 75, [games[2]]: 30 });
  assert.deepEqual((await view(binh)).board.today, [{ name: 'An', points: 105, games: 2 }], 'Bảng vàng tính lại ngay');

  // Cả 5 trò hôm qua rồi hôm nay: chuỗi 1 → 2 ngày.
  text = await hook('/diemtt an.tritue tatca 100 homqua');
  assert.match(text, new RegExp(`đề ngày ${yesterday}`));
  assert.match(text, /Tổng 500\/500 · 5\/5 trò · chuỗi 1 ngày/);
  assert.equal(text.includes('hạng hôm nay'), false, 'ngày khác không có hạng hôm nay');
  seen = await view();
  assert.deepEqual([seen.me.streak, seen.me.yesterday], [1, { points: 500, games: 5 }]);
  assert.match(await hook('/diemtt an.tritue tatca 100'), /Tổng 500\/500 · 5\/5 trò · chuỗi 2 ngày · hạng hôm nay 1\/1/);
  assert.equal((await view()).me.streak, 2);
  assert.deepEqual((await view(binh)).board.streak, [{ name: 'An', days: 2 }]);
  // Xóa một trò: hôm nay chưa đủ, chuỗi còn 1 (tới hôm qua).
  assert.match(await hook('/diemtt an.tritue 2 xoa'), /Đã xóa điểm Trí tuệ:\n.+: 100 → đã xóa[\s\S]+Tổng 400\/500 · 4\/5 trò · chuỗi 1 ngày/);
  seen = await view();
  assert.equal(seen.me.today[games[1]], undefined);
  assert.equal(seen.me.streak, 1);
  // Xem ngày khác.
  assert.match(await hook(`/diemtt an.tritue ${yesterday}`), /Tổng 500\/500/);

  // Trò cũ (trước khi có kho trò) đặt được để sửa chuỗi ngày, nhưng chưa đủ 5 trò cũ thì ngày đó không tính trò đó.
  const old = previousDay(previousDay(yesterday));
  const legacy = LEGACY_DAILY.find((game) => !(options.brain.gamesOf(old)).includes(game));
  if (legacy) assert.match(await hook(`/diemtt an.tritue ${legacy} 50 ${old}`), new RegExp(`\\(${legacy}\\): 50 · không tính`));

  // Lỗi: điểm ngoài 0–100, trò không có trong đề, ngày sau hôm nay / quá 30 ngày / không có thật, thiếu đối số.
  assert.match(await hook('/diemtt an.tritue 1 101'), /Điểm phải là số nguyên từ 0 đến 100/);
  assert.match(await hook('/diemtt an.tritue 1 abc'), /Điểm phải/);
  const missing = BRAIN_GAMES.find((game) => !games.includes(game) && !LEGACY_DAILY.includes(game));
  assert.match(await hook(`/diemtt an.tritue ${missing} 50`), new RegExp(`Trò không có trong đề ngày ${day}. Đề ngày đó: 1\\. ${games[0]}`));
  assert.match(await hook('/diemtt an.tritue 6 50'), /Trò không có trong đề/);
  const tomorrow = new Date(Date.parse(`${day}T00:00:00Z`) + 24 * 3_600_000).toISOString().slice(0, 10);
  let far = day;
  for (let step = 0; step < 31; step += 1) far = previousDay(far);
  for (const date of [tomorrow, far, '2026-02-30']) assert.match(await hook(`/diemtt an.tritue 1 50 ${date}`), /Ngày phải dạng YYYY-MM-DD/, date);
  assert.match(await hook('/diemtt an.tritue 1'), /Cú pháp/);
  assert.equal((await view()).me.today[games[0]], 100, 'lệnh lỗi không đổi gì');
});

test('trí tuệ: bot chánh điện làm Đề hôm nay — lên Bảng vàng dần trong ngày, có chuỗi ngày, mọi máy API ra như nhau', () => {
  const names = THIEN_RULES.bots.names;
  // 2026-11-20 theo giờ Los Angeles (PST, UTC−8): 0h = 08:00 UTC.
  const morning = Date.UTC(2026, 10, 20, 15);
  const night = Date.UTC(2026, 10, 21, 7, 59);
  const storeAt = (time, options = {}) => {
    const accounts = createAccountStore();
    const brain = createBrainStore({ db: accounts.database, secret: SECRET, now: () => time, timeZone: 'America/Los_Angeles', bots: names, botsFrom: '2026-11-10', ...options });
    return { accounts, brain };
  };
  const early = storeAt(morning).brain.view(null);
  const late = storeAt(night).brain.view(null);
  assert.equal(late.day, '2026-11-20');
  assert.ok(late.board.today.length >= 6 && late.board.today.length <= 20, `cuối ngày ${late.board.today.length} bot`);
  assert.ok(early.board.today.length < late.board.today.length, 'bảng hôm nay đông dần trong ngày');
  assert.equal(late.players, late.board.today.length, 'không có người thật');
  // Buổi sáng là phần đầu của buổi tối: bot đã có tên thì tối vẫn còn, làm thêm trò thì điểm chỉ tăng.
  for (const row of early.board.today) {
    const later = late.board.today.find((item) => item.name === row.name);
    assert.ok(later && later.games >= row.games && later.points >= row.points, row.name);
  }
  for (const row of late.board.today) {
    assert.ok(names.includes(row.name));
    assert.ok(row.games >= 1 && row.games <= 5 && row.points >= 0 && row.points <= 500, JSON.stringify(row));
  }
  for (const rows of Object.values(late.board.games)) for (const row of rows) assert.ok(row.points >= 0 && row.points <= 100);
  // Có bot làm đều: 7 ngày có người nhiều ngày, chuỗi ngày không dài hơn số ngày từ botsFrom (11 ngày).
  assert.ok(late.board.week.some((row) => row.days >= 3));
  assert.ok(late.board.streak.length > 0 && late.board.streak[0].days >= 2 && late.board.streak[0].days <= 11, JSON.stringify(late.board.streak[0]));
  // Máy API khác cùng secret ra cùng bảng; secret khác thì bot khác.
  assert.deepEqual(storeAt(night).brain.view(null).board, late.board);
  const other = createBrainStore({ db: createAccountStore().database, secret: `${SECRET}-khac`, now: () => night, timeZone: 'America/Los_Angeles', bots: names, botsFrom: '2026-11-10' });
  assert.notDeepEqual(other.view(null).board.today, late.board.today);
  // Trước botsFrom, hoặc không có kho tên bot: không có bot.
  assert.deepEqual(storeAt(night, { botsFrom: '2026-11-21' }).brain.view(null).board.today, []);
  assert.deepEqual(storeAt(night, { bots: [] }).brain.view(null).board.week, []);

  // Người thật xếp chung với bot; dòng của mình có you, bot không lộ mã; % "cao hơn người chơi hôm nay" tính cả bot.
  const { accounts, brain } = storeAt(night);
  const me = accounts.register({ username: 'nguoi.that', password: 'matkhau123', displayName: 'Người Thật' }).account;
  const game = late.games[0];
  const round = brain.round({ accountId: me.id, game });
  const solution = buildPuzzle(game, accounts.database.prepare('SELECT seed FROM brain_rounds WHERE id = ?').get(round.roundId).seed).answers;
  const answer = brain.answer({ accountId: me.id, displayName: me.displayName, roundId: round.roundId, answers: answersFor(game, 999)(solution, round.problem) });
  assert.equal(answer.ok, true, JSON.stringify(answer));
  const doneBots = late.board.games[game].length;
  assert.ok(doneBots >= 5, `${doneBots} bot đã làm ${game}`);
  assert.equal(typeof answer.percent, 'number');
  const mine = brain.view(me.id);
  assert.equal(mine.players, late.players + 1);
  assert.equal(mine.board.today.filter((row) => row.you).length + (mine.me.ranks.today.rank > 20 ? 1 : 0), 1);
  assert.equal(mine.me.ranks.today.name, 'Người Thật');
  assert.equal(JSON.stringify(mine).includes('bot:'), false);
});
