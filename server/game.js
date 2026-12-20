const db = require("./db");

const MAX_WORD_LEN = 16;
const MAX_NICK_LEN = 16;
const MAX_NAME_LEN = 16;
const DEFAULT_TIMER_LIMIT_MS = 7 * 60 * 1000;

function readTimerLimitMs() {
  const raw = Number(process.env.BANA_TIMER_LIMIT_MS);
  if (Number.isFinite(raw) && raw > 0) return Math.floor(raw);
  return DEFAULT_TIMER_LIMIT_MS;
}

const TIMER_LIMIT_MS = readTimerLimitMs();

let match = db.init();

function persist() {
  db.saveMatch(match);
}

function graphemeLength(text) {
  return [...text].length;
}

function normalizeWord(raw) {
  return String(raw ?? "")
    .replace(/\u3000/g, " ")
    .trim();
}

function normalizeName(raw, fallback = "") {
  const text = String(raw ?? "")
    .replace(/\u3000/g, " ")
    .trim();
  return text || fallback;
}

function rawElapsedMs() {
  if (!match.timerRunning || !match.timerStartedAt) return match.timerElapsedMs || 0;
  return (match.timerElapsedMs || 0) + Math.max(0, Date.now() - match.timerStartedAt);
}

function currentElapsedMs() {
  return Math.min(rawElapsedMs(), TIMER_LIMIT_MS);
}

function timerExpired() {
  return currentElapsedMs() >= TIMER_LIMIT_MS;
}

function syncTimerLimit() {
  if (!match.timerRunning) {
    if ((match.timerElapsedMs || 0) > TIMER_LIMIT_MS) {
      match.timerElapsedMs = TIMER_LIMIT_MS;
      persist();
      return true;
    }
    return false;
  }
  if (rawElapsedMs() < TIMER_LIMIT_MS) return false;
  match.timerElapsedMs = TIMER_LIMIT_MS;
  match.timerRunning = false;
  match.timerStartedAt = null;
  persist();
  return true;
}

function snapshotTimer() {
  syncTimerLimit();
  const elapsedMs = currentElapsedMs();
  return {
    elapsedMs,
    running: Boolean(match.timerRunning),
    serverNow: Date.now(),
    limitMs: TIMER_LIMIT_MS,
    expired: elapsedMs >= TIMER_LIMIT_MS,
  };
}

function streakLabel() {
  if (match.banaStreak > 0) return `🔥 Bana ${match.banaStreak} 連勝`;
  if (match.challengerStreak > 0) {
    return `🔥 ${match.challengerName} ${match.challengerStreak} 連勝`;
  }
  return "尚無連勝";
}

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pauseTimerInternal() {
  if (!match.timerRunning) {
    syncTimerLimit();
    return;
  }
  match.timerElapsedMs = currentElapsedMs();
  match.timerRunning = false;
  match.timerStartedAt = null;
}

function startTimerInternal() {
  syncTimerLimit();
  if (match.timerRunning) return;
  if (timerExpired()) {
    match.timerElapsedMs = TIMER_LIMIT_MS;
    match.timerRunning = false;
    match.timerStartedAt = null;
    return;
  }
  match.timerRunning = true;
  match.timerStartedAt = Date.now();
}

function resetTimerInternal() {
  match.timerElapsedMs = 0;
  match.timerRunning = false;
  match.timerStartedAt = null;
}

function publicBase() {
  return {
    phase: match.phase,
    round: match.round,
    challengerName: match.challengerName,
    banaStreak: match.banaStreak,
    challengerStreak: match.challengerStreak,
    banaScore: match.banaScore || 0,
    challengerScore: match.challengerScore || 0,
    streakLabel: streakLabel(),
    timer: snapshotTimer(),
    busted: match.phase === "bust" ? match.busted : null,
    winner: match.phase === "bust" ? match.winner : null,
    wordCount: db.countWords(),
    noRepeat: Boolean(match.noRepeat),
    hostLocked: Boolean(match.challengerWord),
    challengerLocked: Boolean(match.banaWord),
  };
}

function projectSubmit() {
  return {
    role: "submit",
    wordCount: db.countWords(),
  };
}

