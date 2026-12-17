// Hộp "Quà chào mừng": API tặng WELCOME_GIFT_DAILY_COINS vào mỗi ngày có mở web, tối đa WELCOME_GIFT_DAYS ngày (cột cờ
// coin_wallets.welcome_parts, tặng lúc trang đọc GET /api/v1/garden/me) và kèm welcomeGift { coins, part, days, at } trong
// 24 giờ sau lần tặng. Trang nào đọc ví thì gọi showWelcomeGift(data.welcomeGift); mỗi máy chỉ hiện một lần cho mỗi phần
// (nhớ `at` ở localStorage, bị chặn thì nhớ trong trang). Ngôn ngữ theo <html lang> (chánh điện đổi theo ngôn ngữ đang
// chọn, trang game là tiếng Việt).
const SEEN_KEY = 'welcome-gift-seen';
const TEXT = {
  vi: {
    title: 'Quà chào mừng', amount: '+{n} xu', ok: 'Nhận quà', day: 'Ngày {d}',
    first: 'Cảm ơn bạn đã tham gia LotusGather! {days} ngày đầu, mỗi ngày vào web bạn được tặng {n} xu — tổng cộng {total} xu.',
    again: 'Chào mừng bạn quay lại! Hôm nay là ngày {part}/{days}, bạn nhận thêm {n} xu.',
    next: 'Lần sau vào web (từ ngày mai) nhận tiếp {n} xu.',
    last: 'Bạn đã nhận đủ {total} xu quà chào mừng. Chúc bạn chơi vui!',
    note: 'Xu là xu ảo trong web, không đổi ra tiền thật.',
  },
  en: {
    title: 'Welcome gift', amount: '+{n} coins', ok: 'Claim gift', day: 'Day {d}',
    first: 'Thanks for joining LotusGather! For your first {days} days, you get {n} coins each day you visit — {total} coins in all.',
    again: 'Welcome back! This is day {part}/{days}: here are {n} more coins.',
    next: 'Come back from tomorrow for another {n} coins.',
    last: 'You’ve collected all {total} welcome coins. Have fun!',
    note: 'Coins are virtual and can’t be exchanged for real money.',
  },
  zh: {
    title: '歡迎禮物', amount: '+{n} 幣', ok: '收下禮物', day: '第 {d} 天',
    first: '感謝你加入 LotusGather！前 {days} 天，每天上網站就送你 {n} 幣，共 {total} 幣。',
    again: '歡迎回來！今天是第 {part}/{days} 天，再送你 {n} 幣。',
    next: '明天起再來，可以再領 {n} 幣。',
    last: '你已領完 {total} 幣歡迎禮物，祝你玩得開心！',
    note: '錢幣是網站內的虛擬幣，不能兌換現金。',
  },
  es: {
    title: 'Regalo de bienvenida', amount: '+{n} monedas', ok: 'Recibir regalo', day: 'Día {d}',
    first: '¡Gracias por unirte a LotusGather! Durante tus primeros {days} días, recibes {n} monedas cada día que entres: {total} en total.',
    again: '¡Bienvenido de nuevo! Hoy es el día {part}/{days}: aquí tienes {n} monedas más.',
    next: 'Vuelve a partir de mañana por otras {n} monedas.',
    last: 'Ya recibiste las {total} monedas de bienvenida. ¡Diviértete!',
    note: 'Las monedas son virtuales y no se cambian por dinero real.',
  },
};
const LOCALES = { vi: 'vi-VN', en: 'en-US', zh: 'zh-TW', es: 'es-US' };
const CSS = `
.wg-backdrop { position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center; padding: 16px;
  background: rgba(24, 14, 4, 0.58); animation: wg-fade 0.2s ease-out; }
.wg-card { box-sizing: border-box; width: min(340px, 100%); max-height: calc(100dvh - 32px); overflow-y: auto;
  padding: 20px 18px 16px; border-radius: 18px; text-align: center; color: #3b2608;
  background: linear-gradient(180deg, #fffaf0, #f5e4c2); border: 1px solid rgba(176, 122, 30, 0.4);
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.35); font: 15px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif;
  animation: wg-pop 0.35s cubic-bezier(0.2, 1.3, 0.4, 1); }
.wg-icon { font-size: 50px; line-height: 1; }
.wg-title { margin: 6px 0 0; font-size: 19px; font-weight: 700; }
.wg-amount { margin: 0 0 10px; font-size: 32px; font-weight: 800; color: #a8650a; }
.wg-days { display: grid; grid-template-columns: repeat(var(--wg-days, 4), 1fr); gap: 6px; margin: 0 0 12px; padding: 0; list-style: none; }
.wg-day { padding: 6px 2px 5px; border-radius: 10px; font-size: 12px; line-height: 1.25; color: #8a6a3a;
  background: rgba(255, 255, 255, 0.55); border: 1px dashed rgba(176, 122, 30, 0.45); }
.wg-day b { display: block; font-size: 15px; color: inherit; }
.wg-day.done { color: #5b3f12; background: #f3d996; border: 1px solid rgba(176, 122, 30, 0.5); }
.wg-day.today { color: #3b2608; background: linear-gradient(180deg, #ffd36b, #f0a928); border: 1px solid #c07d12;
  box-shadow: 0 2px 0 #c07d12; }
.wg-text { margin: 0 0 6px; }
.wg-next { margin: 0 0 8px; font-weight: 600; color: #7a4a00; }
.wg-note { margin: 0 0 14px; font-size: 12.5px; color: #7a5a2c; }
.wg-ok { width: 100%; min-height: 46px; border: 0; border-radius: 12px; cursor: pointer; font: inherit; font-weight: 700;
  font-size: 16px; color: #3b2608; background: linear-gradient(180deg, #ffd36b, #f0a928); box-shadow: 0 3px 0 #c07d12; }
.wg-ok:focus-visible { outline: 3px solid #7a4a00; outline-offset: 2px; }
@keyframes wg-fade { from { opacity: 0; } }
@keyframes wg-pop { from { transform: scale(0.85); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .wg-backdrop, .wg-card { animation: none; } }
`;

