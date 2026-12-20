const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Database = require("better-sqlite3");

const STARTER_WORDS = [
  "真的假的",
  "哈哈哈",
  "其實",
  "那個",
  "完蛋",
  "笑死",
  "對啊",
  "超好笑",
  "等一下",
  "不是啦",
  "救命",
  "好扯",
  "我跟你說",
  "什麼意思",
  "感覺",
  "好像",
  "拜託",
  "沒關係",
  "怎麼可能",
  "太誇張",
];

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = process.env.BANA_DB_PATH || path.join(DATA_DIR, "bana.db");

function ensureDir() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
}

function openDb() {
  ensureDir();
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS words (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      text TEXT NOT NULL UNIQUE,
      nickname TEXT,
      builtin INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS used_words (
      text TEXT PRIMARY KEY
    );
    CREATE TABLE IF NOT EXISTS kv (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "match" (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      bana_score INTEGER NOT NULL DEFAULT 0,
      challenger_score INTEGER NOT NULL DEFAULT 0
    );
  `);
  ensureMatchScoreColumns(db);
  return db;
}

function tableColumns(database, table) {
  return database.prepare(`PRAGMA table_info("${table}")`).all().map((col) => col.name);
}

function ensureMatchScoreColumns(database) {
  const cols = new Set(tableColumns(database, "match"));
  if (!cols.has("bana_score")) {
    database.exec('ALTER TABLE "match" ADD COLUMN bana_score INTEGER NOT NULL DEFAULT 0');
  }
  if (!cols.has("challenger_score")) {
    database.exec('ALTER TABLE "match" ADD COLUMN challenger_score INTEGER NOT NULL DEFAULT 0');
  }
  const row = database.prepare('SELECT id FROM "match" WHERE id = 1').get();
  if (!row) {
    database.prepare('INSERT INTO "match" (id, bana_score, challenger_score) VALUES (1, 0, 0)').run();
  }
}

const db = openDb();

const stmts = {
  countWords: db.prepare("SELECT COUNT(*) AS n FROM words"),
  listWords: db.prepare(
    "SELECT id, text, nickname, builtin, created_at AS createdAt FROM words ORDER BY builtin DESC, id ASC"
  ),
  getWordByText: db.prepare("SELECT id, text FROM words WHERE text = ?"),
  insertWord: db.prepare(
    "INSERT INTO words (text, nickname, builtin, created_at) VALUES (?, ?, ?, ?)"
  ),
  insertBuiltinIgnore: db.prepare(
    "INSERT OR IGNORE INTO words (text, nickname, builtin, created_at) VALUES (?, NULL, 1, ?)"
  ),
  deleteWord: db.prepare("DELETE FROM words WHERE id = ?"),
  allWordTexts: db.prepare("SELECT text FROM words"),
  usedTexts: db.prepare("SELECT text FROM used_words"),
  markUsed: db.prepare("INSERT OR IGNORE INTO used_words (text) VALUES (?)"),
  clearUsed: db.prepare("DELETE FROM used_words"),
  getKv: db.prepare("SELECT value FROM kv WHERE key = ?"),
  setKv: db.prepare(
    "INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ),
  getMatchScores: db.prepare(
    'SELECT bana_score AS banaScore, challenger_score AS challengerScore FROM "match" WHERE id = 1'
  ),
  setMatchScores: db.prepare(
    'INSERT INTO "match" (id, bana_score, challenger_score) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET bana_score = excluded.bana_score, challenger_score = excluded.challenger_score'
  ),
};

function clampScore(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.floor(n));
}

function now() {
  return Date.now();
}

function newToken() {
  return crypto.randomBytes(12).toString("hex");
}

function defaultMatch() {
  return {
    challengerName: "阿明",
    challengerToken: newToken(),
    round: 0,
    banaStreak: 0,
    challengerStreak: 0,
    banaScore: 0,
    challengerScore: 0,
    phase: "idle",
    challengerCandidates: [],
    banaCandidates: [],
    challengerWord: null,
    banaWord: null,
    busted: null,
    winner: null,
    noRepeat: true,
    timerElapsedMs: 0,
    timerRunning: false,
    timerStartedAt: null,
  };
}

function seedStarters() {
  const ts = now();
  const insertMany = db.transaction(() => {
    for (const text of STARTER_WORDS) {
      stmts.insertBuiltinIgnore.run(text, ts);
    }
  });
  insertMany();
}

function scoresFromTable() {
  const row = stmts.getMatchScores.get();
  if (!row) return { banaScore: 0, challengerScore: 0 };
  return {
    banaScore: clampScore(row.banaScore),
    challengerScore: clampScore(row.challengerScore),
  };
}

function applyPersistedScores(match, parsed) {
  const tableScores = scoresFromTable();
  const jsonHasScores =
    parsed &&
    (Object.prototype.hasOwnProperty.call(parsed, "banaScore") ||
      Object.prototype.hasOwnProperty.call(parsed, "challengerScore"));
  if (jsonHasScores) {
    match.banaScore = clampScore(parsed.banaScore ?? match.banaScore);
    match.challengerScore = clampScore(parsed.challengerScore ?? match.challengerScore);
  } else {
    match.banaScore = tableScores.banaScore;
    match.challengerScore = tableScores.challengerScore;
  }
  return match;
}

function loadMatch() {
  const row = stmts.getKv.get("match");
  if (!row) {
    const match = applyPersistedScores(defaultMatch(), null);
    saveMatch(match);
    return match;
  }
  try {
    const parsed = JSON.parse(row.value);
    return applyPersistedScores({ ...defaultMatch(), ...parsed }, parsed);
  } catch {
    const match = applyPersistedScores(defaultMatch(), null);
    saveMatch(match);
    return match;
  }
}

function saveMatch(match) {
  match.banaScore = clampScore(match.banaScore);
  match.challengerScore = clampScore(match.challengerScore);
  stmts.setKv.run("match", JSON.stringify(match));
  stmts.setMatchScores.run(match.banaScore, match.challengerScore);
}

function init() {
  seedStarters();
  const match = loadMatch();
  if (match.timerRunning && match.timerStartedAt) {
    match.timerElapsedMs += Math.max(0, now() - match.timerStartedAt);
    match.timerStartedAt = now();
    saveMatch(match);
  }
  return match;
}

function countWords() {
  return stmts.countWords.get().n;
}

function listWords() {
  return stmts.listWords.all().map((row) => ({
    ...row,
    builtin: Boolean(row.builtin),
  }));
}

function allWordTexts() {
  return stmts.allWordTexts.all().map((row) => row.text);
}

function usedWordSet() {
  return new Set(stmts.usedTexts.all().map((row) => row.text));
}

function addWord(text, nickname, builtin = false) {
  const existing = stmts.getWordByText.get(text);
  if (existing) {
    return { ok: false, error: "duplicate" };
  }
  const info = stmts.insertWord.run(text, nickname || null, builtin ? 1 : 0, now());
  return { ok: true, id: Number(info.lastInsertRowid) };
}

function deleteWord(id) {
  const info = stmts.deleteWord.run(id);
  return info.changes > 0;
}

function restoreStarters() {
  seedStarters();
  stmts.clearUsed.run();
}

function markUsed(texts) {
  const tx = db.transaction((items) => {
    for (const text of items) stmts.markUsed.run(text);
  });
  tx(texts);
}

function clearUsed() {
  stmts.clearUsed.run();
}

module.exports = {
  STARTER_WORDS,
  DB_PATH,
  newToken,
  defaultMatch,
  init,
  countWords,
  listWords,
  allWordTexts,
  usedWordSet,
  addWord,
  deleteWord,
  restoreStarters,
  markUsed,
  clearUsed,
  loadMatch,
  saveMatch,
};
