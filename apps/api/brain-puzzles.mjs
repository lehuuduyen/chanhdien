// Khu Trí tuệ (app 🧠 trong điện thoại chánh điện): sinh đề cho kho 10 trò của "Đề hôm nay" (mỗi ngày 5 trò) và 30 câu
// "Test IQ vui", chấm điểm, đổi điểm test ra chỉ số tham khảo. Đề do code tự sinh từ một hạt giống (seed) nên không cạn, không chép đề có bản
// quyền, và server dựng lại được đúng đề lúc chấm (không phải lưu đáp án). Trình duyệt chỉ nhận đề, không nhận đáp án
// (trừ những gì phải hiện ra màn hình để chơi: thứ tự chuông, ô sáng, màu mực, phép tính, hình lạ).
//
// Độ khó mỗi câu 1–5; từ 3 trở lên là "câu khó". Mọi bài nhiều câu có 80 % câu khó (HARD_SHARE): Test IQ 24 / 30 câu,
// Đố hình và Đố số của Đề hôm nay 8 / 10 câu, Tính nhẩm và Màu mực 4 / 5 câu.
//
// Loại câu (kind):
//   matrix   — Ma trận: bảng 3 × 3, hình / màu / số lượng / cỡ đổi theo luật hàng, cột, chéo (mỗi hàng / cột đủ 3 giá
//              trị) hoặc cộng (cột 3 = cột 1 + cột 2); chọn ô còn thiếu. Câu khó có 3–4 thuộc tính cùng đổi.
//   rotation — Xoay hình: hình ghép từ 4–6 ô vuông; chọn hình là chính nó đã xoay (các phương án còn lại là hình lật).
//   series   — Dãy số: 20 kiểu (cộng, nhân, bình phương, lập phương, Fibonacci, số nguyên tố, hiệu tăng gấp đôi, xen kẽ
//              hai dãy, xen kẽ hai phép, giai thừa…); tìm số kế tiếp.
//   numgrid  — Bảng số: mỗi hàng 3 số theo cùng một phép (a + b, a × b, (a + b) × 2, a² + b, tổng hàng không đổi…);
//              tìm số còn thiếu. Hai hàng đầu chỉ khớp đúng một phép.
//   analogy  — Tương quan hình: A đổi thành B ở vài thuộc tính (hình / màu / số lượng / cỡ / nét); C giống A ở các thuộc
//              tính đó, đổi C theo đúng cách ấy.
//   balance  — Cân hình: suy ra giá trị từng biểu tượng từ 2–3 phương trình hình rồi tính nhóm hình cuối.
//   oddone   — Khác loại: 5 hình, 4 hình cùng một đặc điểm, tìm hình còn lại.
//   figseq   — Dãy hình: chấm / tam giác đi quanh khung 3 × 3, mũi tên ở giữa xoay theo nấc; chọn khung kế tiếp.
//   numfig   — Số trong hình: số giữa tam giác tính từ 3 số ở đỉnh; tìm số giữa của tam giác thứ ba.
//   code     — Mã chữ: từ 4 chữ cái mã hóa bằng cách dời chữ (có thể đảo ngược); tìm mã của từ khác.
//   fold     — Gấp giấy: tờ giấy 4 × 4 gấp đôi 1–3 lần, đục lỗ; mở ra thì lỗ ở đâu.
//   net      — Gấp hình hộp: lưới 6 ô nào gấp được (câu khó nhất có khi hỏi ngược: không gấp được) thành hình lập phương.
//   mirror   — Ảnh trong gương: hình trên lưới, gương bên phải / bên dưới; chọn ảnh trong gương.
// Trò (mỗi trò tối đa 100 điểm, Đề hôm nay 5 trò tối đa 500), theo nhóm — mỗi ngày mỗi nhóm một trò:
//   Trí nhớ
//   bells   — Nhớ tiếng chuông: chuông / mõ / khánh / trống vang theo thứ tự, gõ lại; mỗi lượt dài thêm một tiếng. Từ
//             chuỗi 5 tiếng, lượt lẻ (5, 7, 9…) phải gõ NGƯỢC lại.
//   grid    — Nhớ ô sáng: vài ô sáng lên rồi tắt, chạm lại đúng các ô đó; 12 lượt, bảng và số ô tăng dần, 3 mạng.
//   Hình & không gian
//   matrix  — Đố hình: 10 câu, mỗi loại 2 câu: ma trận, xoay hình, khác loại, dãy hình, tương quan hình.
//   space   — Không gian: 10 câu: gấp giấy đục lỗ 4 câu, gấp hình hộp 3 câu, ảnh trong gương 3 câu.
//   Số & logic
//   series  — Đố số: 10 câu, mỗi loại 2 câu: dãy số, bảng số, số trong hình, mã chữ, cân hình.
//   sudoku  — Sudoku: 3 bàn (4 × 4, hai bàn 6 × 6) trong 5 phút, mỗi bàn chỉ một lời giải.
//   Tính nhanh
//   math    — Tính nhẩm 60 giây: câu khó là phép hai bước (nhân chia trước), bình phương, phần trăm, nhân / chia số lớn.
//   compare — So nhanh 45 giây: bên nào lớn hơn (hay bằng nhau); câu khó hai vế là phép tính chênh nhau rất ít.
//   Tập trung
//   stroop  — Màu mực 40 giây: chữ tên màu tô bằng màu khác; câu khó đổi luật bất ngờ (🖌 chọn màu mực / 🔤 chọn theo chữ).
//   search  — Tìm hình lạ 45 giây: bảng 3 × 3 → 6 × 6 hình giống nhau, chạm hình khác (xoay, lật, đậm nhạt, to nhỏ).

// Kho 10 trò chia 5 nhóm kỹ năng; Đề hôm nay mỗi nhóm bốc một trò (dailyGames, theo ngày). Trò không có trong đề hôm
// nay vẫn chơi được để luyện (không lưu điểm).
export const BRAIN_GROUPS = Object.freeze([
  Object.freeze(['bells', 'grid']), // Trí nhớ
  Object.freeze(['matrix', 'space']), // Hình & không gian
  Object.freeze(['series', 'sudoku']), // Số & logic
  Object.freeze(['math', 'compare']), // Tính nhanh
  Object.freeze(['stroop', 'search']), // Tập trung
]);
export const BRAIN_GAMES = Object.freeze(BRAIN_GROUPS.flat());
// Đề hôm nay trước khi có kho trò: ngày cũ làm đủ 5 trò này vẫn tính vào chuỗi ngày.
export const LEGACY_DAILY = Object.freeze(['bells', 'matrix', 'series', 'math', 'stroop']);
// 5 trò của một ngày (seed lấy từ ngày + secret của server), theo thứ tự nhóm.
export function dailyGames(seed) {
  const random = rng(seed);
  return BRAIN_GROUPS.map((group) => pick(random, group));
}
// Thời gian tối đa mỗi lượt (ms). Server cho thêm BRAIN_SLACK_MS cho trễ mạng / máy chậm. null: không giới hạn giờ —
// Nhớ tiếng chuông / Nhớ ô sáng tự dừng khi gõ sai (hết mạng), trang không có đồng hồ, chuỗi đủ 14 tiếng nghe + gõ lại
// mất 3–5 phút (chỉ cần nộp trong ngày; đề cũ hơn một ngày bị dọn).
export const BRAIN_LIMITS = Object.freeze({
  bells: null, grid: null, matrix: 150_000, space: 150_000, series: 150_000, sudoku: 300_000,
  math: 60_000, compare: 45_000, stroop: 40_000, search: 45_000, iq: 1_200_000, duel: 180_000,
});
export const BRAIN_SLACK_MS = 15_000;
export const HARD_SHARE = 0.8;
export const HARD_LEVEL = 3;
export const BELL_SEQUENCE = 14;
export const BELL_START = 3;
export const QUIZ_ITEMS = 10;
export const SPEED_ITEMS = 60;
export const IQ_ITEMS = 30;
export const IQ_KINDS = Object.freeze(['matrix', 'rotation', 'oddone', 'figseq', 'analogy', 'series', 'numgrid', 'numfig', 'balance', 'code']);
// Số câu mỗi loại trong Test IQ.
export const IQ_PER_KIND = 3;
// Đấu trí 1–1 (khiêu chiến trong phòng): hai bên cùng một đề DUEL_ITEMS câu, ai đúng nhiều hơn thắng, bằng thì ai nhanh hơn.
export const DUEL_ITEMS = 10;
// Đố vui nhiều người (phòng chánh điện): QUIZ_ROOM_ITEMS câu, 2 dễ rồi 10 khó (83 %), đủ 10 loại; máy realtime giữ đáp án.
export const QUIZ_ROOM_ITEMS = 12;
// Chỉ số tham khảo khi chưa đủ người làm bài: giữ cùng tỉ lệ với thang cũ 9 ± 3,5 / 20 sau khi tăng lên 30 câu.
export const IQ_PRIOR = Object.freeze({ mean: 13.5, sd: 5.25 });
// Đủ IQ_SAMPLE_MIN bài đã làm thì tính theo người chơi thật; hiện "cao hơn X % người làm bài" từ IQ_PERCENT_MIN bài.
export const IQ_SAMPLE_MIN = 100;
export const IQ_PERCENT_MIN = 30;

// Lượt Nhớ tiếng chuông phải gõ ngược: chuỗi từ 5 tiếng, độ dài lẻ.
export const bellReverse = (length) => length >= 5 && length % 2 === 1;

// ---- Số ngẫu nhiên có hạt giống (mulberry32): cùng seed ra cùng đề ----
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (random, min, max) => min + Math.floor(random() * (max - min + 1));
const pick = (random, list) => list[Math.floor(random() * list.length)];
function shuffle(random, list) {
  const out = [...list];
  for (let index = out.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [out[index], out[other]] = [out[other], out[index]];
  }
  return out;
}
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// ---- Ma trận ----
// Một ô: s hình (0 tròn, 1 vuông, 2 tam giác, 3 cánh sen), c màu (0 vàng, 1 đỏ, 2 ngọc, 3 lam), n số lượng (1–3),
// z cỡ (0 nhỏ, 1 vừa, 2 to), f kiểu tô (0 đặc, 1 viền; cả bảng một kiểu). Luật mỗi thuộc tính trên bảng 3 × 3 (r hàng,
// k cột, p = 3 giá trị khác nhau): row cả hàng giống nhau · col cả cột giống nhau · latinA / latinB mỗi hàng, cột đủ
// 3 giá trị (chéo hai chiều) · sum (chỉ số lượng) cột 3 = cột 1 + cột 2 · const cả bảng một giá trị. Ô thiếu là ô cuối.
const ATTRS = ['s', 'c', 'n', 'z'];
const VALUES = { s: [0, 1, 2, 3], c: [0, 1, 2, 3], n: [1, 2, 3], z: [0, 1, 2] };
const DEFAULTS = { s: null, c: null, n: null, z: 1 };
const RULE_AT = {
  row: (r) => r,
  col: (r, k) => k,
  latinA: (r, k) => (r + k) % 3,
  latinB: (r, k) => (r + 2 * k) % 3,
};
const SUM_ROWS = [[1, 1, 2], [1, 2, 3], [2, 1, 3]];
// Độ khó 1–5: các luật được dùng (mỗi luật một thuộc tính; còn lại giữ nguyên cả bảng).
const MATRIX_PLANS = {
  1: [['row'], ['col']],
  2: [['row', 'col'], ['col', 'row'], ['latinA']],
  3: [['latinA', 'col', 'row'], ['row', 'latinA', 'col'], ['latinB', 'latinA'], ['sum', 'row']],
  4: [['latinA', 'latinB', 'col'], ['sum', 'latinA', 'row'], ['latinA', 'row', 'col', 'latinB'], ['sum', 'latinB', 'latinA']],
  5: [['latinA', 'latinB', 'latinA', 'latinB'], ['sum', 'latinA', 'latinB', 'col'], ['latinB', 'latinA', 'row', 'latinA'], ['sum', 'latinB', 'latinA', 'latinB']],
};