function projectHost() {
  const payload = {
    ...publicBase(),
    role: "host",
    challengerToken: match.challengerToken,
  };

  if (match.phase === "picking") {
    payload.challengerCandidates = [...match.challengerCandidates];
    if (match.challengerWord) payload.challengerWord = match.challengerWord;
  } else if (match.phase === "playing") {
    payload.challengerWord = match.challengerWord;
  } else if (match.phase === "bust") {
    payload.challengerWord = match.challengerWord;
    payload.banaWord = match.banaWord;
    payload.challengerCandidates = [...match.challengerCandidates];
    payload.banaCandidates = [...match.banaCandidates];
  }

  return payload;
}

function projectChallenger(token) {
  if (!token || token !== match.challengerToken) {
    return { role: "challenger", invalidToken: true };
  }

  const payload = {
    ...publicBase(),
    role: "challenger",
  };

  if (match.phase === "picking") {
    payload.banaCandidates = [...match.banaCandidates];
    if (match.banaWord) payload.banaWord = match.banaWord;
  } else if (match.phase === "playing") {
    payload.banaWord = match.banaWord;
  } else if (match.phase === "bust") {
    payload.challengerWord = match.challengerWord;
    payload.banaWord = match.banaWord;
    payload.challengerCandidates = [...match.challengerCandidates];
    payload.banaCandidates = [...match.banaCandidates];
  }

  return payload;
}

function projectObs() {
  const payload = {
    ...publicBase(),
    role: "obs",
  };

  if (match.phase === "picking") {
    payload.challengerCandidates = [...match.challengerCandidates];
    payload.banaCandidates = [...match.banaCandidates];
    if (match.challengerWord) payload.challengerWord = match.challengerWord;
    if (match.banaWord) payload.banaWord = match.banaWord;
  } else if (match.phase === "playing" || match.phase === "bust") {
    payload.challengerWord = match.challengerWord;
    payload.banaWord = match.banaWord;
  }

  return payload;
}

function project(role, token) {
  if (role === "host") return projectHost();
  if (role === "challenger") return projectChallenger(token);
  if (role === "obs") return projectObs();
  return projectSubmit();
}

function assertNoSecretLeak(role, payload) {
  const json = JSON.stringify(payload);
  if (role === "host" && (match.phase === "picking" || match.phase === "playing")) {
    for (const word of match.banaCandidates) {
      if (word && json.includes(JSON.stringify(word)) && word !== match.challengerWord) {
        // Candidate strings could theoretically overlap with the challenger's locked word.
      }
    }
    if (payload.banaCandidates) {
      throw new Error("host payload leaked banaCandidates");
    }
    if (payload.banaWord) {
      throw new Error("host payload leaked banaWord");
    }
  }
  if (role === "challenger" && (match.phase === "picking" || match.phase === "playing")) {
    if (payload.challengerCandidates) {
      throw new Error("challenger payload leaked challengerCandidates");
    }
    if (payload.challengerWord) {
      throw new Error("challenger payload leaked challengerWord");
    }
  }
}

function safeProject(role, token) {
  const payload = project(role, token);
  assertNoSecretLeak(role, payload);
  return payload;
}

function submitWord(rawWord, rawNickname) {
  const text = normalizeWord(rawWord);
  const nickname = normalizeName(rawNickname).slice(0, MAX_NICK_LEN) || null;

  if (!text) return { ok: false, status: 400, message: "請先輸入禁詞再投稿喔！" };
  if (graphemeLength(text) > MAX_WORD_LEN) {
    return { ok: false, status: 400, message: `禁詞最多 ${MAX_WORD_LEN} 個字喔！` };
  }
  if (nickname && graphemeLength(nickname) > MAX_NICK_LEN) {
    return { ok: false, status: 400, message: `暱稱最多 ${MAX_NICK_LEN} 個字喔！` };
  }

  const result = db.addWord(text, nickname, false);
  if (!result.ok) {
    return { ok: false, status: 409, message: "這個詞已經在詞庫裡囉，換一個試試！" };
  }
  persist();
  return { ok: true, message: "投稿成功！🍌", wordCount: db.countWords() };
}

function hostAddWord(rawWord) {
  const text = normalizeWord(rawWord);
  if (!text) return { ok: false, status: 400, message: "請輸入要新增的禁詞" };
  if (graphemeLength(text) > MAX_WORD_LEN) {
    return { ok: false, status: 400, message: `禁詞最多 ${MAX_WORD_LEN} 個字` };
  }
  const result = db.addWord(text, "主播新增", false);
  if (!result.ok) return { ok: false, status: 409, message: "詞庫裡已經有這個詞了" };
  persist();
  return { ok: true, words: db.listWords(), wordCount: db.countWords() };
}

