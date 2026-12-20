(function () {
  const preview = new URLSearchParams(location.search).get("preview") === "1";
  if (preview) {
    document.body.classList.add("preview");
  }

  const PREVIEW_SAMPLE = {
    banaScore: 2,
    challengerScore: 1,
    streakLabel: "🔥 Bana 2 連勝",
  };

  let latest = null;
  let receivedAt = Date.now();
  let lastPhase = null;
  let lastBanaLocked = false;
  let lastChallengerLocked = false;
  const lockAnim = { bana: 0, challenger: 0 };

  function wordClass(word) {
    const n = [...(word || "")].length;
    if (n >= 11) return "word xxs";
    if (n >= 8) return "word xs";
    if (n >= 5) return "word sm";
    return "word";
  }

  function renderLocked(word) {
    return `<span class="tag">⚠ 禁詞</span><span class="${wordClass(word)}">${escapeHtml(word || "")}</span>`;
  }

  function candClass(word, chosen) {
    const n = [...(word || "")].length;
    const size = n >= 10 ? " xlong" : n >= 6 ? " long" : "";
    return `cand${size}${chosen === word ? " chosen" : ""}`;
  }

  function renderCandidates(words, chosen) {
    return `<div class="candidates">${(words || [])
      .map((word) => `<div class="${candClass(word, chosen)}">${escapeHtml(word)}</div>`)
      .join("")}</div>`;
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function sideView(data, side) {
    const isBana = side === "bana";
    const candidates = isBana ? data.banaCandidates : data.challengerCandidates;
    const lockedWord = isBana ? data.banaWord : data.challengerWord;
    const locked = Boolean(lockedWord);
    const animUntil = isBana ? lockAnim.bana : lockAnim.challenger;

    if (data.phase === "idle") {
      return `<div class="idle-msg">等待開局</div>`;
    }

    if (data.phase === "picking") {
      if (locked && Date.now() > animUntil) return renderLocked(lockedWord);
      return renderCandidates(candidates, locked ? lockedWord : null);
    }

    if (data.phase === "playing" || data.phase === "bust") {
      return renderLocked(lockedWord);
    }

    return `<div class="idle-msg">等待開局</div>`;
  }

  function scoreText(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }

  function renderScoreBadge(id, value) {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = `<span class="score-num">${scoreText(value)}</span> 分`;
  }

  function withPreviewSample(data) {
    if (!preview) return data;
    const idlePreview = !data.round && !(data.banaScore > 0) && !(data.challengerScore > 0);
    if (!idlePreview) return data;
    return {
      ...data,
      banaScore: PREVIEW_SAMPLE.banaScore,
      challengerScore: PREVIEW_SAMPLE.challengerScore,
      streakLabel:
        data.streakLabel && data.streakLabel !== "尚無連勝"
          ? data.streakLabel
          : PREVIEW_SAMPLE.streakLabel,
    };
  }

  function render(raw) {
    const data = withPreviewSample(raw);
    latest = data;
    document.getElementById("challengerTitle").textContent = `🐒 挑戰者：${data.challengerName || "阿明"}`;
    document.getElementById("roundBadge").textContent = `第 ${data.round || 0} 局`;
    document.getElementById("streakBadge").textContent = data.streakLabel || "尚無連勝";
    renderScoreBadge("banaScoreBadge", data.banaScore);
    renderScoreBadge("challengerScoreBadge", data.challengerScore);

    if (data.phase === "picking" && data.banaWord && !lastBanaLocked) {
      lockAnim.bana = Date.now() + 900;
    }
    if (data.phase === "picking" && data.challengerWord && !lastChallengerLocked) {
      lockAnim.challenger = Date.now() + 900;
    }
    lastBanaLocked = Boolean(data.banaWord);
    lastChallengerLocked = Boolean(data.challengerWord);

    document.getElementById("banaBody").innerHTML = sideView(data, "bana");
    document.getElementById("challengerBody").innerHTML = sideView(data, "challenger");

    const banaCard = document.getElementById("banaCard");
    const challengerCard = document.getElementById("challengerCard");
    banaCard.classList.toggle("busted", data.phase === "bust" && data.busted === "bana");
    challengerCard.classList.toggle("busted", data.phase === "bust" && data.busted === "challenger");

    const banner = document.getElementById("winnerBanner");
    const center = document.querySelector(".center");
    if (data.phase === "bust") {
      center.classList.add("won");
      banner.textContent =
        data.winner === "bana"
          ? `🏆 Bana 獲勝！`
          : `🏆 ${data.challengerName} 獲勝！`;
      document.getElementById("ruleText").textContent = "💥 本局結束・禁詞揭曉";
    } else {
      center.classList.remove("won");
      document.getElementById("ruleText").textContent = Bana.isTimeUp(data.timer, receivedAt)
        ? "⏰ 時間到！"
        : "⚡ 一擊必殺・說到就輸";
    }
    center.classList.toggle("time-up", Bana.isTimeUp(data.timer, receivedAt) && data.phase !== "bust");

    if (data.phase === "bust" && lastPhase !== "bust") {
      banaCard.classList.remove("busted");
      challengerCard.classList.remove("busted");
      void banaCard.offsetWidth;
      banaCard.classList.toggle("busted", data.busted === "bana");
      challengerCard.classList.toggle("busted", data.busted === "challenger");
    }
    lastPhase = data.phase;
  }

  function tick() {
    if (!latest) return;
    const ms = Bana.liveElapsed(latest.timer, receivedAt);
    const timeUp = Bana.isTimeUp(latest.timer, receivedAt);
    const timerEl = document.getElementById("timerText");
    timerEl.textContent = `⏱ ${Bana.formatTimer(ms)}`;
    timerEl.classList.toggle("time-up", timeUp);
    const center = document.querySelector(".center");
    if (center) center.classList.toggle("time-up", timeUp && latest.phase !== "bust");
    if (latest.phase !== "bust") {
      document.getElementById("ruleText").textContent = timeUp ? "⏰ 時間到！" : "⚡ 一擊必殺・說到就輸";
    }
    if (latest.phase === "picking") {
      document.getElementById("banaBody").innerHTML = sideView(latest, "bana");
      document.getElementById("challengerBody").innerHTML = sideView(latest, "challenger");
    }
  }

  Bana.connectEvents("obs", null, (data, at) => {
    receivedAt = at;
    render(data);
  });
  setInterval(tick, 200);
})();