// Ô cuối `option` có làm cả bảng theo luật không (thuộc tính nào cũng phải theo một luật, cùng kiểu tô). Dùng để loại
// phương án sai vô tình cũng hợp luật (đề chỉ có một đáp án).
export function matrixConsistent(cells, option) {
  const grid = [...cells, option];
  if (!grid.every((cell) => cell.f === grid[0].f)) return false;
  return ATTRS.every((attr) => {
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

export function matrixItem(random, level) {
  for (;;) {
    const item = matrixTry(random, clamp(level, 1, 5));
    if (item) return item;
  }
}

function matrixTry(random, level) {
  const plan = pick(random, MATRIX_PLANS[level]);
  const rules = {};
  const free = shuffle(random, ATTRS.filter((attr) => attr !== 'n' || !plan.includes('sum')));
  for (const rule of plan) {
    const attr = rule === 'sum' ? 'n' : free.shift();
    rules[attr] = { rule, values: rule === 'sum' ? shuffle(random, SUM_ROWS) : shuffle(random, VALUES[attr]).slice(0, 3) };
    // Số lượng theo cột ở mức dễ: tăng dần 1, 2, 3 cho dễ nhìn.
    if (attr === 'n' && rule === 'col' && level <= 2) rules[attr].values = [1, 2, 3];
  }
  for (const attr of ATTRS) {
    if (!rules[attr]) rules[attr] = { rule: 'const', values: [DEFAULTS[attr] ?? pick(random, VALUES[attr])] };
  }
  const fill = level >= 4 ? int(random, 0, 1) : 0;
  const cellAt = (r, k) => {
    const cell = { f: fill };
    for (const attr of ATTRS) {
      const { rule, values } = rules[attr];
      cell[attr] = rule === 'const' ? values[0] : rule === 'sum' ? values[r][k] : values[RULE_AT[rule](r, k)];
    }
    return cell;
  };
  const cells = [];
  for (let r = 0; r < 3; r += 1) for (let k = 0; k < 3; k += 1) cells.push(cellAt(r, k));
  const answer = cells.pop();
  // Phương án sai: đổi một thuộc tính, đổi hai thuộc tính, mức 4–5 có một cái chỉ khác kiểu tô. Thuộc tính theo luật
  // chéo chỉ đổi sang giá trị trong bộ 3 đang dùng (giá trị lạ vẫn làm mỗi hàng / cột đủ 3 giá trị khác nhau); cuối cùng
  // bỏ mọi phương án vô tình cũng hợp luật.
  const key = (cell) => ATTRS.map((attr) => cell[attr]).join('') + cell.f;
  const pool = (attr) => (rules[attr].rule.startsWith('latin') ? rules[attr].values : VALUES[attr]).filter((value) => value !== answer[attr]);
  const seen = new Set([key(answer)]);
  const one = [];
  const two = [];
  const add = (list, cell) => {
    if (seen.has(key(cell)) || matrixConsistent(cells, cell)) return;
    seen.add(key(cell));
    list.push(cell);
  };
  for (const attr of shuffle(random, ATTRS)) for (const value of shuffle(random, pool(attr))) add(one, { ...answer, [attr]: value });
  const varying = ATTRS.filter((attr) => rules[attr].rule !== 'const');
  for (let tries = 0; tries < 12 && two.length < 2; tries += 1) {
    const [a, b] = shuffle(random, varying.length >= 2 ? varying : ATTRS);
    add(two, { ...answer, [a]: pick(random, pool(a)), [b]: pick(random, pool(b)) });
  }
  const options = [...shuffle(random, one).slice(0, level >= 4 ? 3 : 4), ...two.slice(0, 1)];
  if (level >= 4) {
    const flipped = { ...answer, f: 1 - answer.f };
    if (!seen.has(key(flipped))) options.push(flipped);
  }
  for (const cell of shuffle(random, [...one, ...two])) if (options.length < 5 && !options.includes(cell)) options.push(cell);
  if (options.length < 5) return null;
  const order = shuffle(random, [answer, ...options.slice(0, 5)]);
  return { problem: { kind: 'matrix', level, cells, options: order }, answer: order.indexOf(answer) };
}

// ---- Xoay hình ----
// Hình ghép từ ô vuông (tọa độ [x, y]); chuẩn hóa = dời về góc (0, 0) rồi sắp xếp, so được bằng chuỗi.
const normalize = (shape) => {
  const minX = Math.min(...shape.map(([x]) => x));
  const minY = Math.min(...shape.map(([, y]) => y));
  return shape.map(([x, y]) => [x - minX, y - minY]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
};
const shapeKey = (shape) => normalize(shape).map(([x, y]) => `${x},${y}`).join(';');
const rotate = (shape, turns) => {
  let out = shape;
  for (let index = 0; index < turns; index += 1) out = out.map(([x, y]) => [-y, x]);
  return normalize(out);
};
const mirror = (shape) => normalize(shape.map(([x, y]) => [-x, y]));
export const rotationsOf = (shape) => [0, 1, 2, 3].map((turns) => shapeKey(rotate(shape, turns)));

export function rotationItem(random, level) {
  const cellCount = level >= 5 ? 7 : level >= 4 ? 6 : 5;
  const span = level >= 4 ? 4 : 3;
  for (;;) {
    // Hình liền khối: bắt đầu một ô, thêm dần ô kề.
    const cells = [[int(random, 0, span - 1), int(random, 0, span - 1)]];
    for (let guard = 0; cells.length < cellCount && guard < 200; guard += 1) {
      const [x, y] = pick(random, cells);
      const [dx, dy] = pick(random, [[1, 0], [-1, 0], [0, 1], [0, -1]]);
      const next = [x + dx, y + dy];
      if (next[0] < 0 || next[1] < 0 || next[0] >= span || next[1] >= span) continue;
      if (!cells.some(([cx, cy]) => cx === next[0] && cy === next[1])) cells.push(next);
    }
    if (cells.length < cellCount) continue;
    const shape = normalize(cells);
    const turns = rotationsOf(shape);
    const mirrored = mirror(shape);
    const flips = [0, 1, 2, 3].map((index) => rotate(mirrored, index));
    // Hình phải "có tay trái tay phải": hình lật không trùng bất kỳ hình xoay nào; đủ 3 hình lật khác nhau làm phương án sai.
    if (flips.some((flip) => turns.includes(shapeKey(flip)))) continue;
    const wrong = [];
    for (const flip of shuffle(random, flips)) if (!wrong.some((other) => shapeKey(other) === shapeKey(flip))) wrong.push(flip);
    const rotated = [1, 2, 3].map((index) => rotate(shape, index)).filter((form) => shapeKey(form) !== shapeKey(shape));
    if (wrong.length < 3 || !rotated.length) continue;
    const answer = pick(random, rotated);
    const order = shuffle(random, [answer, ...wrong.slice(0, 3)]);
    return { problem: { kind: 'rotation', level, shape, options: order }, answer: order.indexOf(answer) };
  }
}

// ---- Dãy số ----
const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61];
const SERIES_KINDS = {
  1: ['add', 'sub'],
  2: ['mul', 'add', 'square', 'sub'],
  3: ['grow', 'square', 'mulAdd', 'interleave', 'alternate', 'triangle'],
  4: ['fib', 'alternateMul', 'squarePlus', 'primes', 'doubleDiff', 'growMul', 'interleaveMul'],
  5: ['factorial', 'cube', 'fibMul', 'powerPlus', 'mulSub', 'cubeMinus', 'primeGap', 'squareAlternate'],
};
function seriesTerms(random, level) {
  const kind = pick(random, SERIES_KINDS[clamp(level, 1, 5)]);
  const terms = [];
  const push = (count, next) => {
    for (let index = 0; index < count; index += 1) terms.push(next(index));
  };
  if (kind === 'add') {
    const start = int(random, 1, 30);
    const step = int(random, 2, 9 + level * 2);
    push(6, (index) => start + index * step);
  } else if (kind === 'sub') {
    const step = int(random, 3, 12 + level);
    const start = step * 6 + int(random, 5, 40);
    push(6, (index) => start - index * step);
  } else if (kind === 'mul') {
    const ratio = pick(random, [2, 3]);
    const start = int(random, 1, ratio === 2 ? 6 : 3);
    push(6, (index) => start * ratio ** index);
  } else if (kind === 'square') {
    const start = int(random, 1, 7);
    push(6, (index) => (start + index) ** 2);
  } else if (kind === 'grow') {
    // Khoảng cách tăng dần: +k, +k+d, +k+2d…
    const start = int(random, 1, 20);
    const step = int(random, 1, 5);
    const more = int(random, 1, 3);
    let value = start;
    push(6, (index) => (index ? (value += step + (index - 1) * more) : value));
  } else if (kind === 'mulAdd') {
    const add = int(random, 1, 3);
    let value = int(random, 1, 4);
    push(6, (index) => (index ? (value = value * 2 + add) : value));
  } else if (kind === 'interleave') {
    // Hai dãy cộng xen kẽ: vị trí chẵn một dãy, vị trí lẻ một dãy.
    const [a, b] = [int(random, 1, 20), int(random, 40, 70)];
    const [da, db] = [int(random, 2, 7), -int(random, 2, 7)];
    push(6, (index) => (index % 2 ? b + ((index - 1) / 2) * db : a + (index / 2) * da));
  } else if (kind === 'alternate') {
    // Xen kẽ hai phép: +a rồi ×2.
    const add = int(random, 1, 5);
    let value = int(random, 1, 6);
    push(6, (index) => (index ? (value = index % 2 ? value + add : value * 2) : value));
  } else if (kind === 'triangle') {
    const start = int(random, 1, 6);
    push(6, (index) => ((start + index) * (start + index + 1)) / 2);
  } else if (kind === 'fib') {
    let [a, b] = [int(random, 1, 6), int(random, 2, 9)];
    push(6, () => {
      const value = a;
      [a, b] = [b, a + b];
      return value;
    });
  } else if (kind === 'alternateMul') {
    // Xen kẽ ×3 rồi −k.
    const sub = int(random, 1, 4);
    let value = int(random, 2, 5);
    push(6, (index) => (index ? (value = index % 2 ? value * 3 : value - sub) : value));
  } else if (kind === 'squarePlus') {
    const start = int(random, 2, 6);
    const add = pick(random, [1, 2, 3, -1, -2]);
    push(6, (index) => (start + index) ** 2 + add);
  } else if (kind === 'primes') {
    const start = int(random, 0, 8);
    push(6, (index) => PRIMES[start + index]);
  } else if (kind === 'doubleDiff') {
    // Khoảng cách gấp đôi: +d, +2d, +4d…
    const start = int(random, 1, 10);
    const step = int(random, 1, 3);
    let value = start;
    push(6, (index) => (index ? (value += step * 2 ** (index - 1)) : value));
  } else if (kind === 'growMul') {
    // Nhân tăng dần: ×2, ×3, ×4…
    let value = int(random, 1, 3);
    push(6, (index) => (index ? (value *= index + 1) : value));
  } else if (kind === 'interleaveMul') {
    // Vị trí chẵn ×2, vị trí lẻ +k.
    const [a, b] = [int(random, 1, 4), int(random, 3, 15)];
    const add = int(random, 3, 9);
    push(6, (index) => (index % 2 ? b + ((index - 1) / 2) * add : a * 2 ** (index / 2)));
  } else if (kind === 'factorial') {
    let value = 1;
    const offset = int(random, 1, 2);
    push(6, (index) => (value *= index + offset));
  } else if (kind === 'cube') {
    const start = int(random, 1, 4);
    push(6, (index) => (start + index) ** 3);
  } else if (kind === 'fibMul') {
    // Mỗi số = số trước + 2 × số trước nữa.
    let [a, b] = [int(random, 1, 4), int(random, 1, 5)];
    push(6, () => {
      const value = a;
      [a, b] = [b, b + 2 * a];
      return value;
    });
  } else if (kind === 'powerPlus') {
    const base = pick(random, [2, 3]);
    const start = int(random, 1, base === 2 ? 3 : 1);
    push(6, (index) => base ** (start + index) + (start + index));
  } else if (kind === 'mulSub') {
    // ×3 − k.
    const sub = int(random, 1, 2);
    let value = int(random, 2, 4);
    push(6, (index) => (index ? (value = value * 3 - sub) : value));
  } else if (kind === 'cubeMinus') {
    const start = int(random, 1, 4);
    push(6, (index) => (start + index) ** 3 - (start + index));
  } else if (kind === 'primeGap') {
    // Cộng lần lượt các số nguyên tố: +2, +3, +5, +7…
    let value = int(random, 1, 20);
    push(6, (index) => (index ? (value += PRIMES[index - 1]) : value));
  } else {
    // Xen kẽ hai dãy bình phương: n² ở vị trí chẵn, n² + 1… (1, 2, 4, 5, 9, 10, 16, 17…)
    const start = int(random, 1, 4);
    const add = int(random, 1, 3);
    push(6, (index) => (start + Math.floor(index / 2)) ** 2 + (index % 2 ? add : 0));
  }
  return terms;
}

export function seriesItem(random, level) {
  for (;;) {
    const terms = seriesTerms(random, level);
    const answer = terms.pop();
    if (terms.some((value) => value < 0) || answer < 0 || answer > 99_999) continue;
    const last = terms.at(-1);
    const diff = last - terms.at(-2);
    const candidates = shuffle(random, [answer + 1, answer - 1, answer + 2, answer - 2, last + diff, answer + diff, answer - Math.max(1, Math.round(Math.abs(answer - last) / 2)), answer + 10, answer - 10, last * 2]);
    const options = [answer];
    for (const value of candidates) if (options.length < 4 && value >= 0 && !options.includes(value)) options.push(value);
    if (options.length < 4) continue;
    const order = shuffle(random, options);
    return { problem: { kind: 'series', level, terms, options: order }, answer: order.indexOf(answer) };
  }
}

// ---- Bảng số ----
// Mỗi hàng a, b, c với c = phép(a, b); "const" là tổng mỗi hàng bằng nhau. Mức nào dùng phép nào.
export const NUMGRID_RULES = Object.freeze({
  add: (a, b) => a + b,
  sub: (a, b) => a - b,
  mul: (a, b) => a * b,
  double: (a, b) => (a + b) * 2,
  mulSub: (a, b) => a * b - a,
  mulAdd: (a, b) => a * b + b,
  squareAdd: (a, b) => a * a + b,
  addSquare: (a, b) => a + b * b,
  diffSquare: (a, b) => (a - b) ** 2,
  squareSub: (a, b) => a * a - b * b,
});
const NUMGRID_LEVELS = {
  1: ['add'],
  2: ['add', 'sub', 'const'],
  3: ['mul', 'double', 'const'],
  4: ['mulSub', 'mulAdd', 'squareAdd', 'diffSquare'],
  5: ['addSquare', 'squareSub', 'squareAdd', 'mulSub', 'diffSquare'],
};
// Hai hàng đầu thỏa phép nào (để bảo đảm chỉ một phép khớp).
export function numgridRulesOf(rows) {
  const out = Object.entries(NUMGRID_RULES).filter(([, rule]) => rows.every(([a, b, c]) => rule(a, b) === c)).map(([name]) => name);
  if (rows.every((row) => row[0] + row[1] + row[2] === rows[0][0] + rows[0][1] + rows[0][2])) out.push('const');
  return out;
}

export function numgridItem(random, level) {
  const names = NUMGRID_LEVELS[clamp(level, 1, 5)];
  for (;;) {
    const name = pick(random, names);
    const big = level >= 3 ? 12 : 9;
    const rows = [];
    const total = int(random, 15, 30 + level * 5);
    for (let r = 0; r < 3; r += 1) {
      let a = int(random, 2, big);
      let b = int(random, 1, big);
      if ((name === 'sub' || name === 'diffSquare' || name === 'squareSub') && b >= a) [a, b] = [b + 1, a];
      const c = name === 'const' ? total - a - b : NUMGRID_RULES[name](a, b);
      rows.push([a, b, c]);
    }
    if (rows.some((row) => row[2] < 0 || row[2] > 999)) continue;
    if (new Set(rows.map((row) => row.join())).size < 3) continue;
    // Chỉ một phép khớp hai hàng đầu; phép khác (nếu khớp) phải cho cùng đáp án hàng 3.
    const fits = numgridRulesOf(rows.slice(0, 2));
    const answer = rows[2][2];
    const [a3, b3] = rows[2];
    const others = fits.filter((other) => other !== name).map((other) => (other === 'const' ? rows[0][0] + rows[0][1] + rows[0][2] - a3 - b3 : NUMGRID_RULES[other](a3, b3)));
    if (others.some((value) => value !== answer)) continue;
    // Phương án sai: kết quả của các phép khác trên hàng 3 (bẫy hay gặp), rồi ±1, ±a, ±b.
    const traps = Object.values(NUMGRID_RULES).map((rule) => rule(a3, b3));
    const options = [answer];
    for (const value of [...shuffle(random, traps), ...shuffle(random, [answer + 1, answer - 1, answer + a3, answer - b3, answer + 2])]) {
      if (options.length < 4 && value >= 0 && !options.includes(value)) options.push(value);
    }
    if (options.length < 4) continue;
    const order = shuffle(random, options);
    const cells = rows.flat();
    cells.pop();
    return { problem: { kind: 'numgrid', level, cells, options: order }, answer: order.indexOf(answer) };
  }
}

// ---- Tương quan hình ----
// A → B đổi 1–3 thuộc tính (hình / màu / số lượng / cỡ / kiểu tô) sang giá trị khác. C giống A ở mọi thuộc tính có đổi
// và khác A ở 1–2 thuộc tính không đổi (để nhiễu), nên "đổi X thành Y" áp thẳng được cho C: đáp án là C với các thuộc
// tính đó lấy giá trị của B. Không có thứ tự ẩn — trước đây đề đổi theo vòng tròn → vuông → tam giác → cánh sen, người
// chơi không thể biết thứ tự đó.
const ANALOGY_ATTRS = ['s', 'c', 'n', 'z', 'f'];
const ANALOGY_VALUES = { s: [0, 1, 2, 3], c: [0, 1, 2, 3], n: [1, 2, 3], z: [0, 1, 2], f: [0, 1] };
const cellKey = (cell) => ANALOGY_ATTRS.map((attr) => cell[attr]).join(':');
const otherValue = (random, attr, ...not) => pick(random, ANALOGY_VALUES[attr].filter((value) => !not.includes(value)));

export function analogyTarget(a, b, c) {
  return Object.fromEntries(ANALOGY_ATTRS.map((attr) => [attr, a[attr] !== b[attr] ? b[attr] : c[attr]]));
}

const randomCell = (random) => ({
  s: int(random, 0, 3), c: int(random, 0, 3), n: int(random, 1, 3), z: int(random, 0, 2), f: int(random, 0, 1),
});

export function analogyItem(random, level) {
  const hard = clamp(level, 1, 5);
  const eligible = hard >= 4 ? ANALOGY_ATTRS : ANALOGY_ATTRS.filter((attr) => attr !== 'f');
  const changed = shuffle(random, eligible).slice(0, [1, 1, 2, 2, 3][hard - 1]);
  const kept = ANALOGY_ATTRS.filter((attr) => !changed.includes(attr));
  const a = randomCell(random);
  const b = { ...a };
  for (const attr of changed) b[attr] = otherValue(random, attr, a[attr]);
  const c = { ...a };
  const noise = shuffle(random, kept.filter((attr) => attr !== 'f' || hard >= 4)).slice(0, hard >= 3 ? 2 : 1);
  for (const attr of noise) c[attr] = otherValue(random, attr, a[attr]);
  const answer = analogyTarget(a, b, c);
  // Bẫy hay gặp: chép nguyên B; quên một thay đổi; đổi sang giá trị khác B; lấy lại giá trị của A ở thuộc tính nhiễu;
  // đổi thừa một thuộc tính không có trong A → B.
  const candidates = [{ ...b }];
  for (const attr of changed) {
    candidates.push({ ...answer, [attr]: c[attr] });
    if (ANALOGY_VALUES[attr].length > 2) candidates.push({ ...answer, [attr]: otherValue(random, attr, b[attr], c[attr]) });
  }
  for (const attr of noise) candidates.push({ ...answer, [attr]: a[attr] });
  for (const attr of kept) candidates.push({ ...answer, [attr]: otherValue(random, attr, answer[attr]) });
  const seen = new Set([cellKey(answer)]);
  const options = [answer];
  for (const candidate of shuffle(random, candidates)) {
    const key = cellKey(candidate);
    if (options.length < 4 && !seen.has(key)) {
      seen.add(key);
      options.push(candidate);
    }
  }
  const order = shuffle(random, options);
  return { problem: { kind: 'analogy', level: hard, a, b, c, options: order }, answer: order.indexOf(answer) };
}

// ---- Khác loại ----
// 5 hình: 4 hình cùng một giá trị ở thuộc tính luật, hình còn lại khác. Thuộc tính khác hoặc cả 5 hình giống nhau,
// hoặc chia 3 – 2 (không giá trị nào chỉ có ở một hình), nên chỉ đúng một hình "lẻ" ở bất kỳ thuộc tính nào. Câu khó:
// luật nằm ở thuộc tính khó thấy (cỡ, kiểu tô, số lượng) trong khi hình / màu thay đổi lung tung.
const ODD_PLANS = {
  1: { rules: ['s', 'c'], noise: ['n', 'z'], count: 2 },
  2: { rules: ['s', 'c', 'n'], noise: ['s', 'c', 'n', 'z'], count: 2 },
  3: { rules: ['s', 'c', 'n', 'z'], noise: ['s', 'c', 'n', 'z'], count: 3 },
  4: { rules: ANALOGY_ATTRS, noise: ANALOGY_ATTRS, count: 3 },
  5: { rules: ['n', 'z', 'f'], noise: ANALOGY_ATTRS, count: 4 },
};

// Các hình "lẻ" được: 4 hình còn lại cùng một giá trị ở một thuộc tính còn hình đó khác.
export function oddCandidates(cells) {
  return cells.map((_, index) => index).filter((index) => ANALOGY_ATTRS.some((attr) => {
    const rest = cells.filter((_, other) => other !== index).map((cell) => cell[attr]);
    return rest.every((value) => value === rest[0]) && cells[index][attr] !== rest[0];
  }));
}

export function oddoneItem(random, level) {
  const hard = clamp(level, 1, 5);
  const plan = ODD_PLANS[hard];
  for (;;) {
    const rule = pick(random, plan.rules);
    const noisy = shuffle(random, plan.noise.filter((attr) => attr !== rule)).slice(0, plan.count);
    const odd = int(random, 0, 4);
    const cells = Array.from({ length: 5 }, () => ({}));
    for (const attr of ANALOGY_ATTRS) {
      let values;
      if (attr === rule) {
        const [common, other] = shuffle(random, ANALOGY_VALUES[attr]);
        values = cells.map((_, index) => (index === odd ? other : common));
      } else if (noisy.includes(attr)) {
        const [x, y] = shuffle(random, ANALOGY_VALUES[attr]);
        values = shuffle(random, [x, x, x, y, y]);
      } else {
        const value = attr === 'z' ? 1 : attr === 'f' ? 0 : pick(random, ANALOGY_VALUES[attr]);
        values = cells.map(() => value);
      }
      cells.forEach((cell, index) => { cell[attr] = values[index]; });
    }
    if (new Set(cells.map(cellKey)).size < cells.length) continue;
    const found = oddCandidates(cells);
    if (found.length !== 1 || found[0] !== odd) continue;
    return { problem: { kind: 'oddone', level: hard, options: cells }, answer: odd };
  }
}

// ---- Cân hình ----
// Các phương trình được tạo thành chuỗi: phương trình đầu xác định hình A, phương trình sau dùng giá trị đã biết để tìm
// B rồi C. Nhờ vậy hệ có đúng một nghiệm nguyên dương; phương án cuối không xuất hiện nguyên xi trong các phương trình.
const repeated = (value, count) => Array.from({ length: count }, () => value);
const iconTotal = (icons, weights) => icons.reduce((sum, icon) => sum + weights[icon], 0);

export function balanceItem(random, level) {
  const hard = clamp(level, 1, 5);
  const count = hard <= 2 ? 2 : 3;
  const weights = shuffle(random, [2, 3, 4, 5, 6, 7, 8, 9]).slice(0, count);
  const symbols = Array.from({ length: count }, (_, index) => ({
    s: (index + int(random, 0, 3)) % 4,
    c: (index * 2 + int(random, 0, 3)) % 4,
    n: 1,
    z: 1,
    f: index === 2 && hard >= 5 ? 1 : 0,
  }));
  // Nếu hai hình ngẫu nhiên vô tình giống nhau thì đổi màu để mỗi ẩn có ký hiệu riêng.
  for (let index = 1; index < symbols.length; index += 1) {
    while (symbols.slice(0, index).some((symbol) => cellKey(symbol) === cellKey(symbols[index]))) symbols[index].c = (symbols[index].c + 1) % 4;
  }
  const firstCount = hard >= 4 ? 3 : 2;
  const equations = [{ icons: repeated(0, firstCount), total: weights[0] * firstCount }];
  if (count >= 2) {
    const bCount = hard >= 2 ? 2 : 1;
    const icons = [0, ...repeated(1, bCount)];
    equations.push({ icons, total: iconTotal(icons, weights) });
  }
  if (count === 3) {
    const cCount = hard >= 4 ? 2 : 1;
    const icons = [1, ...repeated(2, cCount)];
    equations.push({ icons, total: iconTotal(icons, weights) });
  }
  const target = hard === 1 ? [1]
    : hard === 2 ? [1, 1]
      : hard === 3 ? [2]
        : hard === 4 ? [0, 2]
          : [0, 1, 2, 2];
  const answer = iconTotal(target, weights);
  const candidates = shuffle(random, [
    ...weights,
    answer + 1, answer - 1, answer + 2, answer - 2,
    answer + weights[0], answer - weights[0],
  ]);
  const options = [answer];
  for (const value of candidates) if (options.length < 4 && value > 0 && !options.includes(value)) options.push(value);
  const order = shuffle(random, options);
  return { problem: { kind: 'balance', level: hard, symbols, equations, target, options: order }, answer: order.indexOf(answer) };
}

// ---- Dãy hình ----
// Khung 3 × 3: chấm tròn (d) và tam giác (t) đi quanh 8 ô viền (0 là góc trên trái, đi theo chiều kim đồng hồ), mũi tên
// ở ô giữa (r) xoay từng nấc 45° (0 hướng lên, theo chiều kim đồng hồ). Mỗi vật đi đều một bước cố định mỗi khung; cho 4
// khung, chọn khung thứ 5. Vật nào không có trong đề thì null.
const RING = 8;
const FIGSEQ_KEYS = ['d', 't', 'r'];
const FIGSEQ_STEPS = [1, 2, 3, -1, -2, -3];
const FIGSEQ_PLANS = {
  1: { d: [1, 2] },
  2: { d: [1, 2, 3, -1, -2] },
  3: { d: FIGSEQ_STEPS, r: [1, 2, -1, -2] },
  4: { d: FIGSEQ_STEPS, t: FIGSEQ_STEPS },
  5: { d: FIGSEQ_STEPS, t: FIGSEQ_STEPS, r: FIGSEQ_STEPS },
};
const ring = (value) => ((value % RING) + RING) % RING;
const frameKey = (frame) => FIGSEQ_KEYS.map((key) => frame[key] ?? '-').join(',');
const frameClash = (frame) => frame.d !== null && frame.d === frame.t;

export function figseqItem(random, level) {
  const hard = clamp(level, 1, 5);
  const plan = FIGSEQ_PLANS[hard];
  for (;;) {
    const steps = {};
    const starts = {};
    for (const key of FIGSEQ_KEYS) {
      if (!plan[key]) continue;
      steps[key] = pick(random, plan[key]);
      starts[key] = int(random, 0, RING - 1);
    }
    // Chấm và tam giác đi khác nhịp (cùng nhịp thì trông như một vật), không bao giờ chung ô.
    if (steps.t !== undefined && steps.t === steps.d) continue;
    const frameAt = (index) => Object.fromEntries(FIGSEQ_KEYS.map((key) => [key, steps[key] === undefined ? null : ring(starts[key] + steps[key] * index)]));
    const frames = [0, 1, 2, 3, 4].map(frameAt);
    if (frames.some(frameClash)) continue;
    const answer = frames.pop();
    const last = frames.at(-1);
    // Bẫy: một vật lệch một ô / một nấc, một vật đứng yên, một vật đi ngược, đổi chỗ chấm và tam giác, cả khung đứng yên.
    const candidates = [{ ...last }];
    for (const key of FIGSEQ_KEYS) {
      if (answer[key] === null) continue;
      candidates.push(
        { ...answer, [key]: ring(answer[key] + 1) },
        { ...answer, [key]: ring(answer[key] - 1) },
        { ...answer, [key]: last[key] },
        { ...answer, [key]: ring(last[key] - steps[key]) },
      );
    }
    if (answer.t !== null) candidates.push({ ...answer, d: answer.t, t: answer.d });
    const seen = new Set([frameKey(answer)]);
    const options = [answer];
    for (const candidate of shuffle(random, candidates)) {
      const key = frameKey(candidate);
      if (options.length < 4 && !seen.has(key) && !frameClash(candidate)) {
        seen.add(key);
        options.push(candidate);
      }
    }
    if (options.length < 4) continue;
    const order = shuffle(random, options);
    return { problem: { kind: 'figseq', level: hard, frames, options: order }, answer: order.indexOf(answer) };
  }
}

// ---- Số trong hình ----
// Mỗi tam giác có 3 số ở đỉnh (trên a, dưới trái b, dưới phải c) và một số ở giữa = phép(a, b, c). Hai tam giác đầu đủ
// số, tam giác thứ ba thiếu số giữa. Như Bảng số: mọi phép khớp hai tam giác đầu đều phải cho cùng một đáp án.
export const NUMFIG_RULES = Object.freeze({
  sum: (a, b, c) => a + b + c,
  double: (a, b, c) => (a + b + c) * 2,
  bcMinusA: (a, b, c) => b + c - a,
  abPlusC: (a, b, c) => a * b + c,
  abMinusC: (a, b, c) => a * b - c,
  bcPlusA: (a, b, c) => b * c + a,
  sumTimesA: (a, b, c) => (b + c) * a,
  diffTimesA: (a, b, c) => (b - c) * a,
  product: (a, b, c) => a * b * c,
  squarePlus: (a, b, c) => a * a + b * c,
});
const NUMFIG_LEVELS = {
  1: ['sum'],
  2: ['sum', 'bcMinusA'],
  3: ['double', 'abPlusC', 'bcPlusA'],
  4: ['sumTimesA', 'abMinusC', 'diffTimesA'],
  5: ['product', 'squarePlus', 'diffTimesA', 'sumTimesA'],
};

export function numfigItem(random, level) {
  const hard = clamp(level, 1, 5);
  for (;;) {
    const name = pick(random, NUMFIG_LEVELS[hard]);
    const rule = NUMFIG_RULES[name];
    const max = name === 'product' ? 6 : 9;
    const figures = [];
    for (let index = 0; index < 3; index += 1) {
      const a = int(random, 2, max);
      let b = int(random, 2, max);
      let c = int(random, 1, max);
      if (name === 'diffTimesA' && b <= c) [b, c] = [c + 1, b];
      figures.push([a, b, c, rule(a, b, c)]);
    }
    if (figures.some((figure) => figure[3] < 0 || figure[3] > 999)) continue;
    if (new Set(figures.map((figure) => figure.join())).size < 3) continue;
    const [a3, b3, c3, answer] = figures[2];
    const fits = Object.values(NUMFIG_RULES).filter((other) => figures.slice(0, 2).every(([a, b, c, d]) => other(a, b, c) === d));
    if (fits.some((other) => other(a3, b3, c3) !== answer)) continue;
    // Phương án sai: kết quả các phép khác trên tam giác thứ ba (bẫy hay gặp), rồi ±1, ±2, ±a.
    const traps = Object.values(NUMFIG_RULES).map((other) => other(a3, b3, c3));
    const options = [answer];
    for (const value of [...shuffle(random, traps), ...shuffle(random, [answer + 1, answer - 1, answer + 2, answer - 2, answer + a3, answer - a3])]) {
      if (options.length < 4 && value >= 0 && !options.includes(value)) options.push(value);
    }
    if (options.length < 4) continue;
    const order = shuffle(random, options);
    return { problem: { kind: 'numfig', level: hard, figures: [figures[0], figures[1], figures[2].slice(0, 3)], options: order }, answer: order.indexOf(answer) };
  }
}

// ---- Mã chữ ----
// Từ 4 chữ cái (A–Z) mã hóa theo một luật: dời mỗi chữ theo độ dời có quy luật (cùng một bậc, xen kẽ hai bậc, hoặc tăng
// đều theo vị trí), có thể đảo ngược thứ tự trước khi dời. Không dời qua Z hay trước A (không vòng). Đề chọn ví dụ sao
// cho mọi cách hiểu có quy luật (giữ thứ tự / đảo ngược) đều cho cùng một đáp án.
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const CODE_LENGTH = 4;
const letterIndex = (letter) => LETTERS.indexOf(letter);

// Độ dời có quy luật: bằng nhau, xen kẽ hai giá trị, hoặc cấp số cộng.
export function codePattern(offsets) {
  const alternating = offsets.every((value, index) => value === offsets[index % 2]);
  const arithmetic = offsets.every((value, index) => index === 0 || value - offsets[index - 1] === offsets[1] - offsets[0]);
  return alternating || arithmetic;
}

// Các cách hiểu ví dụ from → to: giữ thứ tự hoặc đảo ngược rồi dời theo độ dời có quy luật.
export function codeReadings(from, to) {
  const out = [];
  for (const reverse of [false, true]) {
    const source = reverse ? [...from].reverse() : [...from];
    const offsets = source.map((letter, index) => letterIndex(to[index]) - letterIndex(letter));
    if (codePattern(offsets)) out.push({ reverse, offsets });
  }
  return out;
}

export function codeApply(word, { reverse, offsets }) {
  const source = reverse ? [...word].reverse() : [...word];
  const out = source.map((letter, index) => LETTERS[letterIndex(letter) + offsets[index]]);
  return out.every(Boolean) ? out.join('') : null;
}

function codeRule(random, level) {
  const constant = (value) => Array(CODE_LENGTH).fill(value);
  const alternating = () => {
    const [a, b] = shuffle(random, [-3, -2, -1, 1, 2, 3]);
    return Array.from({ length: CODE_LENGTH }, (_, index) => (index % 2 ? b : a));
  };
  const arithmetic = () => {
    const start = int(random, -2, 2);
    const step = pick(random, [1, 2, -1]);
    return Array.from({ length: CODE_LENGTH }, (_, index) => start + step * index);
  };
  if (level <= 1) return { reverse: false, offsets: constant(pick(random, [1, 2])) };
  if (level === 2) return { reverse: false, offsets: constant(pick(random, [1, 2, 3, -1, -2])) };
  if (level === 3) return random() < 0.5 ? { reverse: true, offsets: constant(pick(random, [0, 1, -1])) } : { reverse: false, offsets: alternating() };
  if (level === 4) return { reverse: random() < 0.5, offsets: random() < 0.5 ? alternating() : arithmetic() };
  return { reverse: true, offsets: random() < 0.5 ? alternating() : arithmetic() };
}

export function codeItem(random, level) {
  const hard = clamp(level, 1, 5);
  const word = () => shuffle(random, [...LETTERS]).slice(0, CODE_LENGTH).join('');
  for (;;) {
    const rule = codeRule(random, hard);
    if (rule.offsets.every((value) => value === 0) && !rule.reverse) continue;
    const from = word();
    const target = word();
    const coded = codeApply(from, rule);
    const answer = codeApply(target, rule);
    if (!coded || !answer || coded === from || answer === target) continue;
    // Mọi cách hiểu có quy luật của ví dụ phải cho cùng đáp án.
    const readings = codeReadings(from, coded);
    if (!readings.length || readings.some((reading) => codeApply(target, reading) !== answer)) continue;
    // Bẫy: quên / thừa bước đảo ngược, dời thêm hoặc bớt một bậc, dời ngược chiều, lệch một chữ ở cuối.
    const tweak = (offsets) => codeApply(target, { reverse: rule.reverse, offsets });
    const candidates = [
      codeApply(target, { ...rule, reverse: !rule.reverse }),
      tweak(rule.offsets.map((value) => value + 1)),
      tweak(rule.offsets.map((value) => value - 1)),
      tweak(rule.offsets.map((value) => -value)),
      tweak(rule.offsets.map((value, index) => (index === CODE_LENGTH - 1 ? value + 1 : value))),
      tweak(rule.offsets.map((value, index) => (index === 0 ? value - 1 : value))),
    ];
    const options = [answer];
    for (const value of shuffle(random, candidates)) if (options.length < 4 && value && !options.includes(value)) options.push(value);
    if (options.length < 4) continue;
    const order = shuffle(random, options);
    return { problem: { kind: 'code', level: hard, word: from, coded, target, options: order }, answer: order.indexOf(answer) };
  }
}

// ---- Tính nhẩm ----
// Câu dễ: cộng / trừ / nhân bảng cửu chương. Câu khó: hai bước (nhân chia trước cộng trừ, có ngoặc), bình phương,
// phần trăm, nhân số hai chữ số với một chữ số, chia ra kết quả hai chữ số, trừ có nhớ.
const isHard = (index) => index % 5 !== 0;
function mathItem(random, index) {
  let text;
  let answer;
  const traps = [];
  if (!isHard(index)) {
    const op = pick(random, ['+', '−', '×']);
    const a = int(random, op === '×' ? 2 : 6, op === '×' ? 9 : 40);
    const b = int(random, 2, op === '−' ? a - 1 : op === '×' ? 9 : 30);
    answer = op === '+' ? a + b : op === '−' ? a - b : a * b;
    text = `${a} ${op} ${b}`;
  } else {
    const kind = pick(random, ['mulAdd', 'addMul', 'paren', 'square', 'percent', 'bigMul', 'bigDiv', 'borrow', 'mulSub']);
    if (kind === 'mulAdd') {
      const [a, b, c] = [int(random, 3, 12), int(random, 3, 9), int(random, 5, 40)];
      answer = a * b + c;
      text = `${a} × ${b} + ${c}`;
      traps.push(a * (b + c));
    } else if (kind === 'addMul') {
      // Bẫy thứ tự phép tính: a + b × c.
      const [a, b, c] = [int(random, 5, 30), int(random, 3, 9), int(random, 3, 9)];
      answer = a + b * c;
      text = `${a} + ${b} × ${c}`;
      traps.push((a + b) * c);
    } else if (kind === 'paren') {
      const [a, b, c] = [int(random, 3, 15), int(random, 3, 15), int(random, 3, 8)];
      answer = (a + b) * c;
      text = `(${a} + ${b}) × ${c}`;
      traps.push(a + b * c);
    } else if (kind === 'square') {
      const n = int(random, 11, 25);
      answer = n * n;
      text = `${n}²`;
      traps.push(n * 2, (n - 1) * (n + 1));
    } else if (kind === 'percent') {
      // Cơ số là bội của 20 nên mọi mức phần trăm đều ra số nguyên.
      const percent = pick(random, [5, 10, 15, 20, 25, 30, 40, 50, 75]);
      const base = int(random, 2, 24) * 20;
      answer = (percent * base) / 100;
      text = `${percent}% × ${base}`;
      traps.push(answer * 10, answer + percent);
    } else if (kind === 'bigMul') {
      const [a, b] = [int(random, 13, 89), int(random, 3, 9)];
      answer = a * b;
      text = `${a} × ${b}`;
      traps.push(answer + 10, answer - 10);
    } else if (kind === 'bigDiv') {
      const [b, quotient] = [int(random, 3, 12), int(random, 12, 30)];
      answer = quotient;
      text = `${b * quotient} ÷ ${b}`;
      traps.push(quotient + 2, quotient - 2);
    } else if (kind === 'borrow') {
      const a = int(random, 101, 199);
      const b = int(random, 23, 89);
      answer = a - b;
      text = `${a} − ${b}`;
      traps.push(answer + 10, answer - 10);
    } else {
      const [a, b, c] = [int(random, 6, 15), int(random, 4, 9), int(random, 5, 30)];
      answer = a * b - c;
      text = `${a} × ${b} − ${c}`;
      traps.push(a * (b - c));
    }
  }
  const options = [answer];
  for (const value of [...shuffle(random, traps), ...shuffle(random, [answer + 1, answer - 1, answer + 2, answer - 2, answer + 10, answer - 10])]) {
    if (options.length < 4 && value >= 0 && Number.isInteger(value) && !options.includes(value)) options.push(value);
  }
  const order = shuffle(random, options);
  return { problem: { text, level: isHard(index) ? 4 : 1, options: order }, answer: order.indexOf(answer) };
}

// Tính giá trị biểu thức Tính nhẩm (số nguyên, + − × ÷, ngoặc, ², %): trang dùng để báo đúng / sai ngay, test dùng để
// kiểm tra đáp án. Đệ quy theo thứ tự phép tính thông thường.
export function evaluateMath(text) {
  const tokens = text.replace(/\s+/g, '').match(/\d+|[+−×÷()²%]/g) || [];
  let position = 0;
  const peek = () => tokens[position];
  const take = () => tokens[position++];
  function factor() {
    let value;
    if (peek() === '(') {
      take();
      value = sum();
      take();
    } else value = Number(take());
    while (peek() === '²' || peek() === '%') value = take() === '²' ? value * value : value / 100;
    return value;
  }
  function product() {
    let value = factor();
    while (peek() === '×' || peek() === '÷') value = take() === '×' ? value * factor() : value / factor();
    return value;
  }
  function sum() {
    let value = product();
    while (peek() === '+' || peek() === '−') value = take() === '+' ? value + product() : value - product();
    return value;
  }
  return sum();
}

// ---- Màu mực ----
// Câu dễ: chọn màu mực. Câu khó: một nửa đổi luật thành "chọn theo chữ" (mode word), chữ luôn khác màu mực.
export const STROOP_COLORS = Object.freeze(['red', 'blue', 'green', 'yellow']);
function stroopItem(random, index) {
  const hard = isHard(index);
  const ink = int(random, 0, 3);
  const word = !hard && random() < 0.3 ? ink : pick(random, [0, 1, 2, 3].filter((value) => value !== ink));
  const mode = hard && random() < 0.5 ? 'word' : 'ink';
  return { problem: { word, ink, mode, level: hard ? 4 : 1 }, answer: mode === 'word' ? word : ink };
}

// ---- Nhớ ô sáng ----
// GRID_ROUNDS lượt [cạnh bảng, số ô sáng]: các ô sáng hiện chừng 1,5–3 giây rồi tắt, chạm lại đúng các ô đó (thứ tự tùy
// ý). Chạm sai một ô là hỏng lượt đó (mất một mạng) rồi sang lượt kế; hết GRID_LIVES mạng thì dừng. Điểm = tổng số ô
// của các lượt làm đúng (3 + 4 + … + 14 = 102, kẹp 100).
export const GRID_ROUNDS = Object.freeze([[3, 3], [3, 4], [4, 5], [4, 6], [4, 7], [5, 8], [5, 9], [5, 10], [6, 11], [6, 12], [6, 13], [6, 14]]
  .map((round) => Object.freeze(round)));
export const GRID_LIVES = 3;
const range = (count) => Array.from({ length: count }, (_, index) => index);
function gridRounds(random) {
  return GRID_ROUNDS.map(([size, count]) => ({ size, cells: shuffle(random, range(size * size)).slice(0, count).sort((a, b) => a - b) }));
}

// ---- Gấp giấy đục lỗ ----
// Tờ giấy PAPER × PAPER ô gấp đôi 1–3 lần theo đường giữa phần còn lại (axis v: nửa trái — from 'a' — hoặc nửa phải —
// 'b' — lật sang nửa kia; h: nửa trên / nửa dưới), đục lỗ ở vài ô của phần đã gấp; mở ra thì lỗ đối xứng qua từng nếp
// gấp (mọi lớp giấy đều thủng). Ô đánh số y × PAPER + x. Phương án sai: quên mở một nếp, chép sang nửa kia mà không lật,
// lật nhầm chiều, một lỗ lệch một ô.
export const PAPER = 4;
// Độ khó: [số lần gấp, số lỗ, hai lần gấp liền nhau phải khác chiều].
const FOLD_PLANS = { 1: [1, 1], 2: [1, 2], 3: [2, 1, true], 4: [2, 2], 5: [3, 1] };
// Phần giấy còn lại: regions[i] là phần trước lần gấp thứ i, phần tử cuối là phần sau lần gấp cuối.
export function foldRegions(folds) {
  const regions = [{ x0: 0, y0: 0, x1: PAPER, y1: PAPER }];
  for (const { axis, from } of folds) {
    const r = regions.at(-1);
    if (axis === 'v') {
      const middle = (r.x0 + r.x1) / 2;
      regions.push(from === 'a' ? { ...r, x0: middle } : { ...r, x1: middle });
    } else {
      const middle = (r.y0 + r.y1) / 2;
      regions.push(from === 'a' ? { ...r, y0: middle } : { ...r, y1: middle });
    }
  }
  return regions;
}
// Mở giấy: đi ngược các nếp gấp, mỗi nếp thêm bản đối xứng của các lỗ. modes[i]: 'reflect' (đúng), 'skip' (quên mở),
// 'shift' (chép sang nửa kia mà không lật), 'swap' (lật theo chiều kia).
function unfold(folds, holes, modes = []) {
  const regions = foldRegions(folds);
  let cells = new Set(holes);
  for (let index = folds.length - 1; index >= 0; index -= 1) {
    const mode = modes[index] || 'reflect';
    if (mode === 'skip') continue;
    const r = regions[index];
    const axis = mode === 'swap' ? (folds[index].axis === 'v' ? 'h' : 'v') : folds[index].axis;
    const next = new Set(cells);
    for (const cell of cells) {
      const x = cell % PAPER;
      const y = Math.floor(cell / PAPER);
      let [nx, ny] = [x, y];
      if (axis === 'v') {
        const half = (r.x1 - r.x0) / 2;
        nx = mode === 'shift' ? (x < r.x0 + half ? x + half : x - half) : r.x0 + r.x1 - 1 - x;
      } else {
        const half = (r.y1 - r.y0) / 2;
        ny = mode === 'shift' ? (y < r.y0 + half ? y + half : y - half) : r.y0 + r.y1 - 1 - y;
      }
      next.add(ny * PAPER + nx);
    }
    cells = next;
  }
  return [...cells].sort((a, b) => a - b);
}
const sameList = (a, b) => a.length === b.length && a.every((value, index) => value === b[index]);
export function foldItem(random, level) {
  const [count, holeCount, crossed] = FOLD_PLANS[level];
  for (;;) {
    const folds = [];
    let region = foldRegions([])[0];
    for (let index = 0; index < count; index += 1) {
      const axes = ['v', 'h'].filter((axis) => (axis === 'v' ? region.x1 - region.x0 : region.y1 - region.y0) >= 2
        && !(crossed && folds.length && folds.at(-1).axis === axis));
      folds.push({ axis: pick(random, axes), from: pick(random, ['a', 'b']) });
      region = foldRegions(folds).at(-1);
    }
    const inside = [];
    for (let y = region.y0; y < region.y1; y += 1) for (let x = region.x0; x < region.x1; x += 1) inside.push(y * PAPER + x);
    const holes = shuffle(random, inside).slice(0, holeCount).sort((a, b) => a - b);
    const answer = unfold(folds, holes);
    const variant = (index, mode) => unfold(folds, holes, folds.map((_, other) => (other === index ? mode : 'reflect')));
    // Phương án cùng số lỗ (chép không lật, lật nhầm chiều, một lỗ lệch) khó loại hơn phương án quên mở một nếp.
    const same = range(count).flatMap((index) => [variant(index, 'shift'), variant(index, 'swap')]);
    const moved = pick(random, answer);
    const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [(moved % PAPER) + dx, Math.floor(moved / PAPER) + dy])
      .filter(([x, y]) => x >= 0 && y >= 0 && x < PAPER && y < PAPER && !answer.includes(y * PAPER + x));
    if (spots.length) {
      const [x, y] = pick(random, spots);
      same.push([...answer.filter((cell) => cell !== moved), y * PAPER + x].sort((a, b) => a - b));
    }
    const fewer = range(count).map((index) => variant(index, 'skip'));
    const pool = level === 1 ? shuffle(random, [...same, ...fewer]) : [...shuffle(random, same), ...shuffle(random, fewer)];
    const wrong = [];
    for (const option of pool) {
      if (wrong.length < 3 && !sameList(option, answer) && !wrong.some((other) => sameList(other, option))) wrong.push(option);
    }
    if (wrong.length < 3) continue;
    const order = shuffle(random, [answer, ...wrong]);
    return { problem: { kind: 'fold', level, folds, holes, options: order }, answer: order.indexOf(answer) };
  }
}

// ---- Gấp hình hộp ----
// Lưới 6 ô vuông: gấp theo các cạnh chung có thành hình lập phương không. Dò bằng cách lăn khối lập phương qua từng ô:
// ô nào cũng chạm đất bằng một mặt khác nhau thì gấp được. Trong 35 hình 6 ô có đúng 11 lưới gấp được; hình sai "dễ" có
// khối 2 × 2 (không bao giờ gấp được), hình sai "khó" trông giống lưới thật. Câu khó nhất có khi hỏi ngược: hình nào
// KHÔNG gấp được (not).
const canonicalShape = (shape) => [0, 1, 2, 3].flatMap((turns) => [shapeKey(rotate(shape, turns)), shapeKey(rotate(mirror(shape), turns))]).sort()[0];
// Lăn khối theo hướng [dx, dy]: mặt nào xuống dưới / lên trên… (d dưới, u trên, n bắc, s nam, e đông, w tây).
const ROLL = {
  '1,0': (f) => ({ ...f, d: f.e, e: f.u, u: f.w, w: f.d }),
  '-1,0': (f) => ({ ...f, d: f.w, w: f.u, u: f.e, e: f.d }),
  '0,1': (f) => ({ ...f, d: f.s, s: f.u, u: f.n, n: f.d }),
  '0,-1': (f) => ({ ...f, d: f.n, n: f.u, u: f.s, s: f.d }),
};
export function foldsToCube(shape) {
  const key = (x, y) => `${x},${y}`;
  const cells = new Set(shape.map(([x, y]) => key(x, y)));
  const seen = new Map([[key(...shape[0]), { d: 0, u: 1, n: 2, s: 3, e: 4, w: 5 }]]);
  const stack = [shape[0]];
  while (stack.length) {
    const [x, y] = stack.pop();
    const faces = seen.get(key(x, y));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = key(x + dx, y + dy);
      if (!cells.has(next) || seen.has(next)) continue;
      seen.set(next, ROLL[`${dx},${dy}`](faces));
      stack.push([x + dx, y + dy]);
    }
  }
  return seen.size === 6 && new Set([...seen.values()].map((faces) => faces.d)).size === 6;
}
// Mọi hình liền khối `size` ô, không kể xoay / lật.
function freePolyominoes(size) {
  let shapes = new Map([['0,0', [[0, 0]]]]);
  for (let count = 2; count <= size; count += 1) {
    const next = new Map();
    for (const shape of shapes.values()) {
      for (const [x, y] of shape) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (shape.some(([cx, cy]) => cx === x + dx && cy === y + dy)) continue;
          const grown = normalize([...shape, [x + dx, y + dy]]);
          const key = canonicalShape(grown);
          if (!next.has(key)) next.set(key, grown);
        }
      }
    }
    shapes = next;
  }
  return [...shapes.values()];
}
const hasSquare = (shape) => shape.some(([x, y]) => [[1, 0], [0, 1], [1, 1]].every(([dx, dy]) => shape.some(([cx, cy]) => cx === x + dx && cy === y + dy)));
export const HEXOMINOES = Object.freeze(freePolyominoes(6));
export const CUBE_NETS = Object.freeze(HEXOMINOES.filter(foldsToCube));
const NOT_NETS_EASY = HEXOMINOES.filter((shape) => !foldsToCube(shape) && hasSquare(shape));
const NOT_NETS_HARD = HEXOMINOES.filter((shape) => !foldsToCube(shape) && !hasSquare(shape));
// Số phương án sai "dễ" (có khối 2 × 2) theo độ khó; còn lại là hình sai trông giống lưới thật.
const NET_EASY = { 1: 3, 2: 2, 3: 1, 4: 0, 5: 0 };
export function netItem(random, level) {
  const not = level >= 5 && random() < 0.5;
  const answer = not ? pick(random, NOT_NETS_HARD) : pick(random, CUBE_NETS);
  const wrong = not ? shuffle(random, CUBE_NETS).slice(0, 3)
    : [...shuffle(random, NOT_NETS_EASY).slice(0, NET_EASY[level]), ...shuffle(random, NOT_NETS_HARD).slice(0, 3 - NET_EASY[level])];
  const order = shuffle(random, [answer, ...wrong]);
  // Mỗi phương án xoay / lật ngẫu nhiên (lật không đổi chuyện gấp được hay không).
  const options = order.map((shape) => rotate(random() < 0.5 ? mirror(shape) : shape, int(random, 0, 3)));
  return { problem: { kind: 'net', level, not, options }, answer: order.indexOf(answer) };
}

