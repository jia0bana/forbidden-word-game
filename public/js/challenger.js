(function () {
  document.getElementById("hazardTrack").innerHTML = Array.from(
    { length: 12 },
    () => `<span class="hazard-badge">🍌⚠ 禁詞注意 🍌⚠</span>`
  ).join("");

  const token = decodeURIComponent((location.pathname.split("/")[2] || "").trim());
  const ended = document.getElementById("ended");
  const app = document.getElementById("app");
  const toast = document.getElementById("toast");
  let latest = null;
  let receivedAt = Date.now();
  let source = null;

  function showEnded() {
    ended.hidden = false;
    app.hidden = true;
    if (source) source.close();
  }

  function phaseLabel(data) {
    if (data.phase === "idle") return "等待 Bana 開局";
    if (data.phase === "picking") {
      return data.challengerLocked ? "已幫 Bana 選好，等待她鎖定你的禁詞…" : "請幫 Bana 選一個禁詞";
    }
    if (data.phase === "playing") return "對戰中！誘導 Bana 說出她的禁詞";
    if (data.phase === "bust") {
      return data.winner === "challenger" ? "你贏了！Bana 踩雷" : "這局 Bana 守住了";
    }
    return data.phase;
  }

  function renderPicks(data) {
    const grid = document.getElementById("pickGrid");
    grid.innerHTML = "";
    (data.banaCandidates || []).forEach((word, index) => {
      const btn = document.createElement("button");
      btn.className = "pick-card" + (data.banaWord === word ? " locked" : "");
      btn.textContent = word;
      btn.disabled = Boolean(data.banaWord);
      btn.addEventListener("click", async () => {
        try {
          await Bana.api("/api/challenger/pick", {
            method: "POST",
            body: JSON.stringify({ token, index }),
          });
        } catch (err) {
          toast.textContent = err.message;
          toast.classList.add("show", "err");
        }
      });
      grid.appendChild(btn);
    });
  }

  function render(data) {
    if (data.invalidToken) {
      showEnded();
      return;
    }
    ended.hidden = true;
    app.hidden = false;
    latest = data;
    document.getElementById("nameText").textContent = data.challengerName || "挑戰者";
    document.getElementById("phaseText").textContent = phaseLabel(data);
    document.getElementById("roundBadge").textContent = `第 ${data.round || 0} 局`;
    document.getElementById("streakBadge").textContent = data.streakLabel || "尚無連勝";
    document.getElementById("banaScoreBadge").textContent = `Bana ${data.banaScore || 0} 分`;
    document.getElementById("challengerScoreBadge").textContent = `${data.challengerName || "挑戰者"} ${data.challengerScore || 0} 分`;

    const picking = data.phase === "picking";
    const playing = data.phase === "playing";
    const bust = data.phase === "bust";
    document.getElementById("pickPanel").hidden = !picking;
    document.getElementById("playPanel").hidden = !playing;
    document.getElementById("bustPanel").hidden = !bust;

    if (picking) renderPicks(data);
    if (playing) document.getElementById("banaWord").textContent = data.banaWord || "—";
    if (bust) {
      document.getElementById("bustResult").textContent =
        data.busted === "challenger" ? "💥 你踩雷了！" : "💥 Bana 踩雷！";
      document.getElementById("revealBana").textContent = data.banaWord || "—";
      document.getElementById("revealSelf").textContent = data.challengerWord || "—";
    }
  }

  function tick() {
    if (!latest) return;
    const ms = Bana.liveElapsed(latest.timer, receivedAt);
    const timeUp = Bana.isTimeUp(latest.timer, receivedAt);
    const timerEl = document.getElementById("timerText");
    timerEl.textContent = `⏱ ${Bana.formatTimer(ms)}`;
    timerEl.classList.toggle("time-up", timeUp);
    const status = document.getElementById("timerStatus");
    if (status) {
      status.hidden = !timeUp;
      status.textContent = timeUp ? "⏰ 時間到！" : "";
    }
  }

  if (!token) {
    showEnded();
    return;
  }

  source = Bana.connectEvents("challenger", token, (data, at) => {
    receivedAt = at;
    render(data);
  });
  setInterval(tick, 200);
})();