function hostDeleteWord(id) {
  const num = Number(id);
  if (!Number.isInteger(num) || num <= 0) {
    return { ok: false, status: 400, message: "找不到這個詞" };
  }
  const ok = db.deleteWord(num);
  if (!ok) return { ok: false, status: 404, message: "找不到這個詞" };
  persist();
  return { ok: true, words: db.listWords(), wordCount: db.countWords() };
}

function hostRestoreStarters() {
  db.restoreStarters();
  persist();
  return { ok: true, words: db.listWords(), wordCount: db.countWords() };
}

function setNoRepeat(value) {
  match.noRepeat = Boolean(value);
  persist();
  return { ok: true, noRepeat: match.noRepeat };
}

function setChallengerName(raw) {
  const name = normalizeName(raw, "阿明");
  if (graphemeLength(name) > MAX_NAME_LEN) {
    return { ok: false, status: 400, message: `挑戰者名稱最多 ${MAX_NAME_LEN} 個字` };
  }
  match.challengerName = name;
  persist();
  return { ok: true, challengerName: match.challengerName };
}

function drawPool() {
  const all = db.allWordTexts();
  if (all.length < 6) {
    return { ok: false, message: "詞庫至少要有 6 個不重複的禁詞才能開局！" };
  }

  let pool = all;
  if (match.noRepeat) {
    const used = db.usedWordSet();
    const unused = all.filter((word) => !used.has(word));
    if (unused.length >= 6) pool = unused;
  }

  const picked = shuffle(pool).slice(0, 6);
  return {
    ok: true,
    challengerCandidates: picked.slice(0, 3),
    banaCandidates: picked.slice(3, 6),
    drawn: picked,
  };
}

function startRound() {
  if (match.phase === "picking" || match.phase === "playing") {
    return { ok: false, status: 409, message: "這一局還在進行中，先結束再抽下一局！" };
  }

  const drawn = drawPool();
  if (!drawn.ok) return { ok: false, status: 400, message: drawn.message };

  match.round += 1;
  match.phase = "picking";
  match.challengerCandidates = drawn.challengerCandidates;
  match.banaCandidates = drawn.banaCandidates;
  match.challengerWord = null;
  match.banaWord = null;
  match.busted = null;
  match.winner = null;
  resetTimerInternal();
  if (match.noRepeat) db.markUsed(drawn.drawn);
  persist();
  return { ok: true };
}

function maybeBeginPlay() {
  if (match.phase === "picking" && match.challengerWord && match.banaWord) {
    match.phase = "playing";
    resetTimerInternal();
    startTimerInternal();
  }
}

function hostPick(index) {
  if (match.phase !== "picking") {
    return { ok: false, status: 409, message: "現在不是選詞時間" };
  }
  if (match.challengerWord) {
    return { ok: false, status: 409, message: "挑戰者的禁詞已經鎖定了" };
  }
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i > 2 || !match.challengerCandidates[i]) {
    return { ok: false, status: 400, message: "請選擇其中一個候選詞" };
  }
  match.challengerWord = match.challengerCandidates[i];
  maybeBeginPlay();
  persist();
  return { ok: true };
}

function challengerPick(token, index) {
  if (!token || token !== match.challengerToken) {
    return { ok: false, status: 403, message: "這組挑戰者連結已結束，請跟 Bana 拿新連結" };
  }
  if (match.phase !== "picking") {
    return { ok: false, status: 409, message: "現在不是選詞時間" };
  }
  if (match.banaWord) {
    return { ok: false, status: 409, message: "你已經幫 Bana 選好禁詞了" };
  }
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i > 2 || !match.banaCandidates[i]) {
    return { ok: false, status: 400, message: "請選擇其中一個候選詞" };
  }
  match.banaWord = match.banaCandidates[i];
  maybeBeginPlay();
  persist();
  return { ok: true };
}

function bust(who) {
  if (match.phase !== "playing") {
    return { ok: false, status: 409, message: "現在還沒進入對戰，不能判定踩雷" };
  }
  if (who !== "bana" && who !== "challenger") {
    return { ok: false, status: 400, message: "踩雷對象不正確" };
  }

  pauseTimerInternal();
  match.phase = "bust";
  match.busted = who;
  if (who === "bana") {
    match.winner = "challenger";
    match.challengerStreak += 1;
    match.banaStreak = 0;
    match.challengerScore = (match.challengerScore || 0) + 1;
  } else {
    match.winner = "bana";
    match.banaStreak += 1;
    match.challengerStreak = 0;
    match.banaScore = (match.banaScore || 0) + 1;
  }
  persist();
  return { ok: true };
}

