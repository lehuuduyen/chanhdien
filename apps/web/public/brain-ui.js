// Khu Trí tuệ (app 🧠 trong điện thoại chánh điện; API apps/api/brain.mjs): "Đề hôm nay" 5 trò luyện não mỗi ngày, chọn
// từ kho 10 trò (Nhớ tiếng chuông / Nhớ ô sáng, Đố hình / Không gian, Đố số / Sudoku, Tính nhẩm / So nhanh, Màu mực /
// Tìm hình lạ; trò không có trong đề hôm nay chơi để luyện, không tính điểm), "Test IQ vui" 30 câu / 20 phút ra chỉ số
// tham khảo, Bảng vàng, ảnh kết quả 9:16 để chia sẻ. Server ra đề và chấm; trang chỉ vẽ đề, đếm giờ, gửi lựa chọn. Không thưởng xu.
// Chữ ở brain-text.js (vi / en / zh / es). Chữ người dùng (tên trên Bảng vàng) chỉ qua textContent / fillText.
import { lang, onLangChange } from '/thien-i18n.js';
import { brainText } from '/brain-text.js';

// Đề hôm nay khi chưa tải được (5 trò trước khi có kho trò) và cả kho trò theo nhóm; server gửi 5 trò của ngày (games).
const FALLBACK_GAMES = ['bells', 'matrix', 'series', 'math', 'stroop'];
const POOL = ['bells', 'grid', 'matrix', 'space', 'series', 'sudoku', 'math', 'compare', 'stroop', 'search'];
// Trò tính nhanh: càng nhiều câu đúng trong thời gian càng tốt, đúng / sai báo ngay.
const SPEED_GAMES = ['math', 'stroop', 'compare', 'search'];
// Loại câu của Test IQ (mỗi loại 3 câu), theo thứ tự hiện thanh điểm mạnh: 5 loại hình rồi 5 loại số / chữ.
const IQ_KINDS = ['matrix', 'rotation', 'oddone', 'figseq', 'analogy', 'series', 'numgrid', 'numfig', 'balance', 'code'];
const ICONS = { bells: '🔔', grid: '💡', matrix: '🪷', space: '🧊', series: '🔢', sudoku: '✏️', math: '🧮', compare: '⚖️', stroop: '🎨', search: '👀' };
// Điểm tối đa mỗi trò Đề hôm nay (server chấm 0–100).
const MAX_POINTS = 100;
const INSTRUMENTS = ['🔔', '🪵', '🎐', '🥁'];
// Màu hình ma trận theo chỉ số trong đề: vàng, đỏ, ngọc, lam.
const SHAPE_COLORS = ['#ecbc4c', '#e5553f', '#3fc08a', '#5293e6'];
const INK = { red: '#f0503f', blue: '#4b8ff5', green: '#2fbf68', yellow: '#f5c836' };
const SVG_NS = 'http://www.w3.org/2000/svg';

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const button = (className, text, onClick) => {
  const node = el('button', className, text);
  node.type = 'button';
  if (onClick) node.addEventListener('click', onClick);
  return node;
};
const svg = (tag, attrs = {}) => {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
};

// ---- Ô ma trận: n hình (tròn, vuông, tam giác, cánh sen), một màu, tô đặc hoặc viền ----
function shapeNode(kind, x, y, r, color, outline) {
  const style = outline ? { fill: 'none', stroke: color, 'stroke-width': 5, 'stroke-linejoin': 'round' } : { fill: color };
  if (kind === 0) return svg('circle', { cx: x, cy: y, r, ...style });
  if (kind === 1) return svg('rect', { x: x - r * 0.88, y: y - r * 0.88, width: r * 1.76, height: r * 1.76, rx: 3, ...style });
  if (kind === 2) return svg('polygon', { points: `${x},${y - r * 1.05} ${x + r * 1.1},${y + r * 0.85} ${x - r * 1.1},${y + r * 0.85}`, ...style });
  return svg('path', { d: `M${x},${y - r * 1.2} Q${x + r * 1.1},${y} ${x},${y + r * 1.2} Q${x - r * 1.1},${y} ${x},${y - r * 1.2}Z`, ...style });
}
function tile(cell) {
  const root = svg('svg', { viewBox: '0 0 100 100', class: 'brain-tile', 'aria-hidden': 'true' });
  if (!cell) {
    const mark = svg('text', { x: 50, y: 66, 'text-anchor': 'middle', class: 'brain-tile-q' });
    mark.textContent = '?';
    root.append(mark);
    return root;
  }
  const spots = { 1: [[50, 50]], 2: [[29, 50], [71, 50]], 3: [[50, 27], [28, 71], [72, 71]] }[cell.n] || [[50, 50]];
  // Cỡ z: 0 nhỏ, 1 vừa, 2 to (ma trận khó có cỡ đổi theo luật).
  const radius = [10, 14.5, 19][cell.z ?? 1];
  for (const [x, y] of spots) root.append(shapeNode(cell.s, x, y, radius, SHAPE_COLORS[cell.c], cell.f === 1));
  return root;
}

// ---- Dãy hình: khung 3 × 3, chấm (d) và tam giác (t) ở 8 ô viền (0 góc trên trái, theo chiều kim đồng hồ), mũi tên
// ở giữa (r: 0 hướng lên, mỗi nấc 45° theo chiều kim đồng hồ) ----
const RING_SPOTS = [[18, 18], [50, 18], [82, 18], [82, 50], [82, 82], [50, 82], [18, 82], [18, 50]];
function seqFrame(frame) {
  const root = svg('svg', { viewBox: '0 0 100 100', class: 'brain-tile', 'aria-hidden': 'true' });
  if (!frame) {
    const mark = svg('text', { x: 50, y: 66, 'text-anchor': 'middle', class: 'brain-tile-q' });
    mark.textContent = '?';
    root.append(mark);
    return root;
  }
  for (const [x, y] of [...RING_SPOTS, [50, 50]]) root.append(svg('rect', { x: x - 14, y: y - 14, width: 28, height: 28, rx: 5, fill: 'rgba(255,255,255,.07)' }));
  if (frame.d !== null) {
    const [x, y] = RING_SPOTS[frame.d];
    root.append(svg('circle', { cx: x, cy: y, r: 9, fill: SHAPE_COLORS[0] }));
  }
  if (frame.t !== null) {
    const [x, y] = RING_SPOTS[frame.t];
    root.append(svg('polygon', { points: `${x},${y - 10} ${x + 10},${y + 8} ${x - 10},${y + 8}`, fill: SHAPE_COLORS[1] }));
  }
  if (frame.r !== null) {
    const arrow = svg('g', { transform: `rotate(${frame.r * 45} 50 50)` });
    arrow.append(
      svg('line', { x1: 50, y1: 60, x2: 50, y2: 42, stroke: SHAPE_COLORS[3], 'stroke-width': 4, 'stroke-linecap': 'round' }),
      svg('polygon', { points: '50,37 57,47 43,47', fill: SHAPE_COLORS[3] }),
    );
    root.append(arrow);
  }
  return root;
}