// ---- Ảnh trong gương ----
// Hình trên lưới N × N (ô tô 1–2 màu; 0 trống), gương đặt bên phải (side 'right': lật trái ↔ phải) hoặc bên dưới
// ('bottom': lật trên ↔ dưới). Phương án sai: lật theo chiều kia, xoay nửa vòng, giữ nguyên hình (câu dễ) hoặc ảnh đúng
// nhưng một ô dời sang ô kề (câu khó). Hình gần đối xứng làm hai phương án trùng nhau thì sinh lại.
const MIRROR_PLANS = { 1: [3, 3, 1], 2: [4, 5, 1], 3: [4, 6, 2], 4: [5, 8, 2], 5: [5, 10, 2] };
// axis 'x': lật trái ↔ phải; 'y': lật trên ↔ dưới.
export function mirrorCells(cells, size, axis) {
  return cells.map((_, index) => {
    const x = index % size;
    const y = Math.floor(index / size);
    return axis === 'x' ? cells[y * size + (size - 1 - x)] : cells[(size - 1 - y) * size + x];
  });
}
export function mirrorItem(random, level) {
  const [size, count, colors] = MIRROR_PLANS[level];
  for (;;) {
    const cells = Array(size * size).fill(0);
    for (const index of shuffle(random, range(size * size)).slice(0, count)) cells[index] = int(random, 1, colors);
    if (colors === 2 && !(cells.includes(1) && cells.includes(2))) continue;
    const side = pick(random, ['right', 'bottom']);
    const axis = side === 'right' ? 'x' : 'y';
    const answer = mirrorCells(cells, size, axis);
    const other = mirrorCells(cells, size, axis === 'x' ? 'y' : 'x');
    const half = mirrorCells(answer, size, axis === 'x' ? 'y' : 'x');
    let last = cells;
    if (level >= 3) {
      const filled = answer.flatMap((value, index) => (value ? [index] : []));
      const from = pick(random, filled);
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [(from % size) + dx, Math.floor(from / size) + dy])
        .filter(([x, y]) => x >= 0 && y >= 0 && x < size && y < size && !answer[y * size + x]);
      if (!near.length) continue;
      const [x, y] = pick(random, near);
      last = [...answer];
      last[y * size + x] = last[from];
      last[from] = 0;
    }
    const options = [answer, other, half, last];
    if (new Set(options.map((option) => option.join(''))).size < 4) continue;
    const order = shuffle(random, options);
    return { problem: { kind: 'mirror', level, size, side, cells, options: order }, answer: order.indexOf(answer) };
  }
}

