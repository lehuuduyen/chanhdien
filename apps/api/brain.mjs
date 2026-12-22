// Khu Trí tuệ (app 🧠 trong điện thoại chánh điện): "Đề hôm nay" 5 trò (ai cũng cùng đề trong ngày theo GARDEN_TIMEZONE)
// và "Test IQ vui" 30 câu (24 câu khó) / 20 phút ra chỉ số tham khảo. Kho có 10 trò chia 5 nhóm kỹ năng; mỗi ngày mỗi
// nhóm bốc một trò (theo HMAC(secret, ngày)). Trò không có trong đề hôm nay vẫn chơi được để luyện (extra): đề ngẫu
// nhiên, không lưu điểm, không tính chuỗi. Đề sinh ở brain-puzzles.mjs; server ra đề, giữ đáp án, chấm.
// Không thưởng xu (giống Bấm Giờ): thành viên được lưu điểm ngày, chuỗi ngày làm đủ 5 trò, chỉ số tốt nhất, lên Bảng
// vàng. Khách chơi được hết, không lưu điểm ngày; bài Test IQ của khách vẫn được tính vào mẫu so sánh (không lên Bảng
// vàng). Mỗi trò Đề hôm nay chơi lại được bao nhiêu lần cũng được, giữ điểm cao nhất trong ngày. Lần đầu xin đề của mỗi
// trò là đề chung của cả ngày; các lần sau là đề ngẫu nhiên mới (nộp xong trang thấy đáp án, chơi lại đề cũ là được trọn
// điểm).
// Chống gian lận ở mức trò chơi không có tiền: đề mỗi ngày lấy từ HMAC(secret, ngày) nên không đoán trước được đáp án,
// đáp án không gửi trình duyệt trước khi nộp, mỗi đề nộp một lần, làm nhanh hơn sức người hoặc quá giờ thì không nhận.
//   GET  /api/v1/brain                         → { day, nextAt, games, pool, limits, me, board, players } (games: 5 trò hôm
//                                                  nay; pool: cả kho; nextAt: mốc đổi sang ngày mới theo GARDEN_TIMEZONE;
//                                                  me.yesterday: { points, games } của hôm qua; me.ranks: hạng của mình ở
//                                                  từng bảng)
// Bảng vàng (board) nhiều tiêu chí, mỗi bảng top 20 (dòng của mình có you: true): today (tổng Đề hôm nay), games.<trò>
// (từng trò hôm nay, top 10), week (tổng 7 ngày), streak (chuỗi ngày đang giữ), iq (chỉ số tốt nhất 30 ngày), quiz
// (ván Đố vui thắng 7 ngày), duel (trận Đấu trí thắng 7 ngày). me.ranks.<bảng> = { rank, ...dòng } kể cả khi ngoài top.
// Bot chánh điện cũng làm Đề hôm nay (tính theo HMAC, không ghi database — xem "Bot làm Đề hôm nay" bên dưới) nên có
// tên ở today, games, week, streak và được tính vào players / percent; không có ở iq, quiz, duel.
//   POST /api/v1/brain/round  { game }          → { ok, roundId, game, limitMs, problem, practice, previous, replay, extra }
//   POST /api/v1/brain/answer { roundId, answers } → daily: { ok, points, correct, wrong, total, solution, percent, saved,
//                                                  previous, best, day, pastDay, practice, extra, today, streak }
// Đề bắt đầu trước 0h mà nộp sau 0h vẫn được tính cho ngày của đề (pastDay); today luôn là điểm của ngày hiện tại. · iq: { ok, correct, total, index, percent,
//                                                  calibrated, strengths, solution, best } · duel: { ok, correct, total,
//                                                  ms, solution }
// Đấu trí 1–1 (khiêu chiến trong phòng, máy realtime làm trọng tài): máy realtime tạo trận qua API nội bộ — mỗi bên người
// một đề riêng (cùng seed), mã đề chỉ gửi riêng cho người đó; trang lấy đề rồi nộp như các bài khác; máy realtime hỏi
// kết quả để phân thắng thua. Đáp án không đi qua phòng.
//   POST /api/v1/brain/duel { roundId }         → { ok, problem, limitMs, elapsed }
//   POST /internal/brain/duel { challengeId, from, to } (from / to: { accountId } hoặc { bot: true }) → { ok, rounds, limitMs, total }
//   GET  /internal/brain/duel?challengeId=…     → { ok, from: { done, correct, ms } | null, to: … }
//   POST /internal/brain/duel/result { challengeId, players: [{ accountId, displayName, outcome: 1 | 0 | -1 }] } → { ok, saved }
//                                                  (Bảng vàng Đấu trí; chỉ nhận người có đề trong trận đó)
// Đố vui nhiều người: máy realtime xin một bộ đề kèm đáp án (giữ ở máy realtime, chỉ phát đề từng câu).
//   POST /internal/brain/quiz                   → { ok, items: [{ problem, answer }] }
//   POST /internal/brain/quiz/result { key, players: [{ accountId, displayName, won }] } → { ok, saved } (Bảng vàng Đố vui)
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { gardenDay } from '@chanh-dien/garden';
import { DEFAULT_LOCAL_SECRET, internalKey } from '@chanh-dien/session-token';
import { allow, body, currentAccount, sameOrigin } from './auth.mjs';
import {
  BRAIN_GAMES, BRAIN_LIMITS, BRAIN_SLACK_MS, buildPuzzle, buildQuizRoom, dailyGames, DUEL_ITEMS, gradePuzzle, IQ_ITEMS, iqIndex, LEGACY_DAILY, percentileOf, rng,
} from './brain-puzzles.mjs';
import { json } from './http.mjs';
import { requestIpHash } from './moderation.mjs';

const ROUND_LIMIT = [40, 60_000];
const IQ_ROUND_LIMIT = [12, 3_600_000];
const PRUNE_MS = 24 * 3_600_000;
const DAY_MS = 24 * 3_600_000;
// Bảng vàng: số dòng mỗi bảng (bảng từng trò hôm nay ngắn hơn), số ngày của bảng tuần.
const BOARD_LIMIT = 20;
const GAME_BOARD_LIMIT = 10;
const WEEK_DAYS = 7;
// Bảng vàng tính lại khi có điểm mới; quá lâu không ai ghi điểm thì vẫn tính lại (cửa sổ 30 / 7 ngày trôi theo giờ).
const BOARD_CACHE_MS = 60_000;
const HISTORY_LIMIT = 10;
const IQ_SAMPLE_DAYS = 90;
const IQ_BOARD_DAYS = 30;
// Bảng vàng Đố vui: số ván thắng trong 7 ngày gần nhất.
const QUIZ_BOARD_DAYS = 7;
// Bảng vàng Đấu trí: số trận thắng 7 ngày; kết quả giữ 30 ngày.
const DUEL_BOARD_DAYS = 7;
const DUEL_KEEP_DAYS = 30;
const QUIZ_KEY = /^quiz-[A-Za-z0-9:_-]{1,120}$/;
// Hiện "cao hơn X % người chơi hôm nay" khi đã có ít nhất ngần ấy người khác làm trò đó.
const DAILY_PERCENT_MIN = 5;
const STATUS = { INVALID: 400, ROUND_NOT_FOUND: 404, ROUND_EXPIRED: 409, TOO_FAST: 409 };
const CHALLENGE_ID = /^g-[0-9a-f-]{36}$/;
const ACCOUNT_ID = /^[A-Za-z0-9_-]{1,80}$/;
// Quản trị đặt điểm qua Telegram (/diemtt): điểm mỗi trò 0–100 như lúc chấm, sửa được ngày trong ngần ấy ngày gần nhất.
const DAILY_MAX = 100;
const ADMIN_DAYS = 30;
// Bot trên Bảng vàng Đề hôm nay: số bot có thói quen làm đề, ngày đầu tiên bot làm (không có điểm bot trước ngày này).
const BOT_ROSTER = 24;
const BOT_START_DAY = '2026-12-21';
const BOT_ID = 'bot:';
const GAME_NAMES = {
  bells: '🔔 Nhớ tiếng chuông', grid: '💡 Nhớ ô sáng', matrix: '🪷 Đố hình', space: '🧊 Không gian', series: '🔢 Đố số',
  sudoku: '✏️ Sudoku', math: '🧮 Tính nhẩm', compare: '⚖️ So nhanh', stroop: '🎨 Màu mực', search: '👀 Tìm hình lạ',
};