// ---- Số trong hình: tam giác, số ở 3 đỉnh (trên, dưới trái, dưới phải) và số giữa (null: dấu ?) ----
function numberTriangle([top, left, right, middle], format) {
  const root = svg('svg', { viewBox: '0 0 100 92', class: 'brain-numfig-svg', 'aria-hidden': 'true' });
  root.append(svg('polygon', { points: '50,14 88,80 12,80', fill: 'rgba(255,255,255,.06)', stroke: 'rgba(178,150,255,.55)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  const label = (x, y, value, className) => {
    const text = svg('text', { x, y, 'text-anchor': 'middle', class: className });
    text.textContent = value === null || value === undefined ? '?' : format(value);
    root.append(text);
  };
  label(50, 10, top, 'brain-numfig-n');
  label(19, 92, left, 'brain-numfig-n');
  label(81, 92, right, 'brain-numfig-n');
  label(50, 63, middle, middle === null || middle === undefined ? 'brain-numfig-q' : 'brain-numfig-mid');
  return root;
}

// ---- Xoay hình: hình ghép từ ô vuông [x, y], vẽ giữa khung vuông ----
function blocks(shape, className = 'brain-blocks') {
  const width = Math.max(...shape.map(([x]) => x)) + 1;
  const height = Math.max(...shape.map(([, y]) => y)) + 1;
  const size = Math.max(width, height, 3);
  const root = svg('svg', { viewBox: `0 0 ${size * 20} ${size * 20}`, class: className, 'aria-hidden': 'true' });
  const offsetX = ((size - width) * 20) / 2;
  const offsetY = ((size - height) * 20) / 2;
  for (const [x, y] of shape) root.append(svg('rect', { x: offsetX + x * 20 + 1, y: offsetY + y * 20 + 1, width: 18, height: 18, rx: 3, fill: '#ecbc4c', stroke: '#8a6418', 'stroke-width': 1.5 }));
  return root;
}

// ---- Gấp giấy: tờ giấy 4 × 4 ô (khung 10…90), phần còn lại sau các lần gấp, nếp gấp + mũi tên chiều lật, lỗ đục ----
const PAPER = 4;
const paperX = (value) => 10 + value * 20;
function foldRegions(folds) {
  const regions = [{ x0: 0, y0: 0, x1: PAPER, y1: PAPER }];
  for (const { axis, from } of folds) {
    const r = regions.at(-1);
    const middle = axis === 'v' ? (r.x0 + r.x1) / 2 : (r.y0 + r.y1) / 2;
    if (axis === 'v') regions.push(from === 'a' ? { ...r, x0: middle } : { ...r, x1: middle });
    else regions.push(from === 'a' ? { ...r, y0: middle } : { ...r, y1: middle });
  }
  return regions;
}
const hole = (cell) => svg('circle', { cx: paperX(cell % PAPER) + 10, cy: paperX(Math.floor(cell / PAPER)) + 10, r: 5.5, fill: '#1a1020', stroke: '#6b5844', 'stroke-width': 1.2 });
function foldFrame(region, fold, holes = []) {
  const root = svg('svg', { viewBox: '0 0 100 100', class: 'brain-tile', 'aria-hidden': 'true' });
  const box = (r, attrs) => svg('rect', { x: paperX(r.x0), y: paperX(r.y0), width: (r.x1 - r.x0) * 20, height: (r.y1 - r.y0) * 20, ...attrs });
  // Viền mờ của cả tờ giấy để thấy phần đã gấp nằm ở đâu.
  root.append(box({ x0: 0, y0: 0, x1: PAPER, y1: PAPER }, { fill: 'none', stroke: 'rgba(243, 230, 204, .3)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }));
  root.append(box(region, { fill: '#f3e6cc', stroke: '#b89a62', 'stroke-width': 1.5 }));
  if (fold) {
    const vertical = fold.axis === 'v';
    const middle = vertical ? (region.x0 + region.x1) / 2 : (region.y0 + region.y1) / 2;
    const moving = vertical
      ? (fold.from === 'a' ? { ...region, x1: middle } : { ...region, x0: middle })
      : (fold.from === 'a' ? { ...region, y1: middle } : { ...region, y0: middle });
    root.append(box(moving, { fill: 'rgba(236, 188, 76, .5)' }));
    const line = vertical
      ? { x1: paperX(middle), y1: paperX(region.y0) - 3, x2: paperX(middle), y2: paperX(region.y1) + 3 }
      : { x1: paperX(region.x0) - 3, y1: paperX(middle), x2: paperX(region.x1) + 3, y2: paperX(middle) };
    root.append(svg('line', { ...line, stroke: '#e5553f', 'stroke-width': 2.5, 'stroke-dasharray': '5 4' }));
    // Mũi tên cong từ giữa nửa được lật sang vị trí đối xứng bên kia nếp gấp.
    const cx = paperX((moving.x0 + moving.x1) / 2);
    const cy = paperX((moving.y0 + moving.y1) / 2);
    const [tx, ty] = vertical ? [2 * paperX(middle) - cx, cy] : [cx, 2 * paperX(middle) - cy];
    const [qx, qy] = vertical ? [paperX(middle), cy - 26] : [cx + 26, paperX(middle)];
    root.append(svg('path', { d: `M${cx},${cy} Q${qx},${qy} ${tx},${ty}`, fill: 'none', stroke: '#4b8ff5', 'stroke-width': 3, 'stroke-linecap': 'round' }));
    const angle = Math.atan2(ty - qy, tx - qx);
    const tip = (turn) => `${tx - 9 * Math.cos(angle + turn)},${ty - 9 * Math.sin(angle + turn)}`;
    root.append(svg('polygon', { points: `${tx},${ty} ${tip(0.5)} ${tip(-0.5)}`, fill: '#4b8ff5' }));
  }
  for (const cell of holes) root.append(hole(cell));
  return root;
}
// Tờ giấy mở ra (phương án): lưới mờ 4 × 4 và các lỗ.
function paperHoles(cells) {
  const root = svg('svg', { viewBox: '0 0 100 100', class: 'brain-tile', 'aria-hidden': 'true' });
  root.append(svg('rect', { x: 10, y: 10, width: 80, height: 80, rx: 2, fill: '#f3e6cc', stroke: '#b89a62', 'stroke-width': 1.5 }));
  for (let index = 1; index < PAPER; index += 1) {
    root.append(svg('line', { x1: paperX(index), y1: 10, x2: paperX(index), y2: 90, stroke: 'rgba(120, 90, 40, .18)', 'stroke-width': 1 }));
    root.append(svg('line', { x1: 10, y1: paperX(index), x2: 90, y2: paperX(index), stroke: 'rgba(120, 90, 40, .18)', 'stroke-width': 1 }));
  }
  for (const cell of cells) root.append(hole(cell));
  return root;
}

// ---- Ảnh trong gương: lưới N × N ô tô (1 vàng, 2 lam), vạch gương xanh bên phải / bên dưới ----
const MIRROR_COLORS = [null, '#ecbc4c', '#4b8ff5'];
function mirrorGrid(size, cells, side = null) {
  const span = size * 20;
  const width = side === 'right' ? span + 14 : span;
  const height = side === 'bottom' ? span + 14 : span;
  const root = svg('svg', { viewBox: `-2 -2 ${width + 4} ${height + 4}`, class: 'brain-tile', 'aria-hidden': 'true' });
  cells.forEach((value, index) => {
    root.append(svg('rect', { x: (index % size) * 20 + 1, y: Math.floor(index / size) * 20 + 1, width: 18, height: 18, rx: 3, fill: value ? MIRROR_COLORS[value] : 'rgba(255, 255, 255, .08)' }));
  });
  const glass = { fill: '#9fd6ff', stroke: '#e6f6ff', 'stroke-width': 1, opacity: 0.9 };
  if (side === 'right') root.append(svg('rect', { x: span + 5, y: -2, width: 7, height: span + 4, rx: 2, ...glass }));
  if (side === 'bottom') root.append(svg('rect', { x: -2, y: span + 5, width: span + 4, height: 7, rx: 2, ...glass }));
  return root;
}

// Khối lập phương nhỏ minh họa câu gấp hình hộp.
function cubeIcon() {
  const root = svg('svg', { viewBox: '0 0 60 60', class: 'brain-net-cube', 'aria-hidden': 'true' });
  root.append(
    svg('polygon', { points: '30,6 52,18 30,30 8,18', fill: '#f6d885', stroke: '#8a6418', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }),
    svg('polygon', { points: '8,18 30,30 30,54 8,42', fill: '#ecbc4c', stroke: '#8a6418', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }),
    svg('polygon', { points: '52,18 30,30 30,54 52,42', fill: '#c99a2e', stroke: '#8a6418', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }),
  );
  return root;
}

// ---- Tìm hình lạ: mũi tên, cánh sen, cờ, chữ L, chấm tròn; hình lạ xoay lệch / lật gương / đậm nhạt / to nhỏ ----
const SEARCH_COLORS = [[43, 82, 58], [8, 74, 58], [152, 50, 46], [214, 72, 60]];
function searchGlyph(item, odd) {
  const root = svg('svg', { viewBox: '-50 -50 100 100', class: 'brain-tile', 'aria-hidden': 'true' });
  const [hue, saturation, lightness] = SEARCH_COLORS[item.color] || SEARCH_COLORS[0];
  const fill = `hsl(${hue} ${saturation}% ${lightness + (odd && item.diff === 'shade' ? item.value : 0)}%)`;
  const rotation = item.rot + (odd && item.diff === 'rotate' ? item.value : 0);
  const scale = odd && item.diff === 'size' ? item.value : 1;
  const flip = odd && item.diff === 'mirror' ? -1 : 1;
  const group = svg('g', { transform: `rotate(${rotation}) scale(${flip * scale} ${scale})` });
  const shapes = {
    arrow: () => svg('polygon', { points: '0,-36 22,-10 8,-10 8,34 -8,34 -8,-10 -22,-10', fill }),
    petal: () => svg('path', { d: 'M0,-36 C20,-14 24,12 0,34 C-24,12 -20,-14 0,-36 Z', fill }),
    flag: () => svg('path', { d: 'M-22,-36 h7 v70 h-7 Z M-15,-36 L26,-22 L-15,-6 Z', fill }),
    key: () => svg('polygon', { points: '-22,-32 -6,-32 -6,14 22,14 22,30 -22,30', fill }),
    dot: () => svg('circle', { cx: 0, cy: 0, r: 26, fill }),
  };
  group.append((shapes[item.glyph] || shapes.dot)());
  root.append(group);
  return root;
}

// Giá trị biểu thức Tính nhẩm (+ − × ÷, ngoặc, ², %) để báo đúng / sai ngay; server chấm lại (evaluateMath ở API).
function mathValue(text) {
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

// So nhanh: 0 bên trái lớn hơn, 1 bằng nhau, 2 bên phải lớn hơn (làm tròn như server để phần trăm không lệch).
function compareAnswer(item) {
  const [left, right] = [item.left, item.right].map((text) => Math.round(mathValue(text) * 1000) / 1000);
  return left > right ? 0 : left === right ? 1 : 2;
}

// ---- Âm thanh Nhớ tiếng chuông: tạo bằng WebAudio (không tải file), tắt khi trang đang tắt tiếng ----
function createSounds(muted) {
  let context = null;
  const ensure = () => {
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (Audio) context = new Audio();
    }
    if (context?.state === 'suspended') context.resume().catch(() => {});
    return context;
  };
  const voice = (at, { freq, type = 'sine', decay, gain, drop = 0 }) => {
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (drop) osc.frequency.exponentialRampToValueAtTime(freq * drop, at + decay);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(gain, at + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(amp).connect(context.destination);
    osc.start(at);
    osc.stop(at + decay + 0.05);
  };
  return {
    unlock: ensure,
    play(index) {
      if (muted() || !ensure()) return;
      const at = context.currentTime + 0.01;
      if (index === 0) {
        voice(at, { freq: 880, decay: 1.2, gain: 0.2 });
        voice(at, { freq: 1318, decay: 0.7, gain: 0.07 });
      } else if (index === 1) voice(at, { freq: 560, type: 'square', decay: 0.09, gain: 0.1 });
      else if (index === 2) {
        voice(at, { freq: 660, type: 'triangle', decay: 0.9, gain: 0.18 });
        voice(at, { freq: 1046, decay: 0.5, gain: 0.05 });
      } else voice(at, { freq: 150, decay: 0.38, gain: 0.45, drop: 0.45 });
    },
  };
}

// Đồng hồ đếm ngược dạng thanh; onEnd khi hết giờ. Đo bằng performance.now (tab ẩn rồi quay lại vẫn đúng).
function timerBar(limitMs, onEnd, format) {
  const wrap = el('div', 'brain-timer');
  const fill = el('i');
  const label = el('b');
  wrap.append(fill, label);
  const started = performance.now();
  let frame = 0;
  let done = false;
  const tick = () => {
    if (done) return;
    const left = Math.max(0, limitMs - (performance.now() - started));
    fill.style.width = `${(left / limitMs) * 100}%`;
    wrap.classList.toggle('low', left < Math.min(10_000, limitMs * 0.2));
    label.textContent = format(left);
    if (left <= 0) {
      done = true;
      onEnd();
      return;
    }
    frame = requestAnimationFrame(tick);
  };
  tick();
  return { node: wrap, stop() { done = true; cancelAnimationFrame(frame); } };
}

// Số câu từng loại trong bài (thanh điểm mạnh của Test IQ: đúng / số câu).
const kindTotals = (round) => {
  const totals = {};
  for (const item of round?.problem?.items || []) totals[item.kind] = (totals[item.kind] || 0) + 1;
  return totals;
};

const loadImage = (src) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = reject;
  image.src = src;
});

// sendRoom(message): gửi tin tới phòng (Đấu trí: challenge.check / cancel / send).
// selfId(): participantId của mình trong phòng; serverNow(): giờ server (Đố vui đếm giờ theo server).
export function createBrainUI({ stage, showToast, account, openSignIn, displayName = () => '', muted = () => false, locale = () => undefined, sendRoom = () => false, selfId = () => null, serverNow = () => Date.now(), onDaily = () => {} }) {
  const tr = (key, vars) => brainText(lang(), key, vars);
  const sheet = el('section', 'brain-sheet');
  sheet.hidden = true;
  sheet.setAttribute('role', 'dialog');
  stage.append(sheet);

  let view = null;
  let failed = false;
  let tab = 'daily';
  // Bảng vàng đang xem (today / week / streak / iq / quiz / duel) và trò của đề hôm nay ('' = tổng 5 trò).
  let boardTab = 'today';
  let boardGame = '';
  // null = trang chính (tab); { type: 'howto' | 'play' | 'submitting' | 'result', game, … }
  let screen = null;
  let stopActive = () => {};
  // Các câu đã chọn của bài đang làm (nút Nộp bài của Test IQ nộp sớm).
  let liveAnswers = [];
  // Khách: điểm trong phiên (không lưu server) để danh sách vẫn hiện trò nào đã chơi.
  const guestToday = {};
  const sounds = createSounds(muted);

  async function api(path, body) {
    const response = await fetch(path, body === undefined
      ? { cache: 'no-store', credentials: 'same-origin' }
      : { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => null);
    return { ok: response.ok && data?.ok !== false, status: response.status, data };
  }

  async function load() {
    const response = await api('/api/v1/brain').catch(() => null);
    failed = !response?.ok;
    const shownDay = view?.day;
    if (response?.ok) view = response.data;
    // Qua 0h (theo giờ server) Đề hôm nay bắt đầu lại: báo để người đang chơi không tưởng điểm hôm qua bị mất.
    if (shownDay && view?.day && view.day !== shownDay) {
      for (const game of Object.keys(guestToday)) delete guestToday[game];
      if (!sheet.hidden) showToast(tr('daily.newDay'));
    }
    if (!sheet.hidden && (!screen || screen.type === 'result')) render();
    onDaily(dailyStatus());
  }

  // 5 trò của đề hôm nay (server chọn theo ngày) và các trò còn lại của kho (luyện thêm, không tính điểm).
  const todayGames = () => (Array.isArray(view?.games) ? view.games.filter((game) => POOL.includes(game)) : FALLBACK_GAMES);
  const extraGames = () => POOL.filter((game) => !todayGames().includes(game));
  const isExtra = (game) => game !== 'iq' && game !== 'duel' && !todayGames().includes(game);

  // Đề hôm nay của thành viên: còn mấy trò, chuỗi ngày (tính tới hôm qua khi hôm nay chưa xong), số người đã làm, tên
  // các trò hôm nay. null với khách (điểm không lưu nên không nhắc).
  function dailyStatus() {
    if (!view?.me || !account()) return null;
    const games = todayGames();
    const done = games.filter((game) => view.me.today?.[game] !== undefined).length;
    return { day: view.day, done, left: games.length - done, streak: view.me.streak || 0, players: view.players || 0, games: games.map((game) => tr(`game.${game}`)) };
  }

  // Lời nhắc quay lại (trang hiện thành thông báo trên điện thoại): giữ chuỗi ngày, còn mấy trò, hoặc đề mới đã mở.
  function reminder(status) {
    if (!status?.left) return null;
    const actionLabel = tr('remind.play');
    if (status.streak > 0) {
      return { title: tr('remind.streakTitle', { n: status.streak }), text: tr('remind.streakText', { left: status.left, next: status.streak + 1 }), actionLabel };
    }
    if (status.done > 0) return { title: tr('remind.leftTitle', { left: status.left }), text: tr('remind.leftText'), actionLabel };
    const games = (status.games || []).join(', ');
    return { title: tr('remind.newTitle'), text: status.players > 0 ? tr('remind.newPlayers', { n: status.players, games }) : tr('remind.newText', { games }), actionLabel };
  }

  const errorText = (code) => (code && tr(`err.${code}`) !== `err.${code}` ? tr(`err.${code}`) : tr('error'));
  const todayScores = () => (account() ? view?.me?.today || {} : guestToday);
  const nextGame = () => todayGames().find((game) => todayScores()[game] === undefined) || null;
  const seconds = (ms) => {
    const total = Math.ceil(ms / 1000);
    return total >= 60 ? `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}` : tr('seconds', { s: total });
  };

  // ---- Khung chung ----
  function head(title, onBack) {
    const bar = el('header', onBack ? 'brain-head sub' : 'brain-head');
    if (onBack) bar.append(button('chip brain-back', tr('back'), onBack));
    bar.append(el('h2', '', title), button('chip brain-close', '✕', close));
    bar.lastChild.setAttribute('aria-label', tr('close'));
    return bar;
  }
  function tabs() {
    const row = el('div', 'brain-tabs');
    row.setAttribute('role', 'tablist');
    for (const name of ['daily', 'iq', 'quiz', 'board']) {
      const item = button('', tr(`tab.${name}`), () => {
        tab = name;
        render();
      });
      item.setAttribute('role', 'tab');
      item.setAttribute('aria-selected', String(tab === name));
      row.append(item);
    }
    return row;
  }
  const note = (text, className = '') => el('p', `brain-note ${className}`.trim(), text);
  const signInRow = (text) => {
    const box = el('div', 'brain-guest');
    box.append(el('span', '', text), button('chip primary', tr('signIn'), () => {
      close();
      openSignIn();
    }));
    return box;
  };

  // ---- Đề hôm nay ----
  function dailyPage() {
    const parts = [note(tr('daily.intro'))];
    const scores = todayScores();
    const games = todayGames();
    const done = games.filter((game) => scores[game] !== undefined);
    const total = done.reduce((sum, game) => sum + scores[game], 0);
    const summary = el('div', 'brain-summary');
    summary.append(el('b', '', tr('daily.total', { points: total })));
    if (view?.me?.streak) summary.append(el('span', 'brain-streak', tr('daily.streak', { n: view.me.streak })));
    if (account() && view?.me?.yesterday?.games) summary.append(el('span', 'brain-streak', tr('daily.yesterday', { points: view.me.yesterday.points })));
    parts.push(summary);
    // Giờ đổi đề theo giờ máy người chơi (server tính ngày theo một múi giờ chung).
    if (Number.isSafeInteger(view?.nextAt)) {
      const time = new Date(view.nextAt).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
      parts.push(note(tr('daily.reset', { time }), 'brain-small'));
    }
    if (!account()) parts.push(signInRow(tr('daily.guest')));
    const card = (game, extra) => {
      const node = button('brain-game', undefined, () => {
        screen = { type: 'howto', game };
        render();
      });
      node.dataset.game = game;
      const text = el('span', 'brain-game-text');
      text.append(el('b', '', tr(`game.${game}`)), el('small', '', tr(`skill.${game}`)));
      const status = extra ? el('span', 'brain-game-play', `${tr('extra.play')} ›`)
        : scores[game] !== undefined ? el('span', 'brain-game-done', tr('daily.done', { points: scores[game] })) : el('span', 'brain-game-play', `${tr('daily.play')} ›`);
      node.append(el('span', 'brain-game-icon', ICONS[game]), text, status);
      return node;
    };
    const list = el('div', 'brain-games');
    list.append(...games.map((game) => card(game, false)));
    parts.push(list);
    if (done.length === games.length) {
      parts.push(note(tr('result.allDone'), 'brain-done'));
      parts.push(button('brain-share', tr('daily.share'), () => share('daily')));
    }
    // Trò không có trong đề hôm nay: chơi để luyện, không tính điểm.
    if (view) {
      const more = el('div', 'brain-games extra');
      more.append(...extraGames().map((game) => card(game, true)));
      parts.push(el('h3', '', tr('extra.title')), note(tr('extra.intro'), 'brain-small'), more);
    }
    return parts;
  }

  // ---- Test IQ vui ----
  function iqPage() {
    const parts = [note(tr('iq.intro')), note(tr('iq.disclaimer'), 'brain-small')];
    parts.push(button('brain-start', tr('iq.start'), () => start('iq')));
    if (!account()) parts.push(signInRow(tr('iq.signIn')));
    const history = view?.me?.iq || [];
    if (view?.me?.bestIq) parts.push(el('p', 'brain-best', tr('iq.best', { n: view.me.bestIq })));
    if (history.length) {
      parts.push(el('h3', '', tr('iq.history')));
      const list = el('ol', 'brain-history');
      for (const row of history) {
        const item = el('li');
        item.append(el('b', '', String(row.index)), el('span', '', tr('iq.correct', { n: row.correct, total: row.total || 20 })), el('small', '', new Date(row.at).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit' })));
        list.append(item);
      }
      parts.push(list);
    }
    return parts;
  }

  // ---- Bảng vàng ----
  // Nhiều bảng, chọn bằng hàng chip; "Hôm nay" có thêm chip từng trò của đề hôm nay. Dòng của mình tô sáng; ngoài top thì
  // thêm một dòng hạng của mình ở cuối.
  function boardPage() {
    const parts = [];
    const medal = (rank) => ['🥇', '🥈', '🥉'][rank - 1] || `${rank}.`;
    const me = view?.me;
    if (me) {
      const mine = el('div', 'brain-summary');
      const total = Object.values(me.today).reduce((sum, value) => sum + value, 0);
      mine.append(el('b', '', `${tr('board.me')}: ${tr('daily.total', { points: total })}`));
      if (me.ranks?.today) mine.append(el('span', 'brain-streak', tr('board.rank', { n: me.ranks.today.rank })));
      if (me.streak) mine.append(el('span', 'brain-streak', tr('daily.streak', { n: me.streak })));
      if (me.bestIq) mine.append(el('span', 'brain-streak', tr('iq.best', { n: me.bestIq })));
      if (me.quiz?.wins) mine.append(el('span', 'brain-streak', `🏆 ${tr('board.wins', { n: me.quiz.wins })}`));
      if (me.duel?.wins) mine.append(el('span', 'brain-streak', `🧩 ${tr('board.duelWins', { n: me.duel.wins, plays: me.duel.plays })}`));
      parts.push(mine);
    }
    const chips = (className, items, selected, onPick) => {
      const row = el('div', `brain-board-tabs ${className}`.trim());
      row.setAttribute('role', 'tablist');
      for (const [key, label, title] of items) {
        const item = button('chip', label, () => {
          onPick(key);
          render();
        });
        item.setAttribute('role', 'tab');
        item.setAttribute('aria-selected', String(key === selected));
        if (title) item.title = title;
        if (title) item.setAttribute('aria-label', title);
        row.append(item);
      }
      return row;
    };
    const BOARDS = ['today', 'week', 'streak', 'iq', 'quiz', 'duel'];
    if (!BOARDS.includes(boardTab)) boardTab = 'today';
    parts.push(chips('', BOARDS.map((key) => [key, tr(`board.tab.${key}`)]), boardTab, (key) => {
      boardTab = key;
    }));
    const games = todayGames();
    if (boardGame && !games.includes(boardGame)) boardGame = '';
    if (boardTab === 'today') {
      parts.push(chips('games', [['', tr('board.total')], ...games.map((game) => [game, ICONS[game], tr(`game.${game}`)])], boardGame, (key) => {
        boardGame = key;
      }));
    }
    const board = view?.board || {};
    const ranks = me?.ranks || {};
    const points = (row) => tr('board.points', { n: row.points });
    const wins = (row) => tr('board.duelWins', { n: row.wins, plays: row.plays });
    const pick = boardTab === 'today' && boardGame
      ? { title: `${ICONS[boardGame]} ${tr(`game.${boardGame}`)}`, rows: board.games?.[boardGame], mine: ranks.games?.[boardGame], value: points, note: tr('board.note.game') }
      : {
          today: { title: tr('board.today'), rows: board.today, mine: ranks.today, value: points, note: view ? tr('board.players', { n: view.players }) : '' },
          week: { title: tr('board.week'), rows: board.week, mine: ranks.week, value: points, sub: (row) => tr('board.days', { n: row.days }), note: tr('board.note.week') },
          streak: { title: tr('board.streak'), rows: board.streak, mine: ranks.streak, value: (row) => tr('board.streakDays', { n: row.days }), note: tr('board.note.streak') },
          iq: { title: tr('board.iq'), rows: board.iq, mine: ranks.iq, value: (row) => String(row.index), note: tr('board.note.iq') },
          quiz: { title: tr('board.quiz'), rows: board.quiz, mine: ranks.quiz, value: (row) => tr('board.wins', { n: row.wins }), note: tr('board.note.quiz') },
          duel: { title: tr('board.duel'), rows: board.duel, mine: ranks.duel, value: wins, note: tr('board.note.duel') },
        }[boardTab];
    parts.push(el('h3', '', pick.title));
    if (pick.note) parts.push(note(pick.note, 'brain-small'));
    const line = (rank, row, you) => {
      const item = el('li', you ? 'you' : '');
      const name = el('span', 'brain-name', row.name);
      if (pick.sub) name.append(el('small', '', ` · ${pick.sub(row)}`));
      item.append(el('span', 'brain-rank', medal(rank)), name, el('b', '', pick.value(row)));
      return item;
    };
    const rows = pick.rows || [];
    if (rows.length) {
      const list = el('ol', 'brain-board');
      rows.forEach((row, index) => list.append(line(index + 1, row, row.you)));
      // Ngoài top: thêm dòng của mình (hạng thật) sau dấu ⋯.
      if (pick.mine && pick.mine.rank > rows.length) {
        list.append(el('li', 'gap', '⋯'), line(pick.mine.rank, pick.mine, true));
      }
      parts.push(list);
    } else {
      parts.push(note(tr('board.empty'), 'brain-small'));
    }
    if (me && !pick.mine) parts.push(note(tr('board.notYet'), 'brain-small'));
    return parts;
  }

  // ---- Hướng dẫn trước khi chơi ----
  function howtoPage(game) {
    const parts = [];
    const hero = el('div', 'brain-hero');
    hero.append(el('span', 'brain-hero-icon', ICONS[game]), el('b', '', tr(`game.${game}`)), el('small', '', tr(`skill.${game}`)));
    parts.push(hero, note(tr(`howto.${game}`)));
    const before = todayScores()[game];
    if (isExtra(game)) parts.push(note(tr('extra.note'), 'brain-small'));
    else if (account() && before !== undefined) parts.push(note(tr(before >= MAX_POINTS ? 'replay.max' : 'replay.note', { points: before }), 'brain-small'));
    parts.push(button('brain-start', tr('start'), () => start(game)));
    return parts;
  }

  // ---- Ra đề, chơi, nộp ----
  async function start(game) {
    // Mở âm thanh ngay trong lần chạm (iOS chỉ cho bật âm thanh khi người dùng chạm).
    if (game === 'bells') sounds.unlock();
    const response = await api('/api/v1/brain/round', { game }).catch(() => null);
    if (!response?.ok) {
      showToast(errorText(response?.data?.code));
      return;
    }
    screen = { type: 'play', game, round: response.data };
    render();
  }

  async function submit(game, round, answers) {
    stopActive();
    stopActive = () => {};
    if (game === 'duel') {
      submitDuel(round, answers);
      return;
    }
    screen = { type: 'submitting', game };
    render();
    const response = await api('/api/v1/brain/answer', { roundId: round.roundId, answers }).catch(() => null);
    if (!response?.ok) {
      showToast(errorText(response?.data?.code));
      screen = game === 'iq' ? null : { type: 'howto', game };
      if (game === 'iq') tab = 'iq';
      render();
      return;
    }
    const result = response.data;
    if (game !== 'iq' && !result.extra && !account() && guestToday[game] === undefined) guestToday[game] = result.points;
    if (game !== 'iq' && result.today && view?.me) view.me.today = result.today;
    if (game !== 'iq' && view?.me) view.me.streak = result.streak;
    screen = { type: 'result', game, round, answers, result };
    render();
    load();
  }

  // Vẽ một câu đố (ma trận, xoay hình, bảng số, dãy số) vào ask / board / options; onPick(choice) khi chạm phương án.
  // Dùng chung cho bài tự làm (quizPlay) và Đố vui nhiều người.
  function fillQuestion(item, kind, { ask, board, options }, onPick) {
    ask.textContent = tr(`${kind}.ask`);
    options.className = `brain-options ${kind}`;
    const pick = (className, content, choice) => {
      const pickButton = button(className, typeof content === 'string' ? content : undefined, () => onPick(choice));
      if (typeof content !== 'string') {
        pickButton.append(content);
        pickButton.setAttribute('aria-label', String.fromCharCode(65 + choice));
      }
      return pickButton;
    };
    if (kind === 'matrix') {
      const grid = el('div', 'brain-grid');
      for (const cell of [...item.cells, null]) {
        const box = el('div', cell ? 'brain-cell' : 'brain-cell missing');
        box.append(tile(cell));
        grid.append(box);
      }
      board.replaceChildren(grid);
      options.replaceChildren(...item.options.map((cell, choice) => pick('brain-option', tile(cell), choice)));
    } else if (kind === 'rotation') {
      const frame = el('div', 'brain-rotate');
      frame.append(blocks(item.shape, 'brain-blocks main'));
      board.replaceChildren(frame);
      options.replaceChildren(...item.options.map((shape, choice) => pick('brain-option', blocks(shape), choice)));
    } else if (kind === 'numgrid') {
      const grid = el('div', 'brain-numgrid');
      for (const value of [...item.cells, null]) grid.append(el('span', value === null ? 'missing' : '', value === null ? '?' : value.toLocaleString(locale())));
      board.replaceChildren(grid);
      options.replaceChildren(...item.options.map((value, choice) => pick('brain-option number', value.toLocaleString(locale()), choice)));
    } else if (kind === 'analogy') {
      const card = (cell, missing = false) => {
        const node = el('span', missing ? 'brain-analogy-card missing' : 'brain-analogy-card');
        node.append(tile(cell));
        return node;
      };
      const analogy = el('div', 'brain-analogy');
      analogy.append(card(item.a), el('b', '', '→'), card(item.b), card(item.c), el('b', '', '→'), card(null, true));
      board.replaceChildren(analogy);
      options.replaceChildren(...item.options.map((cell, choice) => pick('brain-option', tile(cell), choice)));
    } else if (kind === 'balance') {
      const icons = (values) => {
        const group = el('span', 'brain-balance-icons');
        values.forEach((value, index) => {
          if (index) group.append(el('i', '', '+'));
          const symbol = el('span', 'brain-balance-symbol');
          symbol.append(tile(item.symbols[value]));
          group.append(symbol);
        });
        return group;
      };
      const balance = el('div', 'brain-balance');
      for (const equation of item.equations) {
        const row = el('div', 'brain-balance-row');
        row.append(icons(equation.icons), el('b', '', '='), el('strong', '', equation.total.toLocaleString(locale())));
        balance.append(row);
      }
      const target = el('div', 'brain-balance-row target');
      target.append(icons(item.target), el('b', '', '='), el('strong', '', '?'));
      balance.append(target);
      board.replaceChildren(balance);
      options.replaceChildren(...item.options.map((value, choice) => pick('brain-option number', value.toLocaleString(locale()), choice)));
    } else if (kind === 'oddone') {
      board.replaceChildren();
      options.replaceChildren(...item.options.map((cell, choice) => pick('brain-option', tile(cell), choice)));
    } else if (kind === 'figseq') {
      const strip = el('div', 'brain-seq');
      for (const frame of [...item.frames, null]) {
        const box = el('span', frame ? 'brain-seq-frame' : 'brain-seq-frame missing');
        box.append(seqFrame(frame));
        strip.append(box);
      }
      board.replaceChildren(strip);
      options.replaceChildren(...item.options.map((frame, choice) => pick('brain-option', seqFrame(frame), choice)));
    } else if (kind === 'numfig') {
      const row = el('div', 'brain-numfig');
      const format = (value) => value.toLocaleString(locale());
      for (const figure of item.figures) row.append(numberTriangle(figure, format));
      board.replaceChildren(row);
      options.replaceChildren(...item.options.map((value, choice) => pick('brain-option number', value.toLocaleString(locale()), choice)));
    } else if (kind === 'code') {
      // Hai dòng chữ cái: ví dụ từ → mã, rồi từ cần mã → ?; dưới là bảng chữ cái để đếm bậc.
      const word = (text, className = '') => {
        const group = el('span', `brain-code-word ${className}`.trim());
        for (const letter of text) group.append(el('b', '', letter));
        return group;
      };
      const code = el('div', 'brain-code');
      const line = (from, to) => {
        const row = el('div', 'brain-code-row');
        row.append(from, el('i', '', '→'), to);
        return row;
      };
      code.append(line(word(item.word), word(item.coded)), line(word(item.target), word('?'.repeat(item.target.length), 'missing')),
        el('p', 'brain-code-abc', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'));
      board.replaceChildren(code);
      options.replaceChildren(...item.options.map((value, choice) => pick('brain-option code', value, choice)));
    } else if (kind === 'fold') {
      // Các bước gấp (nửa tô đậm lật theo mũi tên qua nếp đỏ) rồi phần đã gấp với lỗ đục.
      const regions = foldRegions(item.folds);
      const strip = el('div', 'brain-fold');
      item.folds.forEach((fold, index) => {
        const step = el('span', 'brain-fold-step');
        step.append(foldFrame(regions[index], fold));
        strip.append(step, el('i', '', '›'));
      });
      const punched = el('span', 'brain-fold-step punch');
      punched.append(foldFrame(regions.at(-1), null, item.holes));
      strip.append(punched);
      board.replaceChildren(strip);
      options.replaceChildren(...item.options.map((cells, choice) => pick('brain-option', paperHoles(cells), choice)));
    } else if (kind === 'net') {
      ask.textContent = tr(item.not ? 'net.askNot' : 'net.ask');
      board.replaceChildren(cubeIcon());
      options.replaceChildren(...item.options.map((shape, choice) => pick('brain-option', blocks(shape), choice)));
    } else if (kind === 'mirror') {
      const frame = el('div', 'brain-mirror');
      frame.append(mirrorGrid(item.size, item.cells, item.side));
      board.replaceChildren(frame);
      options.replaceChildren(...item.options.map((cells, choice) => pick('brain-option', mirrorGrid(item.size, cells), choice)));
    } else {
      board.replaceChildren(el('p', 'brain-terms', `${item.terms.map((value) => value.toLocaleString(locale())).join(', ')}, ?`));
      options.replaceChildren(...item.options.map((value, choice) => pick('brain-option number', value.toLocaleString(locale()), choice)));
    }
  }

  // Ma trận / dãy số / test IQ: từng câu một, chọn là sang câu kế; hết giờ nộp những câu đã làm.
  function quizPlay(game, round) {
    const items = round.problem.items;
    const answers = [];
    liveAnswers = answers;
    let index = 0;
    let locked = false;
    let over = false;
    const wrap = el('div', 'brain-play');
    const top = el('div', 'brain-play-top');
    const counter = el('b', 'brain-counter');
    const finish = () => {
      if (over) return;
      over = true;
      submit(game, round, answers);
    };
    const timer = timerBar(round.limitMs, finish, seconds);
    stopActive = () => {
      over = true;
      timer.stop();
    };
    top.append(counter, timer.node);
    const ask = el('p', 'brain-ask');
    const board = el('div', 'brain-question');
    const options = el('div', 'brain-options');
    const skip = button('chip brain-skip', tr('skip'), () => choose(null));
    wrap.append(top, ask, board, options, skip);
    function show() {
      const item = items[index];
      counter.textContent = tr('question', { n: index + 1, total: items.length });
      fillQuestion(item, item.kind || game, { ask, board, options }, choose);
    }
    function choose(choice) {
      if (locked || over) return;
      locked = true;
      answers.push(choice);
      const picked = choice === null ? null : options.children[choice];
      picked?.classList.add('picked');
      setTimeout(() => {
        if (over) return;
        locked = false;
        index += 1;
        if (index >= items.length) {
          timer.stop();
          finish();
        } else show();
      }, picked ? 160 : 0);
    }
    show();
    return wrap;
  }

  // Tính nhẩm / màu mực / so nhanh / tìm hình lạ: càng nhiều câu đúng trong thời gian càng tốt; đúng / sai báo ngay
  // (trang tự biết đáp án phép tính, màu mực, hình lạ vì phải vẽ ra; server chấm lại).
  function speedPlay(game, round) {
    const { items } = round.problem;
    const colors = round.problem.colors || [];
    const answers = [];
    let index = 0;
    let right = 0;
    let wrong = 0;
    let over = false;
    const wrap = el('div', 'brain-play');
    const top = el('div', 'brain-play-top');
    const counter = el('b', 'brain-counter');
    const finish = () => {
      if (over) return;
      over = true;
      submit(game, round, answers);
    };
    const timer = timerBar(round.limitMs, finish, seconds);
    stopActive = () => {
      over = true;
      timer.stop();
    };
    top.append(counter, timer.node);
    const ask = el('p', 'brain-ask', ['stroop', 'compare', 'search'].includes(game) ? tr(`${game}.ask`) : '');
    const prompt = el('div', `brain-prompt ${game}`);
    const options = el('div', `brain-options ${game}`);
    // So nhanh / tìm hình lạ chạm thẳng vào hai vế / bảng hình nên không có ô đề riêng; khung chớp đúng / sai là bảng.
    const board = game === 'compare' || game === 'search';
    const flash = board ? options : prompt;
    wrap.append(top, ask, ...(board ? [] : [prompt]), options);
    if (game === 'stroop') {
      options.append(...colors.map((color, choice) => {
        const pickButton = button('brain-option color', undefined, () => choose(choice));
        const dot = el('i');
        dot.style.background = INK[color];
        pickButton.append(dot, el('span', '', tr(`pick.${color}`)));
        return pickButton;
      }));
    }
    function show() {
      counter.textContent = tr('speed.count', { right, wrong });
      const item = items[index];
      if (game === 'math') {
        prompt.textContent = item.text;
        options.replaceChildren(...item.options.map((value, choice) => button('brain-option number', String(value), () => choose(choice))));
      } else if (game === 'compare') {
        const side = (text, choice) => {
          const node = button('brain-option compare-side', undefined, () => choose(choice));
          node.append(el('span', '', text));
          return node;
        };
        const equal = button('brain-option compare-equal', '=', () => choose(1));
        equal.setAttribute('aria-label', tr('compare.equal'));
        options.replaceChildren(side(item.left, 0), equal, side(item.right, 2));
      } else if (game === 'search') {
        options.style.setProperty('--n', String(item.size));
        options.replaceChildren(...Array.from({ length: item.size * item.size }, (_, cell) => {
          const node = button('brain-option search-cell', undefined, () => choose(cell));
          node.append(searchGlyph(item, cell === item.odd));
          return node;
        }));
      } else {
        // Câu khó đổi luật bất ngờ: 🖌 chọn màu mực, 🔤 chọn theo chữ.
        ask.textContent = tr(item.mode === 'word' ? 'stroop.cueWord' : 'stroop.cueInk');
        ask.classList.toggle('brain-cue-word', item.mode === 'word');
        prompt.textContent = tr(`color.${colors[item.word]}`);
        prompt.style.color = INK[colors[item.ink]];
      }
    }
    function choose(choice) {
      if (over) return;
      const item = items[index];
      answers.push(choice);
      const ok = game === 'math' ? item.options[choice] === mathValue(item.text)
        : game === 'compare' ? choice === compareAnswer(item)
          : game === 'search' ? choice === item.odd
            : choice === (item.mode === 'word' ? item.word : item.ink);
      if (ok) right += 1;
      else wrong += 1;
      flash.classList.remove('good', 'bad');
      void flash.offsetWidth;
      flash.classList.add(ok ? 'good' : 'bad');
      index += 1;
      if (index >= items.length) {
        timer.stop();
        finish();
      } else show();
    }
    show();
    return wrap;
  }

  // Nhớ tiếng chuông: xem → gõ lại; đúng cả lượt thì dài thêm một tiếng, sai là dừng. Lượt có trong problem.reverse
  // (chuỗi 5, 7, 9… tiếng) phải gõ ngược; gửi server đúng thứ tự đã gõ của lượt dài nhất.
  function bellsPlay(round) {
    const { sequence } = round.problem;
    const reverse = new Set(round.problem.reverse || []);
    const order = (length) => (reverse.has(length) ? sequence.slice(0, length).reverse() : sequence.slice(0, length));
    let level = round.problem.start;
    let reached = 0;
    let input = 0;
    let phase = 'watch';
    const timers = new Set();
    const later = (ms, run) => {
      const id = setTimeout(() => {
        timers.delete(id);
        run();
      }, ms);
      timers.add(id);
    };
    stopActive = () => {
      for (const id of timers) clearTimeout(id);
      timers.clear();
      phase = 'stopped';
    };
    const wrap = el('div', 'brain-play');
    const top = el('div', 'brain-play-top');
    const counter = el('b', 'brain-counter');
    const status = el('p', 'brain-ask');
    top.append(counter);
    const pads = el('div', 'brain-pads');
    const padButtons = INSTRUMENTS.map((icon, index) => {
      const pad = button('brain-pad', undefined, () => tap(index));
      pad.dataset.pad = String(index);
      pad.append(el('span', 'brain-pad-icon', icon), el('small', '', tr(`inst.${index}`)));
      pads.append(pad);
      return pad;
    });
    wrap.append(top, status, pads);
    const flash = (index) => {
      const pad = padButtons[index];
      pad.classList.add('lit');
      sounds.play(index);
      later(380, () => pad.classList.remove('lit'));
    };
    const finish = () => submit('bells', round, reached ? order(reached) : []);
    function watch() {
      phase = 'watch';
      input = 0;
      counter.textContent = `${level}/${sequence.length}`;
      status.textContent = tr(reverse.has(level) ? 'bells.watchReverse' : 'bells.watch');
      status.classList.toggle('brain-cue-word', reverse.has(level));
      pads.classList.add('locked');
      for (let step = 0; step < level; step += 1) later(650 + step * 640, () => flash(sequence[step]));
      later(650 + level * 640, () => {
        phase = 'input';
        pads.classList.remove('locked');
        status.textContent = tr(reverse.has(level) ? 'bells.turnReverse' : 'bells.turn', { n: level });
        status.classList.toggle('brain-cue-word', reverse.has(level));
      });
    }
    function tap(index) {
      if (phase !== 'input') return;
      flash(index);
      if (order(level)[input] !== index) {
        phase = 'over';
        status.textContent = tr('bells.wrong');
        padButtons[index].classList.add('miss');
        later(1_000, finish);
        return;
      }
      input += 1;
      if (input < level) return;
      reached = level;
      phase = 'wait';
      status.textContent = tr('bells.ok');
      if (level >= sequence.length) {
        later(800, finish);
        return;
      }
      level += 1;
      later(900, watch);
    }
    watch();
    return wrap;
  }

  // Nhớ ô sáng: các ô sáng lên rồi tắt, chạm lại đúng các ô đó (thứ tự tùy ý). Chạm sai một ô là hỏng lượt (mất một
  // mạng), hiện những ô còn thiếu rồi sang lượt kế; hết mạng hoặc hết lượt thì nộp các ô đã chạm của từng lượt.
  function gridPlay(round) {
    const { rounds, lives } = round.problem;
    const results = [];
    let index = 0;
    let left = lives;
    let phase = 'watch';
    let taps = [];
    let lit = new Set();
    let cells = [];
    const timers = new Set();
    const later = (ms, run) => {
      const id = setTimeout(() => {
        timers.delete(id);
        run();
      }, ms);
      timers.add(id);
    };
    stopActive = () => {
      for (const id of timers) clearTimeout(id);
      timers.clear();
      phase = 'stopped';
    };
    const wrap = el('div', 'brain-play');
    const top = el('div', 'brain-play-top');
    const counter = el('b', 'brain-counter');
    const hearts = el('span', 'brain-lives');
    top.append(counter, hearts);
    const status = el('p', 'brain-ask');
    const board = el('div', 'brain-memgrid');
    wrap.append(top, status, board);
    const showLives = () => {
      hearts.textContent = '♥'.repeat(left) + '♡'.repeat(Math.max(0, lives - left));
    };
    const finish = () => submit('grid', round, results);
    function watch() {
      phase = 'watch';
      taps = [];
      const { size, cells: shown } = rounds[index];
      lit = new Set(shown);
      counter.textContent = `${index + 1}/${rounds.length}`;
      showLives();
      status.textContent = tr('grid.watch', { n: shown.length });
      board.style.setProperty('--n', String(size));
      board.classList.add('locked');
      cells = Array.from({ length: size * size }, (_, cell) => {
        const node = button('brain-mem', undefined, () => tap(cell));
        node.dataset.cell = String(cell);
        return node;
      });
      board.replaceChildren(...cells);
      later(500, () => shown.forEach((cell) => cells[cell].classList.add('lit')));
      later(500 + 1_100 + shown.length * 130, () => {
        shown.forEach((cell) => cells[cell].classList.remove('lit'));
        phase = 'input';
        board.classList.remove('locked');
        status.textContent = tr('grid.turn', { n: shown.length });
      });
    }
    function tap(cell) {
      if (phase !== 'input' || taps.includes(cell)) return;
      taps.push(cell);
      if (lit.has(cell)) {
        cells[cell].classList.add('found');
        if (taps.length < lit.size) return;
        results.push([...taps]);
        phase = 'wait';
        status.textContent = tr('grid.ok');
        later(800, next);
        return;
      }
      cells[cell].classList.add('miss');
      for (const other of lit) if (!taps.includes(other)) cells[other].classList.add('missed');
      results.push([...taps]);
      left -= 1;
      phase = 'wait';
      showLives();
      status.textContent = tr(left > 0 ? 'grid.wrong' : 'grid.over');
      later(1_500, left > 0 ? next : finish);
    }
    function next() {
      index += 1;
      if (index >= rounds.length) finish();
      else watch();
    }
    watch();
    return wrap;
  }

  // Sudoku: 3 bàn lần lượt; chạm ô trống rồi chạm số (máy tính gõ được số / Backspace). Số trùng hàng / cột / ô khung hiện
  // đỏ; điền đủ mà không trùng là xong bàn (bài chỉ có một lời giải) thì sang bàn kế. Hết giờ hoặc bấm Nộp bài thì nộp
  // cả 3 bàn như đang có.
  function sudokuPlay(round) {
    const { puzzles } = round.problem;
    const entries = puzzles.map((puzzle) => [...puzzle.cells]);
    let index = 0;
    let selected = -1;
    let over = false;
    let locked = false;
    let advanceTimer = 0;
    const wrap = el('div', 'brain-play');
    const top = el('div', 'brain-play-top');
    const counter = el('b', 'brain-counter');
    const finish = () => {
      if (over) return;
      over = true;
      submit('sudoku', round, entries);
    };
    const timer = timerBar(round.limitMs, finish, seconds);
    const onKey = (event) => {
      if (over || sheet.hidden) return;
      const value = Number(event.key);
      if (Number.isInteger(value) && value >= 1 && value <= puzzles[index].size) put(value);
      else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') put(0);
      else return;
      event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    stopActive = () => {
      over = true;
      timer.stop();
      clearTimeout(advanceTimer);
      document.removeEventListener('keydown', onKey);
    };
    top.append(counter, timer.node);
    const status = el('p', 'brain-ask');
    const board = el('div', 'brain-sudoku');
    const pad = el('div', 'brain-sudoku-pad');
    const nextButton = button('chip brain-skip', '', () => advance());
    wrap.append(top, status, board, pad, nextButton);
    let cells = [];
    const peers = (a, b) => {
      const { size, rows, cols } = puzzles[index];
      const [ra, ca, rb, cb] = [Math.floor(a / size), a % size, Math.floor(b / size), b % size];
      return ra === rb || ca === cb || (Math.floor(ra / rows) === Math.floor(rb / rows) && Math.floor(ca / cols) === Math.floor(cb / cols));
    };
    function clashes() {
      const values = entries[index];
      const bad = new Set();
      for (let a = 0; a < values.length; a += 1) {
        if (!values[a]) continue;
        for (let b = a + 1; b < values.length; b += 1) {
          if (values[a] === values[b] && peers(a, b)) {
            bad.add(a);
            bad.add(b);
          }
        }
      }
      return bad;
    }
    function paint() {
      const values = entries[index];
      const given = puzzles[index].cells;
      const bad = clashes();
      cells.forEach((node, cell) => {
        if (!given[cell]) node.textContent = values[cell] ? String(values[cell]) : '';
        node.classList.toggle('selected', cell === selected);
        node.classList.toggle('conflict', bad.has(cell));
        node.classList.toggle('same', Boolean(values[cell]) && selected >= 0 && cell !== selected && values[selected] === values[cell]);
      });
    }
    function show() {
      const { size, rows, cols, cells: given } = puzzles[index];
      locked = false;
      selected = given.findIndex((value) => !value);
      counter.textContent = tr('sudoku.count', { n: index + 1, total: puzzles.length });
      status.textContent = tr('sudoku.ask', { n: size });
      board.classList.remove('solved');
      board.style.setProperty('--n', String(size));
      cells = given.map((value, cell) => {
        const node = button(value ? 'brain-sd given' : 'brain-sd', value ? String(value) : '', value ? undefined : () => {
          selected = cell;
          paint();
        });
        const [row, col] = [Math.floor(cell / size), cell % size];
        if ((col + 1) % cols === 0 && col < size - 1) node.classList.add('edge-r');
        if ((row + 1) % rows === 0 && row < size - 1) node.classList.add('edge-b');
        return node;
      });
      board.replaceChildren(...cells);
      const keys = Array.from({ length: size }, (_, value) => button('brain-sd-key', String(value + 1), () => put(value + 1)));
      const erase = button('brain-sd-key erase', '⌫', () => put(0));
      erase.setAttribute('aria-label', tr('sudoku.erase'));
      pad.replaceChildren(...keys, erase);
      nextButton.textContent = index < puzzles.length - 1 ? tr('sudoku.next') : tr('iq.submit');
      paint();
    }
    function put(value) {
      if (over || locked || selected < 0 || puzzles[index].cells[selected]) return;
      entries[index][selected] = value;
      paint();
      if (entries[index].every(Boolean) && !clashes().size) {
        locked = true;
        status.textContent = tr('sudoku.solved');
        board.classList.add('solved');
        advanceTimer = setTimeout(advance, 900);
      }
    }
    function advance() {
      if (over) return;
      clearTimeout(advanceTimer);
      if (index >= puzzles.length - 1) {
        timer.stop();
        finish();
        return;
      }
      index += 1;
      show();
    }
    show();
    return wrap;
  }

  // ---- Kết quả ----
  // Dải chấm ✓ / ✗ / – cho từng câu (ma trận, dãy số, test).
  function reviewDots(answers, solution) {
    const row = el('div', 'brain-dots');
    solution.forEach((answer, index) => {
      const given = answers[index];
      const state = given === undefined || given === null ? 'skip' : given === answer ? 'good' : 'bad';
      row.append(el('i', state, state === 'good' ? '✓' : state === 'bad' ? '✗' : '–'));
    });
    return row;
  }

  function resultPage({ game, answers, result }) {
    const parts = [];
    const badge = result.points >= 90 ? '🏆' : result.points >= 60 ? '🌟' : result.points >= 30 ? '👍' : '🌱';
    const hero = el('div', 'brain-hero');
    hero.append(el('span', 'brain-hero-icon', badge), el('b', 'brain-big', tr('result.points', { points: result.points })), el('small', '', tr(`game.${game}`)));
    parts.push(hero);
    // So với người chơi "hôm nay": bỏ khi bài được tính cho hôm qua (bắt đầu trước giờ đổi đề) và khi luyện thêm.
    if (!result.pastDay && !result.extra) parts.push(note(result.percent === null ? tr('result.first') : tr('result.percent', { n: result.percent }), 'brain-percent'));
    // Thành viên giữ điểm cao nhất trong ngày: lần đầu / kỷ lục mới thì lưu, thấp hơn thì nhắc điểm đang giữ.
    const best = Number.isInteger(result.best) ? result.best : result.today?.[game];
    const record = result.saved && Number.isInteger(result.previous);
    // Đề bắt đầu trước giờ đổi đề, nộp sau đó (pastDay): điểm tính cho ngày của đề.
    const saveNote = result.extra ? tr('result.extra') : !account() || result.practice ? tr('result.guest')
      : result.pastDay ? (result.saved ? tr('result.pastDay') : tr('result.pastDayKept', { points: best }))
        : record ? tr('result.record', { previous: result.previous })
          : !result.saved && best !== undefined ? tr('result.kept', { points: best }) : tr('result.saved');
    parts.push(note(saveNote, record && !result.pastDay ? 'brain-done' : 'brain-small'));
    if (game === 'bells') parts.push(note(tr('result.bells', { n: result.correct })));
    else if (game === 'grid') parts.push(note(tr('result.grid', { n: result.correct, total: result.total, cells: result.cells ?? result.points })));
    else if (game === 'sudoku') parts.push(note(tr('result.sudoku', { right: result.correct, total: result.total, solved: result.solved ?? 0 })));
    else if (SPEED_GAMES.includes(game)) parts.push(note(tr('result.speed', { right: result.correct, wrong: result.wrong })));
    else {
      parts.push(note(tr('result.quiz', { right: result.correct, total: result.solution.length })));
      parts.push(reviewDots(answers, result.solution));
    }
    const next = nextGame();
    const actions = el('div', 'brain-actions');
    // Chơi lại (đề mới) để nâng điểm cao nhất hôm nay.
    const replay = button('chip', tr('result.again'), () => start(game));
    if (next) {
      actions.append(button('brain-start', tr('result.next'), () => {
        screen = { type: 'howto', game: next };
        render();
      }));
    } else {
      parts.push(note(tr('result.allDone'), 'brain-done'));
      actions.append(button('brain-share', tr('daily.share'), () => share('daily')));
    }
    actions.append(replay, button('chip', tr('result.list'), () => {
      screen = null;
      tab = 'daily';
      render();
    }));
    parts.push(actions);
    return parts;
  }

  function iqResultPage({ answers, result }) {
    const parts = [];
    const hero = el('div', 'brain-hero iq');
    hero.append(el('small', '', tr('iq.index')), el('b', 'brain-iq', String(result.index)), el('span', '', tr('iq.correct', { n: result.correct, total: result.total })));
    parts.push(hero);
    parts.push(note(result.percent === null ? tr('iq.calibrating') : tr('iq.percent', { n: result.percent }), 'brain-percent'));
    const bars = el('div', 'brain-bars');
    const bar = (label, value, max, text) => {
      const row = el('div', 'brain-bar');
      const track = el('span', 'brain-bar-track');
      const fill = el('i');
      fill.style.width = `${Math.round((value / max) * 100)}%`;
      track.append(fill);
      row.append(el('span', '', label), track, el('b', '', text));
      return row;
    };
    // Số câu đúng / số câu của từng loại; thanh thời gian = phần thời gian còn dư.
    const { seconds: spent } = result.strengths;
    const limit = Math.round((screen.round?.limitMs || 1_200_000) / 1000);
    const totals = kindTotals(screen.round);
    bars.append(
      ...IQ_KINDS.filter((kind) => totals[kind]).map((kind) => bar(tr(`iq.${kind}`), result.strengths[kind] || 0, totals[kind], `${result.strengths[kind] || 0}/${totals[kind]}`)),
      bar(tr('iq.time'), Math.max(0, limit - spent), limit, tr('iq.minutes', { m: Math.floor(spent / 60), s: spent % 60 })),
    );
    parts.push(bars, reviewDots(answers, result.solution));
    if (result.best) parts.push(el('p', 'brain-best', tr('iq.best', { n: result.best })));
    if (!account()) parts.push(signInRow(tr('iq.signIn')));
    parts.push(note(tr('iq.disclaimer'), 'brain-small'));
    const actions = el('div', 'brain-actions');
    actions.append(button('brain-share', tr('share'), () => share('iq', result)), button('chip', tr('iq.retry'), () => {
      screen = null;
      tab = 'iq';
      render();
    }));
    parts.push(actions);
    return parts;
  }

  // ---- Ảnh kết quả 9:16 để đăng TikTok / Zalo: vẽ trên canvas ở máy, không gửi đi đâu ----
  async function share(kind, result) {
    try {
      await document.fonts?.ready;
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;
      const g = canvas.getContext('2d');
      const bg = g.createLinearGradient(0, 0, 0, 1920);
      bg.addColorStop(0, '#2c1a42');
      bg.addColorStop(0.55, '#170d20');
      bg.addColorStop(1, '#0d0604');
      g.fillStyle = bg;
      g.fillRect(0, 0, 1080, 1920);
      const glow = g.createRadialGradient(540, 760, 40, 540, 760, 620);
      glow.addColorStop(0, 'rgba(236, 188, 76, .35)');
      glow.addColorStop(1, 'rgba(236, 188, 76, 0)');
      g.fillStyle = glow;
      g.fillRect(0, 0, 1080, 1920);
      g.textAlign = 'center';
      const serif = '"Noto Serif", Georgia, serif';
      const sans = '"Be Vietnam Pro", system-ui, sans-serif';
      const logo = await loadImage('/promo-logo.webp').catch(() => null);
      if (logo) {
        g.save();
        g.beginPath();
        g.arc(540, 220, 95, 0, Math.PI * 2);
        g.clip();
        g.drawImage(logo, 445, 125, 190, 190);
        g.restore();
      }
      g.fillStyle = '#ecbc4c';
      g.font = `600 52px ${serif}`;
      g.fillText('LotusGather', 540, 380);
      g.fillStyle = '#f3e6cc';
      const name = String(displayName() || '').slice(0, 30);
      if (kind === 'iq') {
        g.font = `600 70px ${sans}`;
        g.fillText(`🧠 ${tr('card.iq')}`, 540, 520);
        g.font = `600 44px ${sans}`;
        g.fillStyle = '#cdbb9b';
        g.fillText(tr('iq.index'), 540, 620);
        g.fillStyle = '#ffd877';
        g.font = `700 320px ${serif}`;
        g.fillText(String(result.index), 540, 930);
        g.fillStyle = '#f3e6cc';
        g.font = `500 50px ${sans}`;
        g.fillText(tr('iq.correct', { n: result.correct, total: result.total }), 540, 1030);
        if (result.percent !== null) g.fillText(tr('iq.percent', { n: result.percent }), 540, 1100);
        // 10 loại câu: hai cột (loại hình bên trái, loại số / chữ bên phải), mỗi thanh đúng / số câu của loại đó.
        const totals = kindTotals(screen?.round);
        const bars = IQ_KINDS.filter((kind) => totals[kind]).map((kind) => [tr(`iq.${kind}`), result.strengths[kind] || 0, totals[kind]]);
        const rows = Math.ceil(bars.length / 2);
        bars.forEach(([label, value, total], index) => {
          const x = index < rows ? 110 : 580;
          const y = 1180 + (index % rows) * 78;
          g.textAlign = 'left';
          g.font = `500 34px ${sans}`;
          g.fillStyle = '#cdbb9b';
          g.fillText(label, x, y);
          g.textAlign = 'right';
          g.fillStyle = '#f3e6cc';
          g.fillText(`${value}/${total}`, x + 390, y);
          g.fillStyle = 'rgba(255,255,255,.12)';
          g.fillRect(x, y + 14, 390, 12);
          g.fillStyle = '#ecbc4c';
          g.fillRect(x, y + 14, 390 * (value / total), 12);
        });
        g.textAlign = 'center';
      } else {
        const scores = todayScores();
        const games = todayGames();
        const total = games.reduce((sum, game) => sum + (scores[game] || 0), 0);
        g.font = `600 70px ${sans}`;
        g.fillText(`🧠 ${tr('card.daily')}`, 540, 520);
        g.font = `500 44px ${sans}`;
        g.fillStyle = '#cdbb9b';
        g.fillText(new Date().toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' }), 540, 600);
        g.fillStyle = '#ffd877';
        g.font = `700 260px ${serif}`;
        g.fillText(String(total), 540, 860);
        g.font = `600 64px ${sans}`;
        g.fillStyle = '#f3e6cc';
        g.fillText('/ 500', 540, 950);
        if (view?.me?.streak) g.fillText(tr('daily.streak', { n: view.me.streak }), 540, 1040);
        games.forEach((game, index) => {
          const y = 1140 + index * 92;
          const value = scores[game] || 0;
          g.textAlign = 'left';
          g.font = `500 38px ${sans}`;
          g.fillStyle = '#cdbb9b';
          g.fillText(`${ICONS[game]} ${tr(`game.${game}`)}`, 150, y);
          g.textAlign = 'right';
          g.fillStyle = '#f3e6cc';
          g.fillText(String(value), 930, y);
          g.fillStyle = 'rgba(255,255,255,.12)';
          g.fillRect(150, y + 18, 780, 16);
          g.fillStyle = '#ecbc4c';
          g.fillRect(150, y + 18, 780 * (value / 100), 16);
        });
        g.textAlign = 'center';
      }
      if (name) {
        g.font = `600 48px ${sans}`;
        g.fillStyle = '#f3e6cc';
        g.fillText(name, 540, 1640);
      }
      g.font = `500 42px ${sans}`;
      g.fillStyle = '#cdbb9b';
      g.fillText(tr('card.free'), 540, 1730);
      g.font = `700 60px ${sans}`;
      g.fillStyle = '#ecbc4c';
      g.fillText('lotusgather.online', 540, 1810);
      if (kind === 'iq') {
        g.font = `400 26px ${sans}`;
        g.fillStyle = 'rgba(243, 230, 204, .55)';
        // Lời ghi chú "cho vui" xuống dòng theo bề ngang ảnh.
        const words = tr('iq.disclaimer').split(' ');
        const lines = [''];
        for (const word of words) {
          const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
          if (g.measureText(next).width > 940 && lines.at(-1)) lines.push(word);
          else lines[lines.length - 1] = next;
        }
        lines.slice(0, 3).forEach((line, index) => g.fillText(line, 540, 1862 + index * 34 - (Math.min(3, lines.length) - 1) * 17));
      }
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('canvas');
      const file = new File([blob], kind === 'iq' ? 'lotusgather-iq.png' : 'lotusgather-tri-tue.png', { type: 'image/png' });
      showCard(blob, file, tr(kind === 'iq' ? 'card.iq' : 'card.daily'));
    } catch {
      showToast(tr('error'));
    }
  }

  // Xem trước ảnh: nút Lưu ảnh (tải về), Chia sẻ (bảng chia sẻ của máy, khi trình duyệt cho gửi file), trên điện thoại
  // nhấn giữ ảnh cũng lưu được. Không tự mở bảng chia sẻ: máy tính thường không có mục lưu ảnh trong đó.
  let card = null;
  function closeCard() {
    if (!card) return;
    URL.revokeObjectURL(card.url);
    card.node.remove();
    card = null;
  }
  function showCard(blob, file, title) {
    closeCard();
    const url = URL.createObjectURL(blob);
    const node = el('div', 'brain-card');
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-label', title);
    const image = Object.assign(document.createElement('img'), { src: url, alt: title });
    const actions = el('div', 'brain-actions');
    const save = Object.assign(el('a', 'brain-share', tr('card.save')), { href: url, download: file.name });
    actions.append(save);
    if (navigator.canShare?.({ files: [file] })) actions.append(button('brain-start', tr('card.share'), () => navigator.share({ files: [file], title }).catch(() => {})));
    actions.append(button('chip', tr('close'), closeCard));
    node.append(image, note(tr('card.hint'), 'brain-small'), actions);
    node.addEventListener('click', (event) => { if (event.target === node) closeCard(); });
    stage.append(node);
    card = { node, url };
  }

  // ---- Đấu trí 1–1 ----
  // Máy realtime làm trọng tài (challenge.state game 'brain'); đề lấy bằng mã đề riêng (state.duel.roundId) qua API,
  // nộp bài qua API rồi báo phòng challenge.check. duel: { challengeId, state, rival, rivalId, side, problem, mine }.
  let duel = null;
  const clockText = (ms) => {
    const total = Math.round((ms || 0) / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  };
  const rivalSide = () => (duel.side === 'from' ? 'to' : 'from');
  const send = (message) => sendRoom({ ...message, challengeId: duel.challengeId });

  function duelLine() {
    const line = el('p', 'brain-duel-line');
    line.dataset.duelLine = '1';
    fillDuelLine(line);
    return line;
  }
  function fillDuelLine(line) {
    const done = duel?.state.answered?.[rivalSide()];
    line.textContent = done ? tr('duel.rivalDone', { name: duel.rival }) : tr('duel.rivalWorking', { name: duel.rival });
    line.classList.toggle('done', Boolean(done));
  }

  function onDuel(state, info) {
    if (duel && duel.challengeId !== state.challengeId && duel.state.status === 'playing') return;
    if (['declined', 'cancelled', 'expired'].includes(state.status)) {
      if (duel?.challengeId !== state.challengeId) return;
      stopActive();
      stopActive = () => {};
      duel = null;
      if (screen?.type === 'play' || screen?.type?.startsWith('duel')) screen = null;
      sheet.hidden = true;
      return;
    }
    if (duel?.challengeId !== state.challengeId) {
      stopActive();
      stopActive = () => {};
      closeCard();
      duel = { challengeId: state.challengeId, problem: null, mine: null, loading: false };
      sheet.hidden = false;
    }
    Object.assign(duel, info, { state });
    if (state.status === 'finished') {
      stopActive();
      stopActive = () => {};
      screen = { type: 'duel-result' };
      render();
      return;
    }
    if (state.duel && !duel.problem && !duel.mine && !duel.loading) loadDuel();
    if (screen?.type === 'play' && screen.game === 'duel') {
      // Đang làm bài: chỉ cập nhật dòng đối thủ, không vẽ lại đề.
      const line = sheet.querySelector('[data-duel-line]');
      if (line) fillDuelLine(line);
      return;
    }
    screen = { type: 'duel-wait' };
    render();
  }

  async function loadDuel() {
    duel.loading = true;
    const current = duel;
    const response = await api('/api/v1/brain/duel', { roundId: current.state.duel.roundId }).catch(() => null);
    current.loading = false;
    if (duel !== current || current.state.status !== 'playing') return;
    if (!response?.ok) {
      showToast(errorText(response?.data?.code));
      cancelDuel();
      return;
    }
    current.problem = response.data;
    const limitMs = Math.max(5_000, response.data.limitMs - response.data.elapsed);
    screen = { type: 'play', game: 'duel', round: { roundId: current.state.duel.roundId, problem: response.data.problem, limitMs } };
    render();
  }

  async function submitDuel(round, answers) {
    const current = duel;
    if (!current) return;
    screen = { type: 'duel-wait' };
    current.submitting = true;
    render();
    const response = await api('/api/v1/brain/answer', { roundId: round.roundId, answers }).catch(() => null);
    current.submitting = false;
    if (response?.ok) current.mine = { ...response.data, answers };
    else {
      showToast(errorText(response?.data?.code));
      current.mine = { correct: 0, total: round.problem.items.length, ms: null, answers, failed: true };
    }
    if (duel === current) {
      send({ type: 'challenge.check' });
      if (screen?.type === 'duel-wait') render();
    }
  }

  function cancelDuel() {
    if (duel && ['pending', 'playing'].includes(duel.state.status)) send({ type: 'challenge.cancel' });
    stopActive();
    stopActive = () => {};
    duel = null;
    screen = null;
    sheet.hidden = true;
  }

  function duelWaitPage() {
    const parts = [];
    const hero = el('div', 'brain-hero');
    if (!duel.mine) {
      hero.append(el('span', 'brain-hero-icon', '🧩'), el('b', '', tr(duel.submitting ? 'submitting' : 'duel.loading')));
      parts.push(hero, note(tr('duel.rules'), 'brain-small'));
    } else {
      hero.append(el('span', 'brain-hero-icon', '⏳'), el('b', '', duel.mine.failed ? tr('duel.notCounted') : tr('duel.yourScore', { n: duel.mine.correct, total: duel.mine.total, time: clockText(duel.mine.ms) })));
      parts.push(hero, duelLine(), note(tr('duel.waitRival', { name: duel.rival }), 'brain-small'));
    }
    return parts;
  }

  function duelResultPage() {
    const { result, winner } = duel.state;
    const me = duel.side;
    const them = rivalSide();
    const outcome = winner === 'draw' ? 'draw' : winner === me ? 'win' : 'lose';
    const parts = [];
    const hero = el('div', `brain-hero duel ${outcome}`);
    hero.append(
      el('span', 'brain-hero-icon', outcome === 'win' ? '🏆' : outcome === 'draw' ? '🤝' : '💪'),
      el('b', 'brain-big', outcome === 'win' ? tr('duel.win') : outcome === 'draw' ? tr('duel.draw') : tr('duel.lose', { name: duel.rival })),
    );
    parts.push(hero);
    const table = el('div', 'brain-duel-table');
    for (const [side, name] of [[me, tr('duel.you')], [them, duel.rival]]) {
      const row = el('div', `brain-duel-row${winner === side ? ' winner' : ''}`);
      row.append(el('span', 'brain-name', name), el('b', '', tr('duel.correct', { n: result[side].correct, total: result.total })), el('small', '', clockText(result[side].ms)));
      table.append(row);
    }
    parts.push(table, note(tr('duel.rules'), 'brain-small'));
    if (duel.mine?.solution) parts.push(reviewDots(duel.mine.answers, duel.mine.solution));
    const actions = el('div', 'brain-actions');
    const rivalId = duel.rivalId;
    actions.append(
      button('brain-start', tr('duel.again'), () => {
        duel = null;
        screen = null;
        sheet.hidden = true;
        sendRoom({ type: 'challenge.send', targetId: rivalId, game: 'brain' });
      }),
      button('chip', tr('close'), () => {
        duel = null;
        close();
      }),
    );
    parts.push(actions);
    return parts;
  }

  // ---- Đố vui nhiều người (quiz.state của phòng; máy realtime điều khiển ván, giữ đáp án) ----
  let quiz = null;
  // Lựa chọn của mình ở câu đang hỏi { round, index, choice } (server không gửi lại lựa chọn của ai).
  let quizPick = null;
  let quizKey = '';
  let quizNotified = 0;
  let quizClock = { key: '', start: 0 };
  let quizFrame = 0;
  const quizMe = () => quiz?.players.find((player) => player.id === selfId()) || null;
  const quizQueued = () => Boolean(quiz?.lobby.some((person) => person.id === selfId()));
  const quizChoice = () => (quizPick && quiz && quizPick.round === quiz.round && quizPick.index === quiz.index ? quizPick.choice : null);

  function onQuiz(message) {
    const before = quiz;
    quiz = message;
    const mine = quizMe();
    // Một ván sắp bắt đầu mà mình chưa tham gia: nhắc một lần (khi bảng đang đóng).
    if (message.phase === 'lobby' && message.endsAt && !quizQueued() && quizNotified !== message.endsAt) {
      quizNotified = message.endsAt;
      if (sheet.hidden) showToast(tr('quiz.toast'));
    }
    // Mình đang chơi mà sang câu mới: bảng đang đóng thì mở thẳng thẻ Đố vui; đang ở thẻ khác (không chơi trò khác) thì chuyển.
    const fresh = message.phase === 'question' && (!before || before.phase !== 'question' || before.index !== message.index || before.round !== message.round);
    if (mine?.alive && fresh) {
      if (sheet.hidden && !duel) {
        tab = 'quiz';
        screen = null;
        sheet.hidden = false;
        load();
      } else if (!screen && tab !== 'quiz') tab = 'quiz';
    }
    if (!sheet.hidden && !screen && tab === 'quiz') renderQuizInPlace();
  }

  // Đang hỏi cùng một câu: chỉ cập nhật dòng "còn / đã trả lời", không vẽ lại đề.
  function renderQuizInPlace() {
    const key = quiz ? [quiz.phase, quiz.round, quiz.index ?? '', quiz.phase === 'question' ? '' : `${quiz.lobby.length}:${quiz.players.length}:${quiz.endsAt || 0}`].join(':') : '';
    if (key === quizKey && quiz?.phase === 'question') {
      const status = sheet.querySelector('[data-quiz-status]');
      if (status) {
        fillQuizStatus(status);
        return;
      }
    }
    quizKey = key;
    render();
  }

  function fillQuizStatus(node) {
    const alive = quiz.players.filter((player) => player.alive);
    node.textContent = tr('quiz.status', { alive: alive.length, answered: alive.filter((player) => player.answered).length });
  }

  // Đồng hồ theo giờ server tới quiz.endsAt; text: lobby "bắt đầu sau…", câu hỏi: thanh + số giây.
  function quizCountdown(node, format) {
    const key = [quiz.phase, quiz.round, quiz.index ?? ''].join(':');
    if (quizClock.key !== key) quizClock = { key, start: serverNow() };
    const end = quiz.endsAt || serverNow();
    cancelAnimationFrame(quizFrame);
    const tick = () => {
      if (!node.isConnected) return;
      const left = Math.max(0, end - serverNow());
      format(left, Math.max(1, end - quizClock.start));
      if (left > 0) quizFrame = requestAnimationFrame(tick);
    };
    quizFrame = requestAnimationFrame(tick);
    format(Math.max(0, end - serverNow()), Math.max(1, end - quizClock.start));
  }

  function quizPage() {
    const parts = [];
    const join = (label) => button('brain-start', label, () => sendRoom({ type: 'quiz.join' }));
    // Thành viên: số ván thắng 7 ngày qua (Bảng vàng Đố vui).
    const record = view?.me?.quiz?.plays ? note(tr('quiz.myWins', { n: view.me.quiz.wins, plays: view.me.quiz.plays }), 'brain-best') : null;
    if (!quiz || quiz.phase === 'idle') {
      parts.push(note(tr('quiz.intro')), note(tr('quiz.rules'), 'brain-small'), join(tr('quiz.join')));
      if (record) parts.push(record);
      return parts;
    }
    const mine = quizMe();
    const queued = quizQueued();
    if (quiz.phase === 'lobby') {
      const loading = quiz.players.length > 0;
      parts.push(note(tr('quiz.rules'), 'brain-small'));
      const status = el('p', 'brain-percent');
      if (loading) status.textContent = tr('quiz.loading');
      else if (quiz.endsAt) quizCountdown(status, (left) => { status.textContent = tr('quiz.starts', { s: Math.ceil(left / 1000) }); });
      else status.textContent = tr('quiz.needMore');
      parts.push(status);
      const people = loading ? quiz.players : quiz.lobby;
      if (people.length) {
        const list = el('div', 'brain-quiz-people');
        for (const person of people) list.append(el('span', person.id === selfId() ? 'me' : '', person.displayName));
        parts.push(list);
      }
      if (!loading) parts.push(queued ? button('chip', tr('quiz.leave'), () => sendRoom({ type: 'quiz.leave' })) : join(tr('quiz.join')));
      return parts;
    }
    if (quiz.phase === 'question' || quiz.phase === 'reveal') {
      const top = el('div', 'brain-play-top');
      const timer = el('div', 'brain-timer');
      const fill = el('i');
      const label = el('b');
      timer.append(fill, label);
      if (quiz.phase === 'question') {
        quizCountdown(timer, (left, total) => {
          fill.style.width = `${(left / total) * 100}%`;
          label.textContent = seconds(left);
          timer.classList.toggle('low', left < 5_000);
        });
      } else {
        fill.style.width = '0%';
        label.textContent = tr('quiz.answerIs');
      }
      top.append(el('b', 'brain-counter', tr('question', { n: quiz.index + 1, total: quiz.total })), timer);
      const status = el('p', 'brain-duel-line');
      status.dataset.quizStatus = '1';
      fillQuizStatus(status);
      parts.push(top, status);
      const ask = el('p', 'brain-ask');
      const board = el('div', 'brain-question');
      const options = el('div');
      const myChoice = quizChoice();
      const canPick = quiz.phase === 'question' && mine?.alive && myChoice === null;
      fillQuestion(quiz.question, quiz.question.kind, { ask, board, options }, (choice) => {
        if (quiz.phase !== 'question' || !quizMe()?.alive || quizChoice() !== null) return;
        quizPick = { round: quiz.round, index: quiz.index, choice };
        sendRoom({ type: 'quiz.answer', index: quiz.index, choice });
        render();
      });
      [...options.children].forEach((node, choice) => {
        if (choice === myChoice) node.classList.add('picked');
        if (quiz.phase === 'reveal' && choice === quiz.answer) node.classList.add('correct');
        if (quiz.phase === 'reveal' && choice === myChoice && choice !== quiz.answer) node.classList.add('wrong');
        if (!canPick) node.disabled = true;
      });
      parts.push(ask, board, options);
      let line = '';
      if (!mine) line = tr('quiz.watching');
      else if (quiz.phase === 'question') line = !mine.alive ? tr('quiz.out') : myChoice !== null ? tr('quiz.picked') : '';
      else if (quiz.allWrong) line = tr('quiz.allWrong');
      else line = quiz.eliminated.includes(selfId()) ? tr('quiz.youOut') : mine.alive ? tr('quiz.youRight') : tr('quiz.out');
      if (line) parts.push(note(line, 'brain-percent'));
      if (quiz.phase === 'reveal' && !quiz.allWrong) parts.push(note(tr('quiz.eliminated', { n: quiz.eliminated.length }), 'brain-small'));
      if (!mine) parts.push(queued ? note(tr('quiz.queued'), 'brain-small') : join(tr('quiz.joinNext')));
      return parts;
    }
    // Kết quả.
    const nameOf = (id) => quiz.players.find((player) => player.id === id)?.displayName || '?';
    const names = quiz.winners.map(nameOf);
    const iWin = quiz.winners.includes(selfId());
    const hero = el('div', 'brain-hero');
    hero.append(
      el('span', 'brain-hero-icon', names.length ? '🏆' : '🌱'),
      el('b', 'brain-big', iWin ? tr(names.length > 1 ? 'quiz.youShare' : 'quiz.youWin', { n: names.length })
        : names.length === 1 ? tr('quiz.winner', { name: names[0] }) : names.length ? tr('quiz.winners', { n: names.length }) : tr('quiz.noWinner')),
    );
    parts.push(hero);
    if (names.length > 1) {
      const list = el('div', 'brain-quiz-people');
      for (const id of quiz.winners) list.append(el('span', id === selfId() ? 'me' : '', nameOf(id)));
      parts.push(list);
    }
    parts.push(queued ? note(tr('quiz.queued'), 'brain-small') : join(tr('quiz.joinNext')));
    return parts;
  }

  // ---- Vẽ ----
  function render() {
    if (sheet.hidden) return;
    const parts = [];
    if (!screen) {
      parts.push(head(`🧠 ${tr('title')}`), tabs());
      if (!view) parts.push(note(failed ? tr('error') : tr('loading')));
      parts.push(...(tab === 'daily' ? dailyPage() : tab === 'iq' ? iqPage() : tab === 'quiz' ? quizPage() : boardPage()));
    } else if (screen.type === 'howto') {
      parts.push(head(tr(`game.${screen.game}`), () => {
        screen = null;
        render();
      }), ...howtoPage(screen.game));
    } else if (screen.type === 'play') {
      const { game, round } = screen;
      const quit = () => {
        stopActive();
        stopActive = () => {};
        screen = game === 'iq' ? null : { type: 'howto', game };
        render();
      };
      if (game === 'duel') {
        parts.push(head(`🧩 ${tr('duel.title')}`, cancelDuel), duelLine());
      } else parts.push(head(game === 'iq' ? tr('card.iq') : tr(`game.${game}`), quit));
      if (round.extra) parts.push(note(tr('extra.badge'), 'brain-small'));
      else if (account() && Number.isInteger(round.previous)) {
        parts.push(note(tr(round.previous >= MAX_POINTS ? 'replay.max' : 'replay.badge', { points: round.previous }), 'brain-small'));
      }
      const play = { bells: bellsPlay, grid: gridPlay, sudoku: sudokuPlay }[game];
      parts.push(play ? play(round) : SPEED_GAMES.includes(game) ? speedPlay(game, round) : quizPlay(game, round));
      if (game === 'iq' || game === 'duel') parts.push(button('chip brain-submit', tr('iq.submit'), () => submit(game, round, [...liveAnswers])));
    } else if (screen.type === 'duel-wait') {
      parts.push(head(`🧩 ${tr('duel.title')}`, cancelDuel), ...duelWaitPage());
    } else if (screen.type === 'duel-result') {
      parts.push(head(`🧩 ${tr('duel.title')}`), ...duelResultPage());
    } else if (screen.type === 'submitting') {
      parts.push(head(tr(screen.game === 'iq' ? 'card.iq' : `game.${screen.game}`)), note(tr('submitting'), 'brain-wait'));
    } else if (screen.type === 'result') {
      const back = () => {
        screen = null;
        render();
      };
      parts.push(head(screen.game === 'iq' ? tr('card.iq') : tr(`game.${screen.game}`), back));
      parts.push(...(screen.game === 'iq' ? iqResultPage(screen) : resultPage(screen)));
    }
    sheet.classList.toggle('playing', screen?.type === 'play');
    sheet.replaceChildren(...parts);
  }

  function close() {
    if (duel && duel.state.status === 'playing') {
      cancelDuel();
      return;
    }
    if (duel?.state.status === 'finished') duel = null;
    stopActive();
    stopActive = () => {};
    closeCard();
    if (screen?.type === 'play' || screen?.type === 'submitting' || screen?.type?.startsWith('duel')) screen = null;
    sheet.hidden = true;
  }

  onLangChange(() => {
    if (screen?.type !== 'play') render();
  });

  return {
    open(name) {
      // Mở thẳng một thẻ (thông báo nhắc Đề hôm nay, video giới thiệu): bỏ màn hướng dẫn trò còn để lại từ lần trước.
      if (name) {
        tab = name;
        if (screen?.type === 'howto') screen = null;
      }
      sheet.hidden = false;
      if (screen?.type === 'result') screen = null;
      render();
      load();
    },
    close,
    // Trận Đấu trí (player-social.js chuyển challenge.state của game 'brain' sang đây).
    duel: onDuel,
    // Đố vui nhiều người (quiz.state của phòng).
    onQuiz,
    // Xin vào ván Đố vui kế tiếp (như nút Tham gia ở thẻ Đố vui).
    joinQuiz: () => sendRoom({ type: 'quiz.join' }),
    get isOpen() { return !sheet.hidden; },
    // Tải lại Đề hôm nay của mình (cũng gọi onDaily); trả dailyStatus() — null với khách / lỗi mạng.
    async checkDaily() {
      if (!account()) {
        onDaily(null);
        return null;
      }
      await load();
      return dailyStatus();
    },
    reminder,
    accountChanged() {
      view = null;
      if (!sheet.hidden) load();
    },
  };
}