// ---- Sudoku ----
// Ba bàn: 4 × 4 (ô 2 × 2) rồi hai bàn 6 × 6 (ô 2 hàng × 3 cột); mỗi hàng, cột, ô đủ các số 1…N. Lưới đáp án dựng từ một
// lưới gốc hợp lệ rồi xáo hàng trong dải, thứ tự dải, cột trong chồng, thứ tự chồng và đổi số; bỏ dần từng ô (thứ tự
// ngẫu nhiên) miễn bài vẫn chỉ có đúng một lời giải. Điểm mỗi bàn = trọng số × (ô đúng − ô sai) / số ô trống, không âm.
export const SUDOKU_PLAN = Object.freeze([
  Object.freeze({ size: 4, rows: 2, cols: 2, blanks: 10, weight: 20 }),
  Object.freeze({ size: 6, rows: 2, cols: 3, blanks: 16, weight: 35 }),
  Object.freeze({ size: 6, rows: 2, cols: 3, blanks: 21, weight: 45 }),
]);
// Số lời giải của bài (0 = ô trống), dừng khi đủ `limit`.
export function sudokuSolutions(cells, { size, rows, cols }, limit = 2) {
  const grid = [...cells];
  let count = 0;
  const allowed = (index, value) => {
    const row = Math.floor(index / size);
    const col = index % size;
    const top = row - (row % rows);
    const left = col - (col % cols);
    for (let k = 0; k < size; k += 1) {
      if (grid[row * size + k] === value || grid[k * size + col] === value) return false;
      if (grid[(top + Math.floor(k / cols)) * size + left + (k % cols)] === value) return false;
    }
    return true;
  };
  const solve = () => {
    // Điền ô ít lựa chọn nhất trước.
    let best = -1;
    let choices = null;
    for (let index = 0; index < grid.length; index += 1) {
      if (grid[index]) continue;
      const options = [];
      for (let value = 1; value <= size; value += 1) if (allowed(index, value)) options.push(value);
      if (!options.length) return;
      if (!choices || options.length < choices.length) {
        best = index;
        choices = options;
        if (options.length === 1) break;
      }
    }
    if (best < 0) {
      count += 1;
      return;
    }
    for (const value of choices) {
      grid[best] = value;
      solve();
      grid[best] = 0;
      if (count >= limit) return;
    }
  };
  solve();
  return count;
}
function sudokuPuzzle(random, spec) {
  const { size, rows, cols, blanks } = spec;
  for (;;) {
    const rowOrder = shuffle(random, range(size / rows)).flatMap((band) => shuffle(random, range(rows)).map((index) => band * rows + index));
    const colOrder = shuffle(random, range(size / cols)).flatMap((stack) => shuffle(random, range(cols)).map((index) => stack * cols + index));
    const digits = shuffle(random, range(size)).map((value) => value + 1);
    const base = (r, c) => (cols * (r % rows) + Math.floor(r / rows) + c) % size;
    const solution = range(size * size).map((index) => digits[base(rowOrder[Math.floor(index / size)], colOrder[index % size])]);
    const cells = [...solution];
    let removed = 0;
    for (const index of shuffle(random, range(size * size))) {
      if (removed >= blanks) break;
      const value = cells[index];
      cells[index] = 0;
      if (sudokuSolutions(cells, spec) === 1) removed += 1;
      else cells[index] = value;
    }
    if (removed === blanks) return { problem: { size, rows, cols, cells }, solution };
  }
}

