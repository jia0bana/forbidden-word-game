const path = require("path");
const express = require("express");
const game = require("./game");

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, "..", "public");

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));
app.use(express.urlencoded({ extended: false }));

const clients = new Set();

function sendEvent(client, payload) {
  client.res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function projectFor(client) {
  return game.safeProject(client.role, client.token);
}

function broadcast() {
  for (const client of clients) {
    try {
      sendEvent(client, projectFor(client));
    } catch (err) {
      console.error("SSE projection failed", err);
    }
  }
}

function addClient(req, res, role, token) {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  const client = { req, res, role, token };
  clients.add(client);
  sendEvent(client, projectFor(client));

  const heartbeat = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(heartbeat);
    }
  }, 15000);

  req.on("close", () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
}

function jsonOk(res, extra = {}) {
  res.json({ ok: true, ...extra });
}

function jsonErr(res, result) {
  res.status(result.status || 400).json({
    ok: false,
    message: result.message || "操作失敗",
  });
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "bana-forbidden-word-dc-1v1" });
});

app.get("/api/state", (req, res) => {
  const role = String(req.query.role || "submit");
  const token = req.query.token ? String(req.query.token) : "";
  if (!["submit", "host", "challenger", "obs"].includes(role)) {
    return res.status(400).json({ ok: false, message: "未知角色" });
  }
  res.json(game.safeProject(role, token));
});

app.get("/api/events", (req, res) => {
  const role = String(req.query.role || "submit");
  const token = req.query.token ? String(req.query.token) : "";
  if (!["submit", "host", "challenger", "obs"].includes(role)) {
    return res.status(400).json({ ok: false, message: "未知角色" });
  }
  addClient(req, res, role, token);
});

app.post("/api/submit", (req, res) => {
  const result = game.submitWord(req.body?.word, req.body?.nickname);
  if (!result.ok) return jsonErr(res, result);
  broadcast();
  jsonOk(res, { message: result.message, wordCount: result.wordCount });
});

app.get("/api/host/words", (_req, res) => {
  res.json({ ok: true, ...game.listHostWords() });
});

app.get("/api/host/own-secrets", (_req, res) => {
  res.json(game.hostOwnSecrets());
});

app.post("/api/host/words", (req, res) => {
  const result = game.hostAddWord(req.body?.word);
  if (!result.ok) return jsonErr(res, result);
  broadcast();
  jsonOk(res, result);
});

app.delete("/api/host/words/:id", (req, res) => {
  const result = game.hostDeleteWord(req.params.id);
  if (!result.ok) return jsonErr(res, result);
  broadcast();
  jsonOk(res, result);
});

app.post("/api/host/words/restore", (_req, res) => {
  const result = game.hostRestoreStarters();
  broadcast();
  jsonOk(res, result);
});

app.post("/api/host/settings", (req, res) => {
  if (typeof req.body?.noRepeat === "boolean") {
    game.setNoRepeat(req.body.noRepeat);
  }
  if (typeof req.body?.challengerName === "string") {
    const named = game.setChallengerName(req.body.challengerName);
    if (!named.ok) return jsonErr(res, named);
  }
  broadcast();
  jsonOk(res, { noRepeat: game.getMatch().noRepeat, challengerName: game.getMatch().challengerName });
});

app.post("/api/host/start-round", (_req, res) => {
  const result = game.startRound();
  if (!result.ok) return jsonErr(res, result);
  broadcast();
  jsonOk(res);
});

app.post("/api/host/pick", (req, res) => {
  const result = game.hostPick(req.body?.index);
  if (!result.ok) return jsonErr(res, result);
  broadcast();
  jsonOk(res);
});

app.post("/api/host/bust", (req, res) => {
  const result = game.bust(req.body?.who);
  if (!result.ok) return jsonErr(res, result);
  broadcast();
  jsonOk(res);
});

app.post("/api/host/score", (req, res) => {
  const body = req.body || {};
  const result = body.reset
    ? game.resetScores()
    : game.adjustScore(body.side, body.delta);
  if (!result.ok) return jsonErr(res, result);
  broadcast();
  jsonOk(res, {
    banaScore: result.banaScore,
    challengerScore: result.challengerScore,
  });
});

app.post("/api/host/timer", (req, res) => {
  const result = game.timerControl(req.body?.action);
  if (!result.ok) return jsonErr(res, result);
  broadcast();
  jsonOk(res, { timer: result.timer });
});

app.post("/api/host/rotate-token", (_req, res) => {
  const result = game.rotateToken();
  broadcast();
  jsonOk(res, result);
});

app.post("/api/host/next-challenger", (req, res) => {
  const resetScore = req.body?.resetScore === undefined ? false : Boolean(req.body.resetScore);
  const result = game.nextChallenger(req.body?.name, Boolean(req.body?.keepBanaStreak), resetScore);
  if (!result.ok) return jsonErr(res, result);
  broadcast();
  jsonOk(res, result);
});

app.post("/api/challenger/pick", (req, res) => {
  const token = String(req.body?.token || req.query.token || "");
  const result = game.challengerPick(token, req.body?.index);
  if (!result.ok) return jsonErr(res, result);
  broadcast();
  jsonOk(res);
});

app.get(["/", "/submit"], (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "submit.html"));
});

app.get("/host", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "host.html"));
});

app.get("/obs", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "obs.html"));
});

app.get("/challenger/:token", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "challenger.html"));
});

app.get("/challenger", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "challenger.html"));
});

app.use(express.static(PUBLIC_DIR, { index: false, fallthrough: true }));

app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ ok: false, message: "找不到這個 API" });
  }
  res.status(404).send("找不到這個頁面");
});

setInterval(() => {
  const stoppedAtLimit = game.syncTimerLimit();
  const match = game.getMatch();
  if (match.timerRunning || stoppedAtLimit) broadcast();
}, 250);

app.listen(PORT, "0.0.0.0", () => {
  console.log(`蕉バナ 禁詞遊戲 DC 1v1 已啟動：http://127.0.0.1:${PORT}`);
});
