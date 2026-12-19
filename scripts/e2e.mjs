import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const PORT = 34567;
const BASE = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), "bana-e2e-"));
const dbPath = join(dir, "test.db");

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

async function req(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { res, data };
}

async function waitForHealth() {
  for (let i = 0; i < 50; i += 1) {
    try {
      const { res } = await req("/api/health");
      if (res.ok) return;
    } catch {
      // retry
    }
    await sleep(100);
  }
  throw new Error("server did not start");
}

function keysOf(obj) {
  return Object.keys(obj || {});
}

async function waitForHealthAt(base) {
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await sleep(100);
  }
  throw new Error(`server did not start at ${base}`);
}

async function jsonAt(base, path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json();
  return { res, data };
}

async function runTimerLimitChecks() {
  const timerPort = 34568;
  const timerBase = `http://127.0.0.1:${timerPort}`;
  const timerLimitMs = 1200;
  const timerDb = join(dir, "timer.db");

  function spawnTimerServer() {
    return spawn(process.execPath, ["server/index.js"], {
      env: {
        ...process.env,
        PORT: String(timerPort),
        BANA_DB_PATH: timerDb,
        BANA_TIMER_LIMIT_MS: String(timerLimitMs),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
  }

  let timerChild = spawnTimerServer();
  let timerErr = "";
  timerChild.stderr.on("data", (chunk) => {
    timerErr += chunk.toString();
  });

  try {
    await waitForHealthAt(timerBase);

    const started = await jsonAt(timerBase, "/api/host/timer", {
      method: "POST",
      body: JSON.stringify({ action: "start" }),
    });
    assert(started.data.ok, "short-limit timer should start");
    assert(started.data.timer.running === true, "short-limit timer running after start");
    assert(started.data.timer.limitMs === timerLimitMs, "test server should use shortened timer limit");

    await sleep(timerLimitMs + 500);

    let state = (await jsonAt(timerBase, "/api/state?role=host")).data;
    assert(state.timer.running === false, "timer should auto-stop at the limit");
    assert(state.timer.expired === true, "timer should report expired at the limit");
    assert(state.timer.elapsedMs === timerLimitMs, `timer should freeze at limit, got ${state.timer.elapsedMs}`);

    await sleep(400);
    state = (await jsonAt(timerBase, "/api/state?role=obs")).data;
    assert(state.timer.running === false, "OBS should also see the stopped timer");
    assert(state.timer.elapsedMs === timerLimitMs, "stopped timer must not keep counting");

    const restartAttempt = await jsonAt(timerBase, "/api/host/timer", {
      method: "POST",
      body: JSON.stringify({ action: "start" }),
    });
    assert(restartAttempt.data.timer.running === false, "start after expiry must stay stopped");
    assert(restartAttempt.data.timer.elapsedMs === timerLimitMs, "start after expiry must stay at the limit");

    timerChild.kill("SIGTERM");
    await sleep(200);
    timerChild = spawnTimerServer();
    timerErr = "";
    timerChild.stderr.on("data", (chunk) => {
      timerErr += chunk.toString();
    });
    await waitForHealthAt(timerBase);

    state = (await jsonAt(timerBase, "/api/state?role=host")).data;
    assert(state.timer.running === false, "expired timer should stay stopped after server restart");
    assert(state.timer.elapsedMs === timerLimitMs, "expired timer should stay at the limit after restart");
    assert(state.timer.expired === true, "expired flag should persist after restart");

    const reset = await jsonAt(timerBase, "/api/host/timer", {
      method: "POST",
      body: JSON.stringify({ action: "reset" }),
    });
    assert(reset.data.timer.elapsedMs === 0, "reset should clear the expired timer");
    assert(reset.data.timer.running === false, "reset should leave timer paused");
    assert(reset.data.timer.expired === false, "reset should clear expired flag");

    const startedAgain = await jsonAt(timerBase, "/api/host/timer", {
      method: "POST",
      body: JSON.stringify({ action: "start" }),
    });
    assert(startedAgain.data.timer.running === true, "timer should start again after reset");

    await sleep(300);
    const paused = await jsonAt(timerBase, "/api/host/timer", {
      method: "POST",
      body: JSON.stringify({ action: "pause" }),
    });
    assert(paused.data.timer.running === false, "pause should still work before the limit");
    assert(paused.data.timer.elapsedMs > 0, "pause should keep elapsed time");
    assert(paused.data.timer.elapsedMs < timerLimitMs, "pause before limit should not expire");
    assert(paused.data.timer.expired === false, "paused timer before limit is not expired");
  } catch (err) {
    if (timerErr) console.error(timerErr);
    throw err;
  } finally {
    timerChild.kill("SIGTERM");
  }
}

const child = spawn(process.execPath, ["server/index.js"], {
  env: { ...process.env, PORT: String(PORT), BANA_DB_PATH: dbPath },
  stdio: ["ignore", "pipe", "pipe"],
});

let stderr = "";
child.stderr.on("data", (chunk) => {
  stderr += chunk.toString();
});

try {
  await waitForHealth();

  const submitPage = await fetch(`${BASE}/submit`);
  assert(submitPage.ok, "submit page should load");
  const submitHtml = await submitPage.text();
  assert(!submitHtml.includes("/host"), "submit page must not link to /host");
  assert(!submitHtml.includes("/challenger"), "submit page must not link to /challenger");

  const rootPage = await fetch(`${BASE}/`);
  assert(rootPage.ok, "root submit page should load");
  const rootHtml = await rootPage.text();
  for (const html of [submitHtml, rootHtml]) {
    assert(html.includes("禁詞遊戲 DC 1v1（會員優先！）"), "submit title copy should be updated");
    assert(html.includes("禁詞遊戲再升級！把你們最想看 Bana 與挑戰者講出來的詞丟進來吧！ 說到就輸！！！"), "submit lead copy should be updated");
    assert(html.includes("投稿後會進入共用詞庫，但這裡不會公開完整清單，避免劇透"), "submit spoiler copy should be updated");
    assert(html.includes("🍌⚠ 禁詞注意 🍌⚠　誰會贏到最後"), "submit footer copy should be updated");
    assert(!html.includes("猴子們把你們最想看 Bana 或挑戰者講出來的詞丟進來吧！"), "old submit lead copy should be gone");
    assert(!html.includes("一擊必殺・說到就輸。投稿後會進入共用詞庫"), "old submit description should be gone");
    assert(!html.includes("說到就輸，猴子們手下留情……或不要。"), "old footer copy should be gone");
  }

  const empty = await req("/api/submit", { method: "POST", body: JSON.stringify({ word: "   " }) });
  assert(empty.res.status === 400, "empty submit should fail");

  const tooLong = await req("/api/submit", {
    method: "POST",
    body: JSON.stringify({ word: "這是一個超過十六個字的禁詞測試內容啊" }),
  });
  assert(tooLong.res.status === 400, "too long submit should fail");

  const first = await req("/api/submit", {
    method: "POST",
    body: JSON.stringify({ word: "  測試禁詞  ", nickname: "猴子" }),
  });
  assert(first.data.ok && first.data.message.includes("投稿成功"), "submit should succeed");

  const dup = await req("/api/submit", {
    method: "POST",
    body: JSON.stringify({ word: "測試禁詞" }),
  });
  assert(dup.res.status === 409, "duplicate submit should fail");

  const starterDup = await req("/api/submit", {
    method: "POST",
    body: JSON.stringify({ word: "真的假的" }),
  });
  assert(starterDup.res.status === 409, "starter duplicate should fail");

  const submitState = await req("/api/state?role=submit");
  assert(submitState.data.wordCount >= 21, "pool count should include starter + fan word");
  assert(!("words" in submitState.data), "submit state must not leak word list");

  let   host = (await req("/api/state?role=host")).data;
  const token = host.challengerToken;
  assert(token, "host should expose challenger token");
  assert(host.timer.limitMs === 7 * 60 * 1000, "default timer limit should be 7 minutes");
  assert(host.timer.expired === false, "fresh timer should not be expired");

  const start = await req("/api/host/start-round", { method: "POST", body: "{}" });
  assert(start.data.ok, `start round failed: ${start.data.message}`);

  host = (await req("/api/state?role=host")).data;
  const chall = (await req(`/api/state?role=challenger&token=${token}`)).data;
  const obs = (await req("/api/state?role=obs")).data;

  assert(host.phase === "picking", "phase should be picking");
  assert(Array.isArray(host.challengerCandidates) && host.challengerCandidates.length === 3, "host sees 3 challenger candidates");
  assert(!("banaCandidates" in host), "host must not receive banaCandidates while active");
  assert(!("banaWord" in host), "host must not receive banaWord while active");

  assert(Array.isArray(chall.banaCandidates) && chall.banaCandidates.length === 3, "challenger sees 3 bana candidates");
  assert(!("challengerCandidates" in chall), "challenger must not receive own candidates");
  assert(!("challengerWord" in chall), "challenger must not receive own forbidden word");

  const hostJson = JSON.stringify(host);
  for (const word of chall.banaCandidates) {
    assert(!hostJson.includes(word) || host.challengerCandidates.includes(word), `host leaked bana candidate ${word}`);
  }
  const challJson = JSON.stringify(chall);
  for (const word of host.challengerCandidates) {
    assert(!challJson.includes(word) || chall.banaCandidates.includes(word), `challenger leaked own candidate ${word}`);
  }

  assert(obs.banaCandidates?.length === 3 && obs.challengerCandidates?.length === 3, "OBS should see both candidate sets");

  const hiddenSecretsPage = await fetch(`${BASE}/host`);
  const hostHtml = await hiddenSecretsPage.text();
  assert(hostHtml.includes("👁️ 顯示我的禁詞"), "host page should include the reveal toggle");
  assert(hostHtml.includes("測試鈴聲"), "host page should include a timer bell test button");
  assert(hostHtml.includes("timerStatus"), "host page should include a time-up status");
  assert(!hostHtml.includes(chall.banaCandidates[0]), "host HTML must not embed Bana candidates");

  const defaultHostAgain = (await req("/api/state?role=host")).data;
  assert(!("banaCandidates" in defaultHostAgain), "default host state stays hidden");
  assert(!("banaWord" in defaultHostAgain), "default host state has no own word");

  const revealedPick = await req("/api/host/own-secrets");
  assert(revealedPick.data.ok, "host own-secrets endpoint should work");
  assert(revealedPick.data.banaCandidates?.length === 3, "explicit reveal returns Bana candidates during picking");
  assert(!revealedPick.data.banaWord, "own word is not locked yet");
  for (const word of chall.banaCandidates) {
    assert(revealedPick.data.banaCandidates.includes(word), "revealed candidates should match challenger view");
  }

  const hostWords = await req("/api/host/words");
  const hostWordTexts = hostWords.data.words.map((w) => w.text);
  for (const word of chall.banaCandidates) {
    assert(!hostWordTexts.includes(word), `host word manager leaked Bana candidate ${word}`);
  }

  const pickHost = await req("/api/host/pick", { method: "POST", body: JSON.stringify({ index: 1 }) });
  assert(pickHost.data.ok, "host pick should succeed");

  host = (await req("/api/state?role=host")).data;
  let challAfterHost = (await req(`/api/state?role=challenger&token=${token}`)).data;
  assert(host.challengerWord === host.challengerCandidates[1], "host locked challenger word");
  assert(!("banaWord" in host), "host still must not see own word after picking");
  assert(!("challengerWord" in challAfterHost), "challenger still must not see own word after host pick");

  const pickChall = await req("/api/challenger/pick", {
    method: "POST",
    body: JSON.stringify({ token, index: 2 }),
  });
  assert(pickChall.data.ok, "challenger pick should succeed");

  host = (await req("/api/state?role=host")).data;
  const challPlay = (await req(`/api/state?role=challenger&token=${token}`)).data;
  const obsPlay = (await req("/api/state?role=obs")).data;

  assert(host.phase === "playing", "both picks should start playing");
  assert(host.timer.running === true, "timer should auto-start");
  assert(host.challengerWord, "host sees challenger forbidden word in play");
  assert(!("banaWord" in host), "host must not see own forbidden word during play");
  assert(challPlay.banaWord, "challenger sees Bana forbidden word in play");
  assert(!("challengerWord" in challPlay), "challenger must not see own forbidden word during play");
  assert(obsPlay.banaWord && obsPlay.challengerWord, "OBS sees both locked words");

  const revealedPlay = await req("/api/host/own-secrets");
  assert(revealedPlay.data.banaWord === challPlay.banaWord, "explicit reveal returns Bana locked word during play");
  const hostStillHidden = (await req("/api/state?role=host")).data;
  assert(!("banaWord" in hostStillHidden), "default host projection stays hidden after reveal endpoint is called");
  const challStillBlind = (await req(`/api/state?role=challenger&token=${token}`)).data;
  assert(!("challengerWord" in challStillBlind), "challenger remains blind after host reveal");

  const bust = await req("/api/host/bust", { method: "POST", body: JSON.stringify({ who: "challenger" }) });
  assert(bust.data.ok, "bust should succeed");

  host = (await req("/api/state?role=host")).data;
  const challBust = (await req(`/api/state?role=challenger&token=${token}`)).data;
  assert(host.phase === "bust", "phase bust");
  assert(host.banaWord && host.challengerWord, "host reveal both words after bust");
  assert(challBust.banaWord && challBust.challengerWord, "challenger reveal both words after bust");
  assert(host.winner === "bana", "challenger bust means Bana wins");
  assert(host.banaStreak === 1, "Bana streak should increase");

  const nextRound = await req("/api/host/start-round", { method: "POST", body: "{}" });
  assert(nextRound.data.ok, "second round should start");
  const hostNewRound = (await req("/api/state?role=host")).data;
  assert(hostNewRound.phase === "picking", "new round enters picking");
  assert(!("banaCandidates" in hostNewRound), "new round auto-hides Bana candidates from default host state");
  assert(!("banaWord" in hostNewRound), "new round auto-hides Bana word from default host state");
  const newSecrets = await req("/api/host/own-secrets");
  assert(newSecrets.data.banaCandidates?.length === 3, "reveal endpoint still works on the new round");
  const challNewRound = (await req(`/api/state?role=challenger&token=${token}`)).data;
  assert(!("challengerCandidates" in challNewRound), "challenger stays blind on the new round");
  assert(!("challengerWord" in challNewRound), "challenger still cannot see own word on the new round");

  const oldToken = token;
  const rotated = await req("/api/host/rotate-token", { method: "POST", body: "{}" });
  assert(rotated.data.challengerToken && rotated.data.challengerToken !== oldToken, "token should rotate");
  const stale = (await req(`/api/state?role=challenger&token=${oldToken}`)).data;
  assert(stale.invalidToken === true, "old token must be rejected");
  const fresh = (await req(`/api/state?role=challenger&token=${rotated.data.challengerToken}`)).data;
  assert(!fresh.invalidToken, "new token should work");

  const next = await req("/api/host/next-challenger", {
    method: "POST",
    body: JSON.stringify({ name: "小華", keepBanaStreak: true }),
  });
  assert(next.data.ok, "next challenger should succeed");
  host = (await req("/api/state?role=host")).data;
  assert(host.challengerName === "小華", "challenger name updated");
  assert(host.banaStreak === 1, "Bana streak kept");
  assert(host.challengerStreak === 0, "challenger streak reset");
  assert(host.challengerToken !== rotated.data.challengerToken, "next challenger rotates token");

  const obsPage = await fetch(`${BASE}/obs`);
  const obsHtml = await obsPage.text();
  assert(obsHtml.includes("background: transparent") || (await fetch(`${BASE}/css/obs.css`).then((r) => r.text())).includes("background: transparent"), "OBS must be transparent");
  assert(!obsHtml.includes("Live2D"), "OBS must not include Live2D placeholder");
  assert(!obsHtml.includes("聊天室"), "OBS must not include fake chat");

  await runTimerLimitChecks();

  console.log("E2E passed");
  console.log("checked keys host", keysOf(host));
} catch (err) {
  console.error("E2E failed:", err.message);
  if (stderr) console.error(stderr);
  process.exitCode = 1;
} finally {
  child.kill("SIGTERM");
  rmSync(dir, { recursive: true, force: true });
}