const previousDay = (day) => new Date(Date.parse(`${day}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);

// Mốc (ms) bắt đầu ngày kế tiếp theo múi giờ: tìm nhị phân trong 26 giờ tới (đúng cả ngày đổi giờ mùa hè).
function nextDayStart(at, timeZone) {
  const day = gardenDay(at, timeZone);
  let low = at;
  let high = at + 26 * 3_600_000;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (gardenDay(middle, timeZone) === day) low = middle;
    else high = middle;
  }
  return high;
}

export function createBrainStore({
  db, secret, timeZone = 'America/Los_Angeles', now = Date.now, random = () => randomInt(0, 2 ** 32 - 1), bots = [], botsFrom = BOT_START_DAY,
}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS brain_rounds (
      id TEXT PRIMARY KEY,
      account_id TEXT,
      game TEXT NOT NULL,
      day TEXT NOT NULL,
      seed INTEGER NOT NULL,
      practice INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      finished INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS brain_rounds_created ON brain_rounds (created_at);
    CREATE INDEX IF NOT EXISTS brain_rounds_account ON brain_rounds (account_id, day, game);
    CREATE TABLE IF NOT EXISTS brain_daily (
      account_id TEXT NOT NULL,
      day TEXT NOT NULL,
      game TEXT NOT NULL,
      points INTEGER NOT NULL,
      display_name TEXT NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (account_id, day, game)
    );
    CREATE INDEX IF NOT EXISTS brain_daily_day ON brain_daily (day, game);
    CREATE TABLE IF NOT EXISTS brain_iq (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id TEXT,
      display_name TEXT NOT NULL,
      correct INTEGER NOT NULL,
      total INTEGER NOT NULL DEFAULT 20,
      iq INTEGER NOT NULL,
      ms INTEGER NOT NULL,
      at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS brain_iq_at ON brain_iq (at);
    CREATE TABLE IF NOT EXISTS brain_duels (
      challenge_id TEXT PRIMARY KEY,
      seed INTEGER NOT NULL,
      from_round TEXT,
      to_round TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS brain_duel_results (
      round_id TEXT PRIMARY KEY,
      correct INTEGER NOT NULL,
      ms INTEGER NOT NULL,
      at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS brain_quiz_results (
      game_key TEXT NOT NULL,
      account_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      won INTEGER NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (game_key, account_id)
    );
    CREATE INDEX IF NOT EXISTS brain_quiz_results_at ON brain_quiz_results (at);
    CREATE TABLE IF NOT EXISTS brain_duel_outcomes (
      challenge_id TEXT NOT NULL,
      account_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      outcome INTEGER NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (challenge_id, account_id)
    );
    CREATE INDEX IF NOT EXISTS brain_duel_outcomes_at ON brain_duel_outcomes (at);
    CREATE INDEX IF NOT EXISTS brain_iq_account ON brain_iq (account_id, at);
  `);
  // Bài cũ có 20 câu; giữ tổng số để quy đổi mẫu so sánh đúng sau khi bài tăng lên 30 câu.
  const iqColumns = new Set(db.prepare('PRAGMA table_info(brain_iq)').all().map((column) => column.name));
  if (!iqColumns.has('total')) db.exec('ALTER TABLE brain_iq ADD COLUMN total INTEGER NOT NULL DEFAULT 20');
  const query = {
    insertRound: db.prepare('INSERT INTO brain_rounds (id, account_id, game, day, seed, practice, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    round: db.prepare('SELECT * FROM brain_rounds WHERE id = ?'),
    finish: db.prepare('UPDATE brain_rounds SET finished = 1 WHERE id = ? AND finished = 0'),
    prune: db.prepare('DELETE FROM brain_rounds WHERE created_at < ?'),
    daily: db.prepare('SELECT points FROM brain_daily WHERE account_id = ? AND day = ? AND game = ?'),
    roundedToday: db.prepare('SELECT 1 FROM brain_rounds WHERE account_id = ? AND day = ? AND game = ? LIMIT 1'),
    dailyAll: db.prepare('SELECT game, points FROM brain_daily WHERE account_id = ? AND day = ?'),
    // Giữ điểm cao nhất trong ngày; bằng điểm cũ thì giữ lần trước (Bảng vàng xếp ai đạt trước lên trên).
    saveDaily: db.prepare(`INSERT INTO brain_daily (account_id, day, game, points, display_name, at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (account_id, day, game) DO UPDATE SET points = excluded.points, display_name = excluded.display_name, at = excluded.at
      WHERE excluded.points > brain_daily.points`),
    // Quản trị: ghi đè điểm (không giữ điểm cao nhất), giữ tên và mốc giờ của lần làm bài để thứ tự bằng điểm không đổi.
    setDaily: db.prepare(`INSERT INTO brain_daily (account_id, day, game, points, display_name, at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (account_id, day, game) DO UPDATE SET points = excluded.points`),
    deleteDaily: db.prepare('DELETE FROM brain_daily WHERE account_id = ? AND day = ? AND game = ?'),
    dayScores: db.prepare('SELECT points FROM brain_daily WHERE day = ? AND game = ? AND account_id != ?'),
    playedDays: db.prepare('SELECT day, game FROM brain_daily WHERE account_id = ? ORDER BY day DESC LIMIT 4000'),
    // Bảng vàng: điểm Đề hôm nay của mọi người trong 7 ngày (từ ngày đầu tới hôm nay).
    boardRows: db.prepare('SELECT account_id, day, game, points, display_name, at FROM brain_daily WHERE day >= ? AND day <= ?'),
    iqSample: db.prepare('SELECT correct, total FROM brain_iq WHERE at > ?'),
    saveIq: db.prepare('INSERT INTO brain_iq (account_id, display_name, correct, total, iq, ms, at) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    iqHistory: db.prepare('SELECT iq, correct, total, ms, at FROM brain_iq WHERE account_id = ? ORDER BY at DESC, id DESC LIMIT ?'),
    iqBest: db.prepare('SELECT MAX(iq) AS best FROM brain_iq WHERE account_id = ?'),
    iqBoard: db.prepare(`SELECT account_id, MAX(display_name) AS name, MAX(iq) AS best, MIN(at) AS first FROM brain_iq
      WHERE account_id IS NOT NULL AND at > ? GROUP BY account_id ORDER BY best DESC, first ASC`),
    insertDuel: db.prepare('INSERT OR IGNORE INTO brain_duels (challenge_id, seed, from_round, to_round, created_at) VALUES (?, ?, ?, ?, ?)'),
    duel: db.prepare('SELECT * FROM brain_duels WHERE challenge_id = ?'),
    duelResult: db.prepare('SELECT correct, ms FROM brain_duel_results WHERE round_id = ?'),
    saveDuelResult: db.prepare('INSERT OR IGNORE INTO brain_duel_results (round_id, correct, ms, at) VALUES (?, ?, ?, ?)'),
    pruneDuels: db.prepare('DELETE FROM brain_duels WHERE created_at < ?'),
    pruneDuelResults: db.prepare('DELETE FROM brain_duel_results WHERE at < ?'),
    saveQuiz: db.prepare('INSERT OR IGNORE INTO brain_quiz_results (game_key, account_id, display_name, won, at) VALUES (?, ?, ?, ?, ?)'),
    quizBoard: db.prepare(`SELECT account_id, MAX(display_name) AS name, SUM(won) AS wins, COUNT(*) AS plays, MIN(at) AS first FROM brain_quiz_results
      WHERE at > ? GROUP BY account_id HAVING wins > 0 ORDER BY wins DESC, plays ASC, first ASC`),
    quizMine: db.prepare('SELECT COALESCE(SUM(won), 0) AS wins, COUNT(*) AS plays FROM brain_quiz_results WHERE account_id = ? AND at > ?'),
    roundOwner: db.prepare('SELECT account_id FROM brain_rounds WHERE id = ?'),
    saveDuelOutcome: db.prepare('INSERT OR IGNORE INTO brain_duel_outcomes (challenge_id, account_id, display_name, outcome, at) VALUES (?, ?, ?, ?, ?)'),
    duelBoard: db.prepare(`SELECT account_id, MAX(display_name) AS name, SUM(outcome = 1) AS wins, COUNT(*) AS plays, MIN(at) AS first
      FROM brain_duel_outcomes WHERE at > ? GROUP BY account_id HAVING wins > 0 ORDER BY wins DESC, plays ASC, first ASC`),
    duelMine: db.prepare('SELECT COALESCE(SUM(outcome = 1), 0) AS wins, COUNT(*) AS plays FROM brain_duel_outcomes WHERE account_id = ? AND at > ?'),
    pruneDuelOutcomes: db.prepare('DELETE FROM brain_duel_outcomes WHERE at < ?'),
  };
  let prunedAt = 0;
  // Đề, trận đấu trí cũ hơn một ngày bị xóa (mỗi giờ dọn một lần).
  function prune(at) {
    if (at - prunedAt <= 3_600_000) return;
    prunedAt = at;
    query.prune.run(at - PRUNE_MS);
    query.pruneDuels.run(at - PRUNE_MS);
    query.pruneDuelResults.run(at - PRUNE_MS);
    query.pruneDuelOutcomes.run(at - DUEL_KEEP_DAYS * DAY_MS);
  }
  const today = () => gardenDay(now(), timeZone);
  // Đề hôm nay: mọi người cùng đề trong ngày, không đoán trước được (cần secret của server).
  const dailySeed = (day, game) => createHmac('sha256', secret).update(`brain:${day}:${game}`).digest().readUInt32BE(0);
  // 5 trò của mỗi ngày (mỗi nhóm một trò), nhớ lại để tính chuỗi ngày không phải băm lại.
  const gamesCache = new Map();
  const gamesOf = (day) => {
    if (!gamesCache.has(day)) {
      if (gamesCache.size > 1_000) gamesCache.clear();
      gamesCache.set(day, dailyGames(createHmac('sha256', secret).update(`brain-games:${day}`).digest().readUInt32BE(0)));
    }
    return gamesCache.get(day);
  };
  // Trò được tính của một ngày theo những trò đã có điểm: đề của ngày đó; ngày trước khi có kho trò (hoặc ngày đổi sang
  // kho, ai đã làm đủ 5 trò cũ) là 5 trò cũ.
  const countedGames = (day, played) => {
    const games = gamesOf(day);
    if (games.every((game) => played.has(game))) return games;
    return LEGACY_DAILY.every((game) => played.has(game)) ? LEGACY_DAILY : games;
  };

  function owned(roundId, accountId) {
    if (typeof roundId !== 'string' || !/^[0-9a-f]{32}$/.test(roundId)) return null;
    const round = query.round.get(roundId);
    return round && (round.account_id || null) === (accountId || null) ? round : null;
  }

  // Chuỗi ngày liên tiếp làm đủ 5 trò của đề ngày đó, tính tới hôm nay (hôm nay chưa xong thì tính tới hôm qua).
  function streak(accountId, day = today()) {
    const played = new Map();
    for (const row of query.playedDays.all(accountId)) {
      if (!played.has(row.day)) played.set(row.day, new Set());
      played.get(row.day).add(row.game);
    }
    const days = [...played].filter(([date, games]) => countedGames(date, games).every((game) => games.has(game))).map(([date]) => date);
    let expected = day;
    if (days[0] !== expected) expected = previousDay(expected);
    let count = 0;
    for (const day of days) {
      if (day !== expected) break;
      count += 1;
      expected = previousDay(expected);
    }
    return count;
  }

  // Điểm các trò được tính của một ngày: { trò: điểm }.
  const todayOf = (accountId, day) => {
    const rows = query.dailyAll.all(accountId, day);
    const games = countedGames(day, new Set(rows.map((row) => row.game)));
    return Object.fromEntries(rows.filter((row) => games.includes(row.game)).map((row) => [row.game, row.points]));
  };
  // ---- Bot làm Đề hôm nay ----
  // Bot chánh điện cũng làm Đề hôm nay như người thật để Bảng vàng không vắng. BOT_ROSTER bot chọn theo HMAC(secret, tên)
  // trong kho tên bot chánh điện; mỗi bot một thói quen cố định: hay làm hay thỉnh thoảng (habit = xác suất làm mỗi
  // ngày, người làm đều có chuỗi ngày), giờ quen, trình độ, trò giỏi / dở, hay làm đủ 5 trò. Mỗi ngày tính theo
  // HMAC(secret, ngày + tên): có làm không, giờ bắt đầu (quanh giờ quen), làm mấy trò, thứ tự, điểm từng trò; trò nào
  // chỉ hiện khi đã tới giờ bot làm xong nên bảng hôm nay đông dần trong ngày. Không ghi database: máy API nào cũng tính
  // ra như nhau. Bot chỉ có ở các bảng tính từ điểm Đề hôm nay (Hôm nay, từng trò, 7 ngày, Chuỗi) và % "cao hơn người
  // chơi hôm nay"; bot không có tài khoản nên không có trong IQ / Đố vui / Đấu trí, không sửa được bằng /diemtt.
  const hashOf = (text) => createHmac('sha256', secret).update(text).digest().readUInt32BE(0);
  const roster = [...new Set(bots)].map((name) => ({ name, order: hashOf(`brain-bot-roster:${name}`) }))
    .sort((a, b) => a.order - b.order).slice(0, BOT_ROSTER)
    .map(({ name }) => {
      const pick = rng(hashOf(`brain-bot:${name}`));
      return {
        name, id: `${BOT_ID}${name}`,
        habit: 0.3 + pick() * 0.65,
        skill: 0.4 + pick() * 0.45,
        hour: pick() * 24,
        full: 0.7 + pick() * 0.25,
        talent: Object.fromEntries(BRAIN_GAMES.map((game) => [game, (pick() - 0.5) * 24])),
      };
    });
  const botById = new Map(roster.map((bot) => [bot.id, bot]));
  // Mốc 0h của một ngày theo múi giờ (tìm nhị phân, đúng cả ngày đổi giờ mùa hè), nhớ theo ngày.
  const dayStarts = new Map();
  const dayStartOf = (day) => {
    if (!dayStarts.has(day)) {
      if (dayStarts.size > 400) dayStarts.clear();
      const probe = Date.parse(`${day}T12:00:00Z`);
      let low = probe - 50 * 3_600_000;
      let high = probe + 50 * 3_600_000;
      while (high - low > 1) {
        const middle = Math.floor((low + high) / 2);
        if (gardenDay(middle, timeZone) >= day) high = middle;
        else low = middle;
      }
      dayStarts.set(day, high);
    }
    return dayStarts.get(day);
  };
  // Bài của một bot trong một ngày: null (không làm) hoặc [{ game, points, at }] theo thứ tự làm. Ngày đã qua không đổi
  // nên nhớ lại được.
  const botPlans = new Map();
  function botPlan(bot, day) {
    const key = `${bot.name}|${day}`;
    if (botPlans.has(key)) return botPlans.get(key);
    if (botPlans.size > 20_000) botPlans.clear();
    let plan = null;
    const pick = rng(hashOf(`brain-bot:${day}:${bot.name}`));
    if (day >= botsFrom && pick() < bot.habit) {
      const games = [...gamesOf(day)];
      for (let index = games.length - 1; index > 0; index -= 1) {
        const other = Math.floor(pick() * (index + 1));
        [games[index], games[other]] = [games[other], games[index]];
      }
      const count = pick() < bot.full ? games.length : 2 + Math.floor(pick() * (games.length - 2));
      // Bắt đầu quanh giờ quen ±1,5 giờ, từ 0h15 tới 22h30 để làm xong trong ngày; mỗi trò 2–10 phút.
      let minute = Math.min(22.5 * 60, Math.max(15, ((bot.hour + (pick() - 0.5) * 3 + 24) % 24) * 60));
      const start = dayStartOf(day);
      plan = games.slice(0, count).map((game) => {
        minute += 2 + pick() * 8;
        const points = Math.round(bot.skill * 100 + bot.talent[game] + (pick() + pick() - 1) * 30);
        return { game, points: Math.max(0, Math.min(DAILY_MAX, points)), at: start + Math.round(minute * 60_000) };
      });
    }
    botPlans.set(key, plan);
    return plan;
  }
  // Điểm bot đã làm xong tới lúc này của một ngày, cùng dạng dòng brain_daily.
  const botRows = (day, at = now()) => roster.flatMap((bot) => (botPlan(bot, day) || []).filter((item) => item.at <= at)
    .map((item) => ({ account_id: bot.id, day, game: item.game, points: item.points, display_name: bot.name, at: item.at })));
  // Chuỗi ngày của bot: như người (hôm nay chưa đủ thì tính tới hôm qua), không tính trước botsFrom.
  function botStreak(bot, day) {
    const at = now();
    const complete = (date) => {
      const plan = botPlan(bot, date);
      return Boolean(plan) && plan.length === gamesOf(date).length && plan.every((item) => item.at <= at);
    };
    let date = complete(day) ? day : previousDay(day);
    let count = 0;
    while (date >= botsFrom && complete(date)) {
      count += 1;
      date = previousDay(date);
    }
    return count;
  }

  // ---- Bảng vàng ----
  // Mỗi bảng giữ cả danh sách đã xếp (để báo hạng của người ngoài top), dòng mang mã tài khoản (không gửi ra ngoài).
  // Tính lại khi có điểm mới; dữ liệu lớn thì giãn lần tính (lần trước tốn bao lâu thì chờ gấp 20 lần, tối đa 5 giây).
  let boardCache = null;
  let boardDirty = true;
  let boardCost = 0;
  const markBoard = () => {
    boardDirty = true;
  };
  // Chuỗi ngày của từng người cho Bảng vàng: nhớ theo ngày, tối đa BOARD_CACHE_MS (máy API khác cùng database có thể ghi
  // điểm); điểm mới của ai qua máy này thì xóa phần nhớ của người đó.
  const streakCache = new Map();
  function boardStreak(accountId, day) {
    const cached = streakCache.get(accountId);
    if (cached?.day === day && Date.now() - cached.at < BOARD_CACHE_MS) return cached.value;
    if (streakCache.size > 20_000) streakCache.clear();
    const value = streak(accountId, day);
    streakCache.set(accountId, { day, value, at: Date.now() });
    return value;
  }
  const byPoints = (a, b) => b.points - a.points || a.at - b.at;
  const indexed = (rows) => ({ rows, index: new Map(rows.map((row, rank) => [row.id, rank])) });

  function buildBoards(day) {
    const games = gamesOf(day);
    const days = [day];
    while (days.length < WEEK_DAYS) days.push(previousDay(days.at(-1)));
    // Người → ngày → trò → điểm; tên lấy theo lần ghi điểm mới nhất.
    const accounts = new Map();
    for (const row of [...query.boardRows.all(days.at(-1), day), ...days.flatMap((date) => botRows(date))]) {
      let account = accounts.get(row.account_id);
      if (!account) accounts.set(row.account_id, (account = { id: row.account_id, name: row.display_name, at: row.at, days: new Map() }));
      if (row.at > account.at) Object.assign(account, { name: row.display_name, at: row.at });
      if (!account.days.has(row.day)) account.days.set(row.day, new Map());
      account.days.get(row.day).set(row.game, row);
    }
    const todayRows = [];
    const week = [];
    const streaks = [];
    const perGame = Object.fromEntries(games.map((game) => [game, []]));
    for (const { id, name, days: played } of accounts.values()) {
      let points = 0;
      let count = 0;
      let last = 0;
      const complete = new Set();
      for (const [date, rows] of played) {
        // Trò được tính của ngày đó (ngày đổi sang kho trò: ai đã làm đủ 5 trò cũ thì tính 5 trò cũ).
        const counted = countedGames(date, new Set(rows.keys()));
        const done = counted.filter((game) => rows.has(game)).map((game) => rows.get(game));
        if (!done.length) continue;
        const sum = done.reduce((total, row) => total + row.points, 0);
        const at = Math.max(...done.map((row) => row.at));
        points += sum;
        count += 1;
        last = Math.max(last, at);
        if (done.length === counted.length) complete.add(date);
        if (date === day) todayRows.push({ id, name, points: sum, games: done.length, at });
      }
      if (count) week.push({ id, name, points, days: count, at: last });
      for (const game of games) {
        const row = played.get(day)?.get(game);
        if (row) perGame[game].push({ id, name, points: row.points, at: row.at });
      }
      // Chuỗi còn giữ: đủ đề hôm nay hoặc hôm qua.
      if (complete.has(day) || complete.has(days[1])) {
        streaks.push({ id, name, days: botById.has(id) ? botStreak(botById.get(id), day) : boardStreak(id, day), points, at: last });
      }
    }
    const at = now();
    return {
      day,
      players: todayRows.length,
      lists: {
        today: indexed(todayRows.sort(byPoints)),
        week: indexed(week.sort(byPoints)),
        streak: indexed(streaks.sort((a, b) => b.days - a.days || byPoints(a, b))),
        iq: indexed(query.iqBoard.all(at - IQ_BOARD_DAYS * DAY_MS).map((row) => ({ id: row.account_id, name: row.name, index: row.best }))),
        quiz: indexed(query.quizBoard.all(at - QUIZ_BOARD_DAYS * DAY_MS).map((row) => ({ id: row.account_id, name: row.name, wins: row.wins, plays: row.plays }))),
        duel: indexed(query.duelBoard.all(at - DUEL_BOARD_DAYS * DAY_MS).map((row) => ({ id: row.account_id, name: row.name, wins: row.wins, plays: row.plays }))),
      },
      games: Object.fromEntries(games.map((game) => [game, indexed(perGame[game].sort(byPoints))])),
    };
  }

  function boards() {
    const day = today();
    const age = Date.now() - (boardCache?.builtAt ?? 0);
    const wait = boardCost > 5 ? Math.min(5_000, boardCost * 20) : 0;
    if (boardCache?.day !== day || age > BOARD_CACHE_MS || (boardDirty && age >= wait)) {
      const started = Date.now();
      boardDirty = false;
      boardCache = { ...buildBoards(day), builtAt: started };
      boardCost = Date.now() - started;
    }
    return boardCache;
  }

  // Dòng gửi ra trang: bỏ mã tài khoản, mốc giờ.
  const BOARD_ROW = {
    today: (row) => ({ name: row.name, points: row.points, games: row.games }),
    week: (row) => ({ name: row.name, points: row.points, days: row.days }),
    streak: (row) => ({ name: row.name, days: row.days }),
    iq: (row) => ({ name: row.name, index: row.index }),
    quiz: (row) => ({ name: row.name, wins: row.wins, plays: row.plays }),
    duel: (row) => ({ name: row.name, wins: row.wins, plays: row.plays }),
    game: (row) => ({ name: row.name, points: row.points }),
  };
  function boardView(accountId) {
    const data = boards();
    const top = ({ rows }, shape, limit) => rows.slice(0, limit)
      .map((row) => (accountId && row.id === accountId ? { ...shape(row), you: true } : shape(row)));
    const rankOf = ({ rows, index }, shape) => {
      const rank = accountId ? index.get(accountId) : undefined;
      return rank === undefined ? null : { rank: rank + 1, ...shape(rows[rank]) };
    };
    const board = { games: {} };
    const ranks = { games: {} };
    for (const [name, list] of Object.entries(data.lists)) {
      board[name] = top(list, BOARD_ROW[name], BOARD_LIMIT);
      const rank = rankOf(list, BOARD_ROW[name]);
      if (rank) ranks[name] = rank;
    }
    for (const [game, list] of Object.entries(data.games)) {
      board.games[game] = top(list, BOARD_ROW.game, GAME_BOARD_LIMIT);
      const rank = rankOf(list, BOARD_ROW.game);
      if (rank) ranks.games[game] = rank;
    }
    return { board, ranks, players: data.players };
  }

  // ---- Quản trị qua Telegram (/diemtt) ----
  // Ngày sửa được: YYYY-MM-DD có thật, từ ADMIN_DAYS ngày trước tới hôm nay (không đặt trước cho ngày mai).
  function adminDayValid(day) {
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
    const time = Date.parse(`${day}T00:00:00Z`);
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== day) return false;
    let earliest = today();
    for (let step = 0; step < ADMIN_DAYS; step += 1) earliest = previousDay(earliest);
    return day >= earliest && day <= today();
  }
  // Điểm của một người trong một ngày: các trò của đề ngày đó (rồi trò khác đã có điểm hôm ấy, vd. 5 trò cũ), trò nào
  // được tính, tổng, chuỗi ngày và hạng ở bảng Hôm nay (chỉ khi xem hôm nay).
  function adminDay(accountId, day) {
    const rows = new Map(query.dailyAll.all(accountId, day).map((row) => [row.game, row.points]));
    const counted = countedGames(day, new Set(rows.keys()));
    const games = [...new Set([...gamesOf(day), ...rows.keys()])]
      .map((game) => ({ game, points: rows.get(game) ?? null, counted: counted.includes(game) }));
    const scored = games.filter((item) => item.counted && item.points !== null);
    let rank = null;
    if (day === today()) {
      const { rows: list, index } = boards().lists.today;
      rank = index.has(accountId) ? { rank: index.get(accountId) + 1, of: list.length } : null;
    }
    return {
      day, games, total: scored.reduce((sum, item) => sum + item.points, 0), played: scored.length, count: counted.length,
      streak: streak(accountId), rank,
    };
  }
  // Đặt điểm một trò (hoặc cả 5 trò của đề ngày đó: game 'all'), points null là xóa. Ghi đè chứ không giữ điểm cao
  // nhất; nhận trò của đề ngày đó và 5 trò cũ (sửa chuỗi ngày trước khi có kho trò). Bảng vàng tính lại ngay.
  function adminSetDaily({ accountId, displayName, day = today(), game, points }) {
    if (typeof accountId !== 'string' || !ACCOUNT_ID.test(accountId)) return { ok: false, code: 'INVALID' };
    if (!adminDayValid(day)) return { ok: false, code: 'BAD_DAY', days: ADMIN_DAYS };
    const allowed = new Set([...gamesOf(day), ...LEGACY_DAILY]);
    const targets = game === 'all' ? gamesOf(day) : [game];
    if (!targets.every((name) => allowed.has(name))) return { ok: false, code: 'BAD_GAME', games: gamesOf(day) };
    if (points !== null && !(Number.isInteger(points) && points >= 0 && points <= DAILY_MAX)) return { ok: false, code: 'BAD_POINTS', max: DAILY_MAX };
    const name = String(displayName || '?').slice(0, 40);
    const at = now();
    const changes = targets.map((target) => {
      const before = query.daily.get(accountId, day, target)?.points ?? null;
      if (points === null) query.deleteDaily.run(accountId, day, target);
      else query.setDaily.run(accountId, day, target, points, name, at);
      return { game: target, before, after: points };
    });
    streakCache.delete(accountId);
    markBoard();
    // Tính lại Bảng vàng ở lần đọc kế tiếp, không chờ giãn lần tính (lệnh quản trị hiếm).
    boardCache = null;
    return { ok: true, changes, ...adminDay(accountId, day) };
  }

  // Mốc đổi ngày, tính một lần mỗi ngày.
  let nextAtCache = { day: null, at: 0 };
  const nextAt = (day) => {
    if (nextAtCache.day !== day) nextAtCache = { day, at: nextDayStart(now(), timeZone) };
    return nextAtCache.at;
  };

  return {
    adminDay(accountId, day = today()) {
      if (typeof accountId !== 'string' || !ACCOUNT_ID.test(accountId)) return { ok: false, code: 'INVALID' };
      if (!adminDayValid(day)) return { ok: false, code: 'BAD_DAY', days: ADMIN_DAYS };
      return { ok: true, ...adminDay(accountId, day) };
    },
    adminSetDaily,
    today,
    gamesOf,

    view(accountId) {
      const day = today();
      const games = gamesOf(day);
      const { board, ranks, players } = boardView(accountId || null);
      if (!accountId) return { day, nextAt: nextAt(day), games, me: null, board, players };
      const yesterday = Object.values(todayOf(accountId, previousDay(day)));
      return {
        day,
        nextAt: nextAt(day),
        games,
        me: {
          today: todayOf(accountId, day),
          yesterday: { points: yesterday.reduce((sum, value) => sum + value, 0), games: yesterday.length },
          streak: streak(accountId),
          bestIq: query.iqBest.get(accountId).best ?? null,
          iq: query.iqHistory.all(accountId, HISTORY_LIMIT).map((row) => ({ index: row.iq, correct: row.correct, total: row.total, ms: row.ms, at: row.at })),
          quiz: { ...query.quizMine.get(accountId, now() - QUIZ_BOARD_DAYS * DAY_MS) },
          duel: { ...query.duelMine.get(accountId, now() - DUEL_BOARD_DAYS * DAY_MS) },
          ranks,
        },
        board,
        players,
      };
    },

    round({ accountId, game }) {
      if (game !== 'iq' && !BRAIN_GAMES.includes(game)) return { ok: false, code: 'INVALID' };
      const at = now();
      prune(at);
      const day = today();
      // Trò không có trong đề hôm nay: luyện thêm, đề ngẫu nhiên, không lưu điểm.
      const extra = game !== 'iq' && !gamesOf(day).includes(game);
      // Thành viên: lần đầu xin đề trò này trong ngày là đề chung, các lần sau là đề mới ngẫu nhiên — xét theo đề đã
      // xin (không theo điểm đã lưu) để không xin hai đề chung cùng lúc, nộp một đề xem đáp án rồi chép sang đề kia.
      const replay = game !== 'iq' && !extra && Boolean(accountId) && Boolean(query.roundedToday.get(accountId, day, game));
      const seed = game === 'iq' || replay || extra ? random() : dailySeed(day, game);
      // Điểm cao nhất hôm nay của trò này (null: chưa có); lần này cao hơn thì thay.
      const previous = game !== 'iq' && !extra && accountId ? query.daily.get(accountId, day, game)?.points ?? null : null;
      // Khách và trò luyện thêm là chơi tập (không lưu điểm).
      const practice = game !== 'iq' && (!accountId || extra);
      const id = randomBytes(16).toString('hex');
      query.insertRound.run(id, accountId || null, game, day, seed, practice ? 1 : 0, at);
      return { ok: true, roundId: id, game, limitMs: BRAIN_LIMITS[game], problem: buildPuzzle(game, seed).problem, practice, previous, replay, extra };
    },

    // ---- Đố vui nhiều người ----
    // Máy realtime báo kết quả một ván (chỉ thành viên): won = trụ tới cuối. Gửi lại cùng key không tính hai lần.
    quizResult({ key, players }) {
      if (typeof key !== 'string' || !QUIZ_KEY.test(key) || !Array.isArray(players) || players.length > 40) return { ok: false, code: 'INVALID' };
      const valid = players.every((player) => player && typeof player === 'object' && typeof player.accountId === 'string'
        && ACCOUNT_ID.test(player.accountId) && typeof player.won === 'boolean');
      if (!valid) return { ok: false, code: 'INVALID' };
      const at = now();
      let saved = 0;
      for (const player of players) {
        saved += query.saveQuiz.run(key, player.accountId, String(player.displayName || '?').slice(0, 40), player.won ? 1 : 0, at).changes;
      }
      if (saved) markBoard();
      return { ok: true, saved };
    },

    // ---- Đấu trí 1–1 ----
    // Máy realtime tạo trận khi người được mời nhận lời. Bên bot không có đề (máy realtime tự định kết quả bot). Gọi lại
    // cùng challengeId trả lại đúng trận cũ (máy realtime gửi lại sau lỗi mạng).
    duelCreate({ challengeId, from, to }) {
      if (typeof challengeId !== 'string' || !CHALLENGE_ID.test(challengeId)) return { ok: false, code: 'INVALID' };
      const sides = { from, to };
      const validSide = (side) => side && typeof side === 'object'
        && (side.bot === true || side.accountId === null || (typeof side.accountId === 'string' && ACCOUNT_ID.test(side.accountId)));
      if (!validSide(from) || !validSide(to) || (from.bot && to.bot)) return { ok: false, code: 'INVALID' };
      const roundsOf = (row) => ({ ...(row.from_round ? { from: row.from_round } : {}), ...(row.to_round ? { to: row.to_round } : {}) });
      const existing = query.duel.get(challengeId);
      if (existing) return { ok: true, rounds: roundsOf(existing), limitMs: BRAIN_LIMITS.duel, total: DUEL_ITEMS };
      const at = now();
      prune(at);
      const seed = random();
      const day = today();
      const rounds = {};
      for (const name of ['from', 'to']) {
        if (sides[name].bot) continue;
        rounds[name] = randomBytes(16).toString('hex');
        query.insertRound.run(rounds[name], sides[name].accountId || null, 'duel', day, seed, 0, at);
      }
      query.insertDuel.run(challengeId, seed, rounds.from || null, rounds.to || null, at);
      return { ok: true, rounds, limitMs: BRAIN_LIMITS.duel, total: DUEL_ITEMS };
    },

    // Kết quả từng bên (null: bên bot). done = đã nộp bài.
    duelStatus(challengeId) {
      if (typeof challengeId !== 'string' || !CHALLENGE_ID.test(challengeId)) return { ok: false, code: 'INVALID' };
      const duel = query.duel.get(challengeId);
      if (!duel) return { ok: false, code: 'ROUND_NOT_FOUND' };
      const side = (roundId) => {
        if (!roundId) return null;
        const row = query.duelResult.get(roundId);
        return row ? { done: true, correct: row.correct, ms: row.ms } : { done: false };
      };
      return { ok: true, from: side(duel.from_round), to: side(duel.to_round) };
    },

    // Kết quả trận cho Bảng vàng Đấu trí (máy realtime phân thắng thua; bên bot không ghi). Chỉ nhận người có đề trong
    // trận đó; gửi lại cùng trận không tính hai lần. outcome: 1 thắng, 0 hòa, -1 thua.
    duelOutcome({ challengeId, players }) {
      if (typeof challengeId !== 'string' || !CHALLENGE_ID.test(challengeId) || !Array.isArray(players) || players.length > 2) {
        return { ok: false, code: 'INVALID' };
      }
      const valid = players.every((player) => player && typeof player === 'object' && typeof player.accountId === 'string'
        && ACCOUNT_ID.test(player.accountId) && [1, 0, -1].includes(player.outcome));
      if (!valid) return { ok: false, code: 'INVALID' };
      const duel = query.duel.get(challengeId);
      if (!duel) return { ok: false, code: 'ROUND_NOT_FOUND' };
      const owners = new Set([duel.from_round, duel.to_round].filter(Boolean)
        .map((roundId) => query.roundOwner.get(roundId)?.account_id).filter(Boolean));
      const at = now();
      let saved = 0;
      for (const player of players) {
        if (!owners.has(player.accountId)) continue;
        saved += query.saveDuelOutcome.run(challengeId, player.accountId, String(player.displayName || '?').slice(0, 40), player.outcome, at).changes;
      }
      if (saved) markBoard();
      return { ok: true, saved };
    },

    // Trang lấy đề của mình bằng mã đề máy realtime gửi riêng. elapsed: thời gian đã trôi từ lúc tạo trận.
    duelProblem({ accountId, roundId }) {
      const round = owned(roundId, accountId);
      if (!round || round.game !== 'duel' || round.finished) return { ok: false, code: 'ROUND_NOT_FOUND' };
      const elapsed = now() - round.created_at;
      if (elapsed > BRAIN_LIMITS.duel + BRAIN_SLACK_MS) return { ok: false, code: 'ROUND_EXPIRED' };
      return { ok: true, problem: buildPuzzle('duel', round.seed).problem, limitMs: BRAIN_LIMITS.duel, elapsed };
    },

    answer({ accountId, displayName, roundId, answers }) {
      const round = owned(roundId, accountId);
      if (!round || round.finished) return { ok: false, code: 'ROUND_NOT_FOUND' };
      if (!Array.isArray(answers)) return { ok: false, code: 'INVALID' };
      // Dùng một lần: gửi lại / gửi song song không tính hai lượt.
      if (!query.finish.run(roundId).changes) return { ok: false, code: 'ROUND_NOT_FOUND' };
      const at = now();
      const elapsed = at - round.created_at;
      const limit = BRAIN_LIMITS[round.game];
      if (limit !== null && elapsed > limit + BRAIN_SLACK_MS) return { ok: false, code: 'ROUND_EXPIRED' };
      const graded = gradePuzzle(round.game, round.seed, answers, elapsed);
      if (!graded.ok) return graded;
      const name = String(displayName || '').slice(0, 40);

      // Đấu trí: chỉ lưu kết quả cho máy realtime phân thắng thua; đáp án trả sau khi nộp để xem lại câu sai.
      if (round.game === 'duel') {
        const ms = Math.round(elapsed);
        query.saveDuelResult.run(roundId, graded.correct, ms, at);
        return { ok: true, game: 'duel', correct: graded.correct, total: DUEL_ITEMS, ms, solution: graded.solution };
      }

      if (round.game === 'iq') {
        const sample = query.iqSample.all(at - IQ_SAMPLE_DAYS * DAY_MS)
          .map((row) => (row.correct * IQ_ITEMS) / Math.max(1, row.total || 20));
        const result = iqIndex(graded.correct, sample);
        query.saveIq.run(accountId || null, name || '?', graded.correct, IQ_ITEMS, result.index, Math.round(elapsed), at);
        if (accountId) markBoard();
        return {
          ok: true, game: 'iq', correct: graded.correct, total: IQ_ITEMS, index: result.index, percent: result.percent, calibrated: result.calibrated,
          // Số câu đúng theo 6 loại (mỗi loại 5 câu) và thời gian làm bài.
          strengths: { ...graded.byKind, seconds: Math.round(elapsed / 1000) },
          solution: graded.solution, best: accountId ? query.iqBest.get(accountId).best : null,
        };
      }

      // Lưu vào ngày của đề: đề bắt đầu trước 0h mà nộp sau 0h vẫn được tính cho hôm đó (không mất lượt vừa làm).
      const extra = !gamesOf(round.day).includes(round.game);
      const member = Boolean(accountId) && !round.practice;
      const previous = member ? query.daily.get(accountId, round.day, round.game)?.points ?? null : null;
      // saved: lần đầu, hoặc cao hơn điểm cao nhất trước đó.
      const saved = member && query.saveDaily.run(accountId, round.day, round.game, graded.points, name || '?', at).changes > 0;
      if (saved) {
        streakCache.delete(accountId);
        markBoard();
      }
      const best = member ? query.daily.get(accountId, round.day, round.game).points : null;
      const day = today();
      const others = extra ? [] : [
        ...query.dayScores.all(round.day, round.game, accountId || '').map((row) => row.points),
        ...botRows(round.day).filter((row) => row.game === round.game).map((row) => row.points),
      ];
      const percent = others.length >= DAILY_PERCENT_MIN ? Math.round(percentileOf(graded.points, others) * 100) : null;
      return {
        ok: true, game: round.game, points: graded.points, correct: graded.correct, wrong: graded.wrong, total: graded.total,
        ...(graded.cells !== undefined ? { cells: graded.cells } : {}), ...(graded.solved !== undefined ? { solved: graded.solved } : {}),
        solution: graded.solution, percent, saved, previous, best, day: round.day, pastDay: round.day !== day, practice: Boolean(round.practice), extra,
        today: accountId ? todayOf(accountId, day) : null, streak: accountId ? streak(accountId) : 0,
      };
    },
  };
}

// Lệnh Telegram của quản trị (webhook đã kiểm tra secret + chat ID): xem / đặt điểm Đề hôm nay của một thành viên.
//   /diemtt <tài_khoản> [ngày]                                  xem điểm 5 trò, tổng, chuỗi ngày, hạng hôm nay
//   /diemtt <tài_khoản> <trò | 1–5 | tatca> <0–100 | xoa> [ngày] đặt (ghi đè) hoặc xóa điểm
// <tài_khoản>: tên đăng nhập hoặc mã a-…; <trò>: mã trò (bells, grid, matrix, space, series, sudoku, math, compare,
// stroop, search) hoặc số thứ tự trong đề ngày đó; [ngày]: YYYY-MM-DD hoặc homqua (mặc định hôm nay theo
// GARDEN_TIMEZONE). Đặt lại cùng điểm cho kết quả như cũ nên Telegram gửi lại tin cũng không sao. Trả câu trả lời hoặc
// null nếu không phải lệnh này.
const BRAIN_COMMAND = /^\/?(?:diemtt|diemtritue)(?:@[A-Za-z0-9_]+)?(?:\s+([\s\S]*))?$/i;
export function brainTelegramCommand(text, options) {
  const match = typeof text === 'string' && BRAIN_COMMAND.exec(text.trim());
  if (!match) return null;
  const usage = 'Cú pháp:\n/diemtt <tài_khoản> — xem điểm Trí tuệ hôm nay\n/diemtt <tài_khoản> <trò | 1–5 | tatca> <0–100 | xoa> [YYYY-MM-DD | homqua] — đặt / xóa điểm';
  const store = options.brain;
  if (!store) return 'Khu Trí tuệ đang tắt trên máy chủ.';
  const tokens = (match[1] || '').trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return usage;
  const target = tokens.shift();
  const account = /^[A-Za-z0-9_.-]{1,80}$/.test(target) ? options.accounts?.findByUsername(target) || options.accounts?.get(target) : null;
  if (!account) return `Không tìm thấy tài khoản: ${target.slice(0, 80)}.`;
  // Ngày (nếu có) nằm cuối lệnh.
  let day = store.today();
  if (tokens.length && /^(\d{4}-\d{2}-\d{2}|homqua|homnay)$/i.test(tokens.at(-1))) {
    const value = tokens.pop().toLowerCase();
    day = value === 'homqua' ? previousDay(day) : value === 'homnay' ? day : value;
  }
  const who = `${account.displayName || '?'} (${account.username || account.id})`;
  const handle = account.username || account.id;
  const describe = (info) => {
    const games = store.gamesOf(info.day);
    const lines = [`🧠 ${who} · đề ngày ${info.day}`];
    for (const item of info.games) {
      const order = games.indexOf(item.game);
      const label = `${order >= 0 ? `${order + 1}.` : '·'} ${GAME_NAMES[item.game] || item.game} (${item.game})`;
      lines.push(`${label}: ${item.points ?? '—'}${item.counted ? '' : ' · không tính'}`);
    }
    const rank = info.rank ? ` · hạng hôm nay ${info.rank.rank}/${info.rank.of}` : '';
    lines.push(`Tổng ${info.total}/${info.count * DAILY_MAX} · ${info.played}/${info.count} trò · chuỗi ${info.streak} ngày${rank}`);
    lines.push(`Đặt điểm: /diemtt ${handle} <trò | 1–5 | tatca> <0–${DAILY_MAX} | xoa>${info.day === store.today() ? '' : ` ${info.day}`}`);
    return lines.join('\n');
  };
  const failure = (result) => {
    if (result.code === 'BAD_DAY') return `Ngày phải dạng YYYY-MM-DD (hoặc homqua), trong ${result.days} ngày gần nhất, không sau hôm nay.`;
    if (result.code === 'BAD_POINTS') return `Điểm phải là số nguyên từ 0 đến ${result.max} (hoặc xoa để xóa).`;
    if (result.code === 'BAD_GAME') {
      return `Trò không có trong đề ngày ${day}. Đề ngày đó: ${result.games.map((game, index) => `${index + 1}. ${game}`).join(' · ')} (hoặc tatca).`;
    }
    return 'Không đọc được tài khoản này.';
  };
  if (!tokens.length) {
    const info = store.adminDay(account.id, day);
    return info.ok ? describe(info) : failure(info);
  }
  if (tokens.length !== 2) return usage;
  const [rawGame, rawPoints] = tokens.map((token) => token.toLowerCase());
  const games = store.gamesOf(day);
  const game = ['tatca', 'all'].includes(rawGame) ? 'all'
    : /^[1-9]$/.test(rawGame) ? games[Number(rawGame) - 1] ?? rawGame
      : rawGame;
  const points = ['xoa', 'xóa', 'del'].includes(rawPoints) ? null : /^\d{1,4}$/.test(rawPoints) ? Number(rawPoints) : NaN;
  const result = store.adminSetDaily({ accountId: account.id, displayName: account.displayName, day, game, points });
  if (!result.ok) return failure(result);
  const changes = result.changes.map((change) => `${GAME_NAMES[change.game] || change.game}: ${change.before ?? '—'} → ${change.after ?? 'đã xóa'}`);
  return `✅ Đã ${points === null ? 'xóa' : 'đặt'} điểm Trí tuệ:\n${changes.join('\n')}\n\n${describe(result)}`;
}

function internalAllowed(req, options) {
  const given = Buffer.from(String(req.headers?.['x-internal-key'] || ''));
  const expected = Buffer.from(internalKey(options.secret || DEFAULT_LOCAL_SECRET));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function handleBrainRequest(req, res, pathname, options) {
  if (pathname === '/internal/brain/quiz') {
    if (!options.brain) return json(req, res, 503, { error: 'brain_disabled' }), true;
    if (!internalAllowed(req, options)) return json(req, res, 403, { error: 'forbidden' }), true;
    if (req.method !== 'POST') return json(req, res, 405, { error: 'method_not_allowed' }), true;
    return json(req, res, 200, { ok: true, items: buildQuizRoom(randomInt(0, 2 ** 32 - 1)) }), true;
  }
  if (pathname === '/internal/brain/quiz/result') {
    if (!options.brain) return json(req, res, 503, { error: 'brain_disabled' }), true;
    if (!internalAllowed(req, options)) return json(req, res, 403, { error: 'forbidden' }), true;
    if (req.method !== 'POST') return json(req, res, 405, { error: 'method_not_allowed' }), true;
    const input = await body(req, res);
    if (!input) return true;
    const result = options.brain.quizResult({ key: input.key, players: input.players });
    return json(req, res, result.ok ? 200 : STATUS[result.code] || 400, result), true;
  }
  if (pathname === '/internal/brain/duel/result') {
    if (!options.brain) return json(req, res, 503, { error: 'brain_disabled' }), true;
    if (!internalAllowed(req, options)) return json(req, res, 403, { error: 'forbidden' }), true;
    if (req.method !== 'POST') return json(req, res, 405, { error: 'method_not_allowed' }), true;
    const input = await body(req, res);
    if (!input) return true;
    const result = options.brain.duelOutcome({ challengeId: input.challengeId, players: input.players });
    return json(req, res, result.ok ? 200 : STATUS[result.code] || 400, result), true;
  }
  if (pathname === '/internal/brain/duel') {
    const store = options.brain;
    if (!store) return json(req, res, 503, { error: 'brain_disabled' }), true;
    if (!internalAllowed(req, options)) return json(req, res, 403, { error: 'forbidden' }), true;
    if (req.method === 'GET') {
      const result = store.duelStatus(new URL(req.url, 'http://local').searchParams.get('challengeId'));
      return json(req, res, result.ok ? 200 : STATUS[result.code] || 400, result), true;
    }
    if (req.method !== 'POST') return json(req, res, 405, { error: 'method_not_allowed' }), true;
    const input = await body(req, res);
    if (!input) return true;
    const result = store.duelCreate({ challengeId: input.challengeId, from: input.from, to: input.to });
    return json(req, res, result.ok ? 200 : STATUS[result.code] || 400, result), true;
  }
  if (pathname !== '/api/v1/brain' && !pathname.startsWith('/api/v1/brain/')) return false;
  const store = options.brain;
  if (!store) return json(req, res, 503, { error: 'brain_disabled' }), true;
  const account = currentAccount(req, options);
  if (pathname === '/api/v1/brain') {
    if (req.method !== 'GET') return json(req, res, 405, { error: 'method_not_allowed' }), true;
    return json(req, res, 200, { pool: BRAIN_GAMES, limits: BRAIN_LIMITS, ...store.view(account?.id) }), true;
  }
  const action = pathname.slice('/api/v1/brain/'.length);
  if (!['round', 'answer', 'duel'].includes(action)) return json(req, res, 404, { error: 'not_found' }), true;
  if (req.method !== 'POST') return json(req, res, 405, { error: 'method_not_allowed' }), true;
  if (!sameOrigin(req)) return json(req, res, 403, { error: 'forbidden_origin' }), true;
  const input = await body(req, res);
  if (!input) return true;
  const who = account ? `account:${account.id}` : `ip:${requestIpHash(req, options)}`;
  if (action === 'round') {
    if (!allow(options, `brain:${who}`, ROUND_LIMIT)) return json(req, res, 429, { ok: false, code: 'RATE_LIMITED' }), true;
    if (input.game === 'iq' && !allow(options, `brain-iq:${who}`, IQ_ROUND_LIMIT)) return json(req, res, 429, { ok: false, code: 'RATE_LIMITED' }), true;
  }
  const accountId = account?.id || null;
  const result = action === 'round' ? store.round({ accountId, game: input.game })
    : action === 'duel' ? store.duelProblem({ accountId, roundId: input.roundId })
      : store.answer({ accountId, displayName: account?.displayName, roundId: input.roundId, answers: input.answers });
  json(req, res, result.ok ? 200 : STATUS[result.code] || 400, result);
  return true;
}