const shown = new Set();

function seen(at) {
  if (shown.has(at)) return true;
  try { return (JSON.parse(localStorage.getItem(SEEN_KEY) || '[]') || []).includes(at); } catch { return false; }
}

function remember(at) {
  shown.add(at);
  try {
    const list = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]');
    localStorage.setItem(SEEN_KEY, JSON.stringify([...(Array.isArray(list) ? list : []), at].slice(-8)));
  } catch {}
}

const whole = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

export function showWelcomeGift(gift) {
  const { coins, part, days, at } = gift || {};
  if (!whole(coins, 1, 1e6) || !whole(days, 1, 10) || !whole(part, 1, days) || !Number.isSafeInteger(at) || seen(at)) return false;
  // Trang mở trong khung (máy quay video giới thiệu /promo.html) không hiện hộp quà.
  try { if (window.top !== window) return false; } catch { return false; }
  remember(at);
  const code = String(document.documentElement.lang || 'vi').slice(0, 2).toLowerCase();
  const text = TEXT[code] || TEXT.vi;
  const format = (value) => new Intl.NumberFormat(LOCALES[code] || LOCALES.vi).format(value);
  const vars = { n: format(coins), total: format(coins * days), part, days };
  const fill = (value) => value.replace(/\{(\w+)\}/g, (match, name) => String(vars[name] ?? match));
  if (!document.getElementById('welcome-gift-css')) {
    document.head.append(Object.assign(document.createElement('style'), { id: 'welcome-gift-css', textContent: CSS }));
  }
  const node = (tag, className, content) => Object.assign(document.createElement(tag), { className, textContent: content ?? '' });
  const backdrop = node('div', 'wg-backdrop');
  const card = node('div', 'wg-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'wg-title');
  const title = node('h2', 'wg-title', text.title);
  title.id = 'wg-title';
  // Dải ngày: ngày đã nhận ✓, hôm nay nổi bật, ngày còn lại mờ (số xu mỗi ngày).
  const strip = node('ol', 'wg-days');
  strip.style.setProperty('--wg-days', String(days));
  for (let index = 1; index <= days; index += 1) {
    const item = node('li', `wg-day${index < part ? ' done' : index === part ? ' today' : ''}`);
    item.append(node('b', '', index <= part ? '✓' : `+${format(coins)}`), document.createTextNode(fill(text.day.replace('{d}', index))));
    strip.append(item);
  }
  const ok = node('button', 'wg-ok', text.ok);
  ok.type = 'button';
  card.append(node('div', 'wg-icon', '🎁'), title, node('p', 'wg-amount', `🪙 ${fill(text.amount)}`), strip,
    node('p', 'wg-text', fill(part === days ? text.last : part === 1 ? text.first : text.again)));
  if (part < days) card.append(node('p', 'wg-next', fill(text.next)));
  card.append(node('p', 'wg-note', text.note), ok);
  backdrop.append(card);
  const close = () => {
    backdrop.remove();
    document.removeEventListener('keydown', onKey, true);
  };
  const onKey = (event) => {
    if (event.key !== 'Escape' && event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };
  ok.addEventListener('click', close);
  backdrop.addEventListener('click', (event) => { if (event.target === backdrop) close(); });
  // Bắt phím trước trang (game dùng phím tắt) để Esc / Enter chỉ đóng hộp quà.
  document.addEventListener('keydown', onKey, true);
  document.body.append(backdrop);
  ok.focus({ preventScroll: true });
  return true;
}