// ---- So nhanh ----
// Hai biểu thức (hoặc số) trái / phải: chọn bên lớn hơn hoặc "bằng nhau" (khoảng 1/5 số câu). Câu dễ: số và cộng trừ nhỏ;
// câu khó: nhân, chia, bình phương, phần trăm, ngoặc, cộng ba số… hai bên chênh nhau rất ít (≤ 6 %) nên phải tính, ước
// lượng dễ nhầm. Đáp án: 0 bên trái lớn hơn, 1 bằng nhau, 2 bên phải lớn hơn.
const COMPARE_HARD = ['mul', 'mulAdd', 'mulSub', 'square', 'div', 'percent', 'paren', 'add3'];
// Viết `value` thành biểu thức dạng `form` (null: dạng đó không viết được số này). Phần trăm chỉ dùng 25 / 50 / 75 % để
// tính ra số chính xác.
function compareExpr(random, value, form) {
  if (form === 'num') return String(value);
  if (form === 'add') {
    if (value < 4) return null;
    const a = int(random, 1, value - 1);
    return `${a} + ${value - a}`;
  }
  if (form === 'sub') {
    const b = int(random, 2, 30);
    return `${value + b} − ${b}`;
  }
  if (form === 'add3') {
    if (value < 9) return null;
    const a = int(random, 2, Math.floor(value / 2));
    const b = int(random, 1, value - a - 1);
    return `${a} + ${b} + ${value - a - b}`;
  }
  if (form === 'mul') {
    const factors = range(18).map((index) => index + 2).filter((a) => value % a === 0 && value / a >= a && value / a <= 19);
    if (!factors.length) return null;
    const a = pick(random, factors);
    return random() < 0.5 ? `${a} × ${value / a}` : `${value / a} × ${a}`;
  }
  if (form === 'mulAdd' || form === 'mulSub') {
    const [a, b] = [int(random, 3, 12), int(random, 3, 9)];
    const c = form === 'mulAdd' ? value - a * b : a * b - value;
    if (c < 2 || c > 40) return null;
    return `${a} × ${b} ${form === 'mulAdd' ? '+' : '−'} ${c}`;
  }
  if (form === 'square') {
    const n = Math.floor(Math.sqrt(value));
    const c = value - n * n;
    if (n < 4 || n > 20 || c > 25) return null;
    return c ? `${n}² + ${c}` : `${n}²`;
  }
  if (form === 'div') {
    if (value > 40) return null;
    const b = int(random, 3, 9);
    return `${value * b} ÷ ${b}`;
  }
  if (form === 'percent') {
    const percent = pick(random, [25, 50, 75]);
    const base = (value * 100) / percent;
    return Number.isInteger(base) && base <= 400 ? `${percent}% × ${base}` : null;
  }
  const factors = range(8).map((index) => index + 2).filter((c) => value % c === 0 && value / c >= 5);
  if (!factors.length) return null;
  const c = pick(random, factors);
  const a = int(random, 2, value / c - 2);
  return `(${a} + ${value / c - a}) × ${c}`;
}
const compareIn = (random, value, forms) => {
  for (const form of shuffle(random, forms)) {
    const text = compareExpr(random, value, form);
    if (text) return text;
  }
  return null;
};
// Giá trị một vế (làm tròn để phép phần trăm không lệch vì số thực).
export const compareValue = (text) => Math.round(evaluateMath(text) * 1000) / 1000;
function compareItem(random, index) {
  const hard = isHard(index);
  for (;;) {
    const value = hard ? int(random, 24, 160) : int(random, 10, 60);
    const left = compareIn(random, value, hard ? COMPARE_HARD : ['num', 'add', 'sub']);
    let target = value;
    if (random() >= 0.2) {
      const gap = int(random, 1, Math.max(hard ? 1 : 2, Math.round(value * (hard ? 0.06 : 0.12))));
      target = value + (random() < 0.5 ? gap : -gap);
    }
    const right = target >= 1 ? compareIn(random, target, hard ? [...COMPARE_HARD, 'num'] : ['num', 'add']) : null;
    if (!left || !right || left === right) continue;
    const [a, b] = random() < 0.5 ? [left, right] : [right, left];
    const [va, vb] = [compareValue(a), compareValue(b)];
    return { problem: { left: a, right: b, level: hard ? 4 : 1 }, answer: va > vb ? 0 : va === vb ? 1 : 2 };
  }
}