function clampScore(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.floor(n));
}

function adjustScore(side, delta) {
  if (side !== "bana" && side !== "challenger") {
    return { ok: false, status: 400, message: "比分對象不正確" };
  }
  const step = Number(delta);
  if (step !== 1 && step !== -1) {
    return { ok: false, status: 400, message: "比分只能 +1 或 -1" };
  }
  if (side === "bana") {
    match.banaScore = clampScore((match.banaScore || 0) + step);
  } else {
    match.challengerScore = clampScore((match.challengerScore || 0) + step);
  }
  persist();
  return {
    ok: true,
    banaScore: match.banaScore,
    challengerScore: match.challengerScore,
  };
}

function resetScores() {
  match.banaScore = 0;
  match.challengerScore = 0;
  persist();
  return { ok: true, banaScore: 0, challengerScore: 0 };
}

function timerControl(action) {
  if (action === "start") startTimerInternal();
  else if (action === "pause") pauseTimerInternal();
  else if (action === "reset") resetTimerInternal();
  else return { ok: false, status: 400, message: "未知的計時操作" };
  persist();
  return { ok: true, timer: snapshotTimer() };
}

function rotateToken() {
  match.challengerToken = db.newToken();
  persist();
  return { ok: true, challengerToken: match.challengerToken };
}

function nextChallenger(rawName, keepBanaStreak, resetScore = false) {
  const name = normalizeName(rawName, "");
  if (!name) return { ok: false, status: 400, message: "請輸入下一位挑戰者的名字" };
  if (graphemeLength(name) > MAX_NAME_LEN) {
    return { ok: false, status: 400, message: `挑戰者名稱最多 ${MAX_NAME_LEN} 個字` };
  }

  pauseTimerInternal();
  match.challengerName = name;
  match.challengerStreak = 0;
  if (!keepBanaStreak) match.banaStreak = 0;
  if (resetScore) {
    match.banaScore = 0;
    match.challengerScore = 0;
  }
  match.round = 0;
  match.phase = "idle";
  match.challengerCandidates = [];
  match.banaCandidates = [];
  match.challengerWord = null;
  match.banaWord = null;
  match.busted = null;
  match.winner = null;
  resetTimerInternal();
  match.challengerToken = db.newToken();
  persist();
  return { ok: true, challengerToken: match.challengerToken, challengerName: match.challengerName };
}

function getMatch() {
  return match;
}

function hostOwnSecrets() {
  const payload = {
    ok: true,
    phase: match.phase,
    round: match.round,
  };

  if (match.phase === "picking") {
    payload.banaCandidates = [...match.banaCandidates];
    if (match.banaWord) payload.banaWord = match.banaWord;
  } else if (match.phase === "playing" || match.phase === "bust") {
    payload.banaWord = match.banaWord;
    if (match.phase === "bust") payload.banaCandidates = [...match.banaCandidates];
  }

  return payload;
}

function listHostWords() {
  const hidden = new Set();
  if (match.phase === "picking" || match.phase === "playing") {
    for (const word of match.banaCandidates) hidden.add(word);
    if (match.banaWord) hidden.add(match.banaWord);
  }
  return {
    words: db.listWords().filter((word) => !hidden.has(word.text)),
    wordCount: db.countWords(),
    noRepeat: Boolean(match.noRepeat),
    usedCount: db.usedWordSet().size,
    hiddenSecretCount: hidden.size,
  };
}

function reloadFromDisk() {
  match = db.loadMatch();
  syncTimerLimit();
  return match;
}

syncTimerLimit();

module.exports = {
  MAX_WORD_LEN,
  TIMER_LIMIT_MS,
  DEFAULT_TIMER_LIMIT_MS,
  submitWord,
  hostAddWord,
  hostDeleteWord,
  hostRestoreStarters,
  setNoRepeat,
  setChallengerName,
  startRound,
  hostPick,
  challengerPick,
  bust,
  adjustScore,
  resetScores,
  timerControl,
  rotateToken,
  nextChallenger,
  project,
  safeProject,
  getMatch,
  listHostWords,
  hostOwnSecrets,
  snapshotTimer,
  persist,
  reloadFromDisk,
  syncTimerLimit,
};