// ---- Tìm hình lạ ----
// Bảng N × N hình giống nhau, đúng một hình khác một chút: xoay lệch (diff rotate, value độ), lật gương (mirror), đậm /
// nhạt hơn (shade, value % độ sáng), to / nhỏ hơn (size, value lần). Bảng lớn dần theo câu (3 × 3 → 6 × 6); câu khó khác
// biệt nhỏ hơn. Trang phải vẽ được hình lạ nên đáp án (odd) nằm trong đề, như màu mực.
const SEARCH_GLYPHS = { rotate: ['arrow', 'petal', 'flag', 'key'], mirror: ['flag', 'key'], shade: ['dot', 'petal'], size: ['dot', 'petal', 'arrow'] };
const searchSize = (index) => (index < 2 ? 3 : index < 6 ? 4 : index < 12 ? 5 : 6);
function searchItem(random, index) {
  const hard = isHard(index);
  const size = searchSize(index);
  const diff = pick(random, hard ? ['rotate', 'mirror', 'shade', 'size'] : ['rotate', 'shade', 'size']);
  const glyph = pick(random, SEARCH_GLYPHS[diff]);
  const value = diff === 'rotate' ? pick(random, hard ? [30, 45, -30, -45] : [90, 180, -90])
    : diff === 'shade' ? (hard ? 12 : 26) * (random() < 0.5 ? 1 : -1)
      : diff === 'size' ? pick(random, hard ? [1.18, 0.84] : [1.4, 0.7])
        : 0;
  const odd = int(random, 0, size * size - 1);
  return { problem: { size, glyph, color: int(random, 0, 3), rot: int(random, 0, 7) * 45, diff, value, odd, level: hard ? 4 : 1 }, answer: odd };
}


// ---- Thứ tự câu: 80 % câu khó ----
// Đố hình / Đố số 10 câu: 2 câu dễ mở đầu rồi 8 câu khó tăng dần.
const QUIZ_LEVELS = [1, 2, 3, 3, 4, 4, 4, 5, 5, 5];
// Đề hôm nay, trò nhiều câu: Đố hình / Đố số 5 loại câu × 2 câu; Không gian 3 loại (gấp giấy 4 câu, gấp hình hộp và
// gương 3 câu). Thứ tự đổi theo ngày; 2 câu dễ mở đầu lấy từ hai loại có mức dễ (xoay hình không có câu dễ thật sự).
export const DAILY_KINDS = Object.freeze({
  matrix: Object.freeze(['matrix', 'rotation', 'oddone', 'figseq', 'analogy']),
  series: Object.freeze(['series', 'numgrid', 'numfig', 'code', 'balance']),
  space: Object.freeze(['fold', 'net', 'mirror']),
});
// Số câu mỗi loại (mặc định 2).
export const DAILY_COUNTS = Object.freeze({ space: Object.freeze({ fold: 4, net: 3, mirror: 3 }) });
const DAILY_EASY = { matrix: ['matrix', 'oddone', 'figseq', 'analogy'], series: ['series', 'numgrid', 'numfig', 'code', 'balance'], space: ['fold', 'net', 'mirror'] };
const dailyList = (game) => DAILY_KINDS[game].flatMap((kind) => Array(DAILY_COUNTS[game]?.[kind] ?? 2).fill(kind));
const SPEED_MAKERS = { math: mathItem, stroop: stroopItem, compare: compareItem, search: searchItem };
// Test IQ 30 câu: 10 loại × 3 câu; 6 câu dễ mở đầu rồi 24 câu khó, khó dần, các loại xen nhau.
const IQ_PLAN = [
  ['matrix', 1], ['oddone', 1], ['series', 1], ['figseq', 2], ['analogy', 2], ['code', 2],
  ['rotation', 3], ['numgrid', 3], ['balance', 3], ['numfig', 3], ['matrix', 3], ['oddone', 3],
  ['series', 4], ['figseq', 4], ['analogy', 4], ['code', 4], ['rotation', 4], ['numgrid', 4],
  ['balance', 4], ['numfig', 4], ['matrix', 5], ['oddone', 5], ['series', 5], ['figseq', 5],
  ['analogy', 5], ['code', 5], ['rotation', 5], ['numgrid', 5], ['balance', 5], ['numfig', 5],
];
const MAKERS = {
  matrix: matrixItem, rotation: rotationItem, series: seriesItem, numgrid: numgridItem, analogy: analogyItem, balance: balanceItem,
  oddone: oddoneItem, figseq: figseqItem, numfig: numfigItem, code: codeItem, fold: foldItem, net: netItem, mirror: mirrorItem,
};
// Đấu trí / Đố vui dùng cả 10 loại để người chơi gặp nhiều kiểu suy luận hơn.
const QUIZ_ROOM_PLAN = [
  ['matrix', 1], ['oddone', 2], ['series', 3], ['figseq', 3], ['analogy', 3], ['numfig', 3],
  ['code', 4], ['balance', 4], ['rotation', 4], ['numgrid', 4], ['matrix', 5], ['oddone', 5],
];
const DUEL_PLAN = [
  ['oddone', 2], ['series', 2], ['matrix', 3], ['figseq', 3], ['analogy', 3],
  ['numfig', 3], ['code', 4], ['balance', 4], ['rotation', 5], ['numgrid', 5],
];

// ---- Dựng đề theo seed ----
// game: một trong BRAIN_GAMES, 'iq' hoặc 'duel'. Trả { problem (gửi trình duyệt), answers (giữ ở server) }.
export function buildPuzzle(game, seed) {
  const random = rng(seed);
  if (game === 'bells') {
    const sequence = [];
    while (sequence.length < BELL_SEQUENCE) {
      const value = int(random, 0, 3);
      // Không quá hai tiếng giống nhau liền nhau.
      if (sequence.length >= 2 && sequence.at(-1) === value && sequence.at(-2) === value) continue;
      sequence.push(value);
    }
    const reverse = Array.from({ length: BELL_SEQUENCE + 1 }, (_, length) => length).filter(bellReverse);
    return { problem: { game, sequence, start: BELL_START, reverse }, answers: sequence };
  }
  if (game === 'grid') {
    const rounds = gridRounds(random);
    return { problem: { game, rounds, lives: GRID_LIVES }, answers: rounds.map((round) => round.cells) };
  }
  if (game === 'sudoku') {
    const puzzles = SUDOKU_PLAN.map((spec) => sudokuPuzzle(random, spec));
    return { problem: { game, puzzles: puzzles.map((puzzle) => puzzle.problem) }, answers: puzzles.map((puzzle) => puzzle.solution) };
  }
  if (DAILY_KINDS[game]) {
    // 2 câu dễ đầu từ hai loại có mức dễ, 8 câu khó là phần còn lại xáo theo ngày.
    const easy = shuffle(random, DAILY_EASY[game]).slice(0, 2);
    const rest = dailyList(game);
    for (const kind of easy) rest.splice(rest.indexOf(kind), 1);
    const plan = [...easy, ...shuffle(random, rest)];
    const items = QUIZ_LEVELS.map((level, index) => MAKERS[plan[index]](random, level));
    return { problem: { game, items: items.map((item) => item.problem) }, answers: items.map((item) => item.answer) };
  }
  if (SPEED_MAKERS[game]) {
    const items = Array.from({ length: SPEED_ITEMS }, (_, index) => SPEED_MAKERS[game](random, index));
    return { problem: { game, items: items.map((item) => item.problem), ...(game === 'stroop' ? { colors: STROOP_COLORS } : {}) }, answers: items.map((item) => item.answer) };
  }
  if (game === 'iq' || game === 'duel') {
    const items = (game === 'iq' ? IQ_PLAN : DUEL_PLAN).map(([kind, level]) => MAKERS[kind](random, level));
    return { problem: { game, items: items.map((item) => item.problem) }, answers: items.map((item) => item.answer) };
  }
  throw new Error(`unknown brain game ${game}`);
}

// Bộ đề Đố vui (gửi máy realtime qua API nội bộ, kèm đáp án): [{ problem, answer }] theo QUIZ_ROOM_PLAN.
export function buildQuizRoom(seed) {
  const random = rng(seed);
  return QUIZ_ROOM_PLAN.map(([kind, level]) => MAKERS[kind](random, level));
}

// Thời gian tối thiểu hợp lý (ms) để làm được ngần ấy câu: nhanh hơn thì coi là máy tự làm.
function minimumMs(game, count) {
  if (game === 'bells') {
    let total = 0;
    for (let length = BELL_START; length <= count; length += 1) total += length * 450;
    return total;
  }
  return count * (SPEED_MS[game] || 600);
}
// Thời gian tối thiểu mỗi câu của trò tính nhanh (ms).
const SPEED_MS = { math: 250, stroop: 250, compare: 400, search: 350 };

// Nhớ ô sáng: input[i] = các ô đã chạm ở lượt i (dừng ở ô sai đầu tiên). Lượt chạm đủ, không sai là đúng; có ô sai là hỏng
// (mất một mạng); lượt chạm chưa đủ mà không sai (hết giờ / thoát) thì dừng tính ở đó.
function gradeGrid(problem, input, elapsedMs) {
  let passed = 0;
  let failed = 0;
  let cells = 0;
  let minimum = 0;
  for (const [index, given] of input.entries()) {
    if (failed >= GRID_LIVES) break;
    const { size, cells: lit } = problem.rounds[index];
    if (!Array.isArray(given) || given.length > size * size || new Set(given).size !== given.length
      || !given.every((value) => Number.isSafeInteger(value) && value >= 0 && value < size * size)) return { ok: false, code: 'INVALID' };
    minimum += 1_000 + given.length * 150;
    if (given.some((value) => !lit.includes(value))) {
      failed += 1;
      continue;
    }
    if (given.length < lit.length) break;
    passed += 1;
    cells += lit.length;
  }
  if (passed + failed && elapsedMs < minimum) return { ok: false, code: 'TOO_FAST' };
  return { ok: true, points: clamp(cells, 0, 100), correct: passed, wrong: failed, total: problem.rounds.length, cells, solution: null };
}

// Sudoku: input[i] = cả bàn thứ i (N × N số, 0 = để trống; ô đề cho không tính), null = chưa tới bàn đó.
function gradeSudoku(problem, answers, input, elapsedMs) {
  let points = 0;
  let correct = 0;
  let wrong = 0;
  let solved = 0;
  let total = 0;
  for (const [index, spec] of SUDOKU_PLAN.entries()) {
    total += spec.blanks;
    const given = input[index];
    if (given === undefined || given === null) continue;
    const { cells } = problem.puzzles[index];
    if (!Array.isArray(given) || given.length !== cells.length || !given.every((value) => Number.isSafeInteger(value) && value >= 0 && value <= spec.size)) {
      return { ok: false, code: 'INVALID' };
    }
    let right = 0;
    let bad = 0;
    cells.forEach((value, cell) => {
      if (value) return;
      if (given[cell] === answers[index][cell]) right += 1;
      else if (given[cell]) bad += 1;
    });
    correct += right;
    wrong += bad;
    if (right === spec.blanks) solved += 1;
    points += (spec.weight * Math.max(0, right - bad)) / spec.blanks;
  }
  // Mỗi ô cần hai lần chạm (ô rồi số): nhanh hơn nửa giây một ô là máy tự làm.
  if (correct && elapsedMs < correct * 500) return { ok: false, code: 'TOO_FAST' };
  return { ok: true, points: Math.round(points), correct, wrong, total, solved, solution: null };
}

// Chấm một lượt. input: bells → các tiếng đã gõ đúng ở lượt dài nhất (lượt gõ ngược thì theo thứ tự đã gõ); trò khác →
// mảng chỉ số phương án đã chọn theo thứ tự câu (null = bỏ qua). Trả { ok, points (0–100; iq: số câu đúng), correct,
// wrong, total, solution, byKind? } hoặc { ok: false, code }.
export function gradePuzzle(game, seed, input, elapsedMs) {
  const { problem, answers } = buildPuzzle(game, seed);
  if (!Array.isArray(input) || input.length > answers.length) return { ok: false, code: 'INVALID' };
  if (game === 'grid') return gradeGrid(problem, input, elapsedMs);
  if (game === 'sudoku') return gradeSudoku(problem, answers, input, elapsedMs);
  // Tìm hình lạ chọn một ô trong bảng tới 6 × 6; trò khác chọn một trong tối đa 6 phương án.
  const top = game === 'search' ? 35 : 5;
  if (!input.every((value) => value === null || (Number.isSafeInteger(value) && value >= 0 && value <= top))) return { ok: false, code: 'INVALID' };
  if (game === 'bells') {
    const expected = answers.slice(0, input.length);
    if (bellReverse(input.length)) expected.reverse();
    const reached = input.every((value, index) => value === expected[index]) ? input.length : 0;
    if (reached && elapsedMs < minimumMs(game, reached)) return { ok: false, code: 'TOO_FAST' };
    return { ok: true, points: clamp((reached - 2) * 10, 0, 100), correct: reached, wrong: 0, total: answers.length, solution: answers };
  }
  let correct = 0;
  let wrong = 0;
  input.forEach((value, index) => {
    if (value === null) return;
    if (value === answers[index]) correct += 1;
    else wrong += 1;
  });
  if (correct + wrong && elapsedMs < minimumMs(game, correct + wrong)) return { ok: false, code: 'TOO_FAST' };
  const points = game === 'iq' || game === 'duel' ? correct
    : game === 'math' ? clamp(correct * 6 - wrong * 3, 0, 100)
      : game === 'stroop' ? clamp(correct * 4 - wrong * 4, 0, 100)
        : game === 'compare' || game === 'search' ? clamp(correct * 5 - wrong * 5, 0, 100)
          : correct * (100 / QUIZ_ITEMS);
  // Đáp án chỉ trả sau khi nộp (trò nhiều câu / test: để xem lại câu sai).
  const solution = DAILY_KINDS[game] || game === 'iq' || game === 'duel' ? answers : null;
  const extra = {};
  if (game === 'iq') {
    extra.byKind = Object.fromEntries(IQ_KINDS.map((kind) => [kind, problem.items.filter((item, index) => item.kind === kind && input[index] === answers[index]).length]));
  }
  return { ok: true, points, correct, wrong, total: SPEED_MAKERS[game] ? input.length : answers.length, solution, ...extra };
}

// ---- Chỉ số tham khảo của Test IQ vui ----
// Phân bố chuẩn: Φ(x) (xấp xỉ Abramowitz–Stegun) và Φ⁻¹(p) (Acklam).
export function normalCdf(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327 * Math.exp(-x * x / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x > 0 ? 1 - p : p;
}
export function normalQuantile(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628274631];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const low = 0.02425;
  if (p < low) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - low) return -normalQuantile(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

// Vị trí của một điểm trong mẫu: phần người thấp hơn + nửa phần người bằng (0–1).
export function percentileOf(value, sample) {
  if (!sample.length) return null;
  let below = 0;
  let equal = 0;
  for (const other of sample) {
    if (other < value) below += 1;
    else if (other === value) equal += 1;
  }
  return (below + equal / 2) / sample.length;
}

// correct: số câu đúng / 30; sample: số câu đúng đã quy về thang 30. Chỉ số = 100 + 15 × z theo vị trí trong người chơi
// thật (đủ mẫu) hoặc theo phân bố giả định (chưa đủ), kẹp 70–145. percent chỉ có khi đủ người làm bài thật.
export function iqIndex(correct, sample) {
  const real = sample.length >= IQ_SAMPLE_MIN;
  const p = real ? percentileOf(correct, sample) : normalCdf((correct - IQ_PRIOR.mean) / IQ_PRIOR.sd);
  const index = Math.round(clamp(100 + 15 * normalQuantile(clamp(p, 0.003, 0.997)), 70, 145));
  const percent = sample.length >= IQ_PERCENT_MIN ? Math.round(percentileOf(correct, sample) * 100) : null;
  return { index, percent, calibrated: real };
}
