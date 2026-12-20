(function () {
  document.getElementById("hazardTrack").innerHTML = Array.from(
    { length: 12 },
    () => `<span class="hazard-badge">🍌⚠ 禁詞注意 🍌⚠</span>`
  ).join("");

  const state = {
    data: null,
    receivedAt: Date.now(),
    wordsRevealed: false,
    lastWordCount: null,
    lastRound: null,
    ownWordVisible: false,
    ownSecretKey: null,
    primedTimer: false,
    rangForExpiry: false,
  };

  const bell = Bana.createHostBell();

  const els = {
    urlSubmit: document.getElementById("urlSubmit"),
    urlChallenger: document.getElementById("urlChallenger"),
    urlObs: document.getElementById("urlObs"),
    copyToast: document.getElementById("copyToast"),
    hostToast: document.getElementById("hostToast"),
    challengerName: document.getElementById("challengerName"),
    roundBadge: document.getElementById("roundBadge"),
    streakBadge: document.getElementById("streakBadge"),
    banaScoreText: document.getElementById("banaScoreText"),
    challengerScoreText: document.getElementById("challengerScoreText"),
    timerText: document.getElementById("timerText"),
    timerPanel: document.getElementById("timerPanel"),
    timerStatus: document.getElementById("timerStatus"),
    timerMute: document.getElementById("timerMute"),
    timerBellTest: document.getElementById("timerBellTest"),
    phaseText: document.getElementById("phaseText"),
    challengerPickStatus: document.getElementById("challengerPickStatus"),
    hostPickStatus: document.getElementById("hostPickStatus"),
    pickGrid: document.getElementById("pickGrid"),
    revealBox: document.getElementById("revealBox"),
    ownWordToggle: document.getElementById("ownWordToggle"),
    ownWordCard: document.getElementById("ownWordCard"),
    wordList: document.getElementById("wordList"),
    noRepeat: document.getElementById("noRepeat"),
    nextBox: document.getElementById("nextBox"),
  };

  function origin() {
    return window.location.origin;
  }

  function toast(el, message, isError) {
    el.textContent = message;
    el.classList.add("show");
    el.classList.toggle("err", Boolean(isError));
    clearTimeout(el._hideTimer);
    el._hideTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function refreshUrls(data) {
    els.urlSubmit.textContent = `${origin()}/submit`;
    els.urlObs.textContent = `${origin()}/obs`;
    const token = data?.challengerToken || "";
    els.urlChallenger.textContent = token ? `${origin()}/challenger/${token}` : "尚未產生";
  }

  function phaseLabel(data) {
    if (!data) return "連線中…";
    if (data.phase === "idle") return "等待開局";
    if (data.phase === "picking") return "選詞中：幫挑戰者鎖定禁詞";
    if (data.phase === "playing") return "對戰中！說到就輸";
    if (data.phase === "bust") {
      return data.winner === "bana" ? "本局結束：Bana 獲勝" : `本局結束：${data.challengerName} 獲勝`;
    }
    return data.phase;
  }

  function renderPicks(data) {
    els.pickGrid.innerHTML = "";
    const words = data.challengerCandidates || [];
    if (!words.length) {
      els.hostPickStatus.textContent = data.phase === "playing" || data.phase === "bust"
        ? `挑戰者禁詞：${data.challengerWord || "—"}`
        : "尚未抽詞";
      return;
    }
    words.forEach((word, index) => {
      const btn = document.createElement("button");
      btn.className = "pick-card" + (data.challengerWord === word ? " locked" : "");
      btn.textContent = word;
      btn.disabled = Boolean(data.challengerWord) || data.phase !== "picking";
      btn.addEventListener("click", async () => {
        try {
          await Bana.api("/api/host/pick", { method: "POST", body: JSON.stringify({ index }) });
        } catch (err) {
          toast(els.hostToast, err.message, true);
        }
      });
      els.pickGrid.appendChild(btn);
    });
    els.hostPickStatus.textContent = data.challengerWord
      ? `已鎖定挑戰者禁詞：${data.challengerWord}`
      : "請從上面三張卡片選一張";
  }

  function hideOwnWord() {
    state.ownWordVisible = false;
    state.ownSecretKey = null;
    els.ownWordCard.hidden = true;
    els.ownWordCard.innerHTML = "";
    els.ownWordToggle.textContent = "👁️ 顯示我的禁詞";
  }

  function renderOwnSecrets(secrets) {
    if (!state.ownWordVisible) return;
    els.ownWordCard.hidden = false;
    if (secrets.phase === "picking" && !secrets.banaWord) {
      const items = (secrets.banaCandidates || [])
        .map((word) => `<span>${escapeHtml(word)}</span>`)
        .join("");
      els.ownWordCard.innerHTML = `<div class="own-label">我的候選禁詞（挑戰者會從這裡選）</div><div class="own-candidates">${items}</div>`;
      return;
    }
    if (secrets.banaWord) {
      const candidates = (secrets.banaCandidates || [])
        .map((word) => `<span class="${word === secrets.banaWord ? "locked" : ""}">${escapeHtml(word)}</span>`)
        .join("");
      els.ownWordCard.innerHTML = `<div class="own-label">我的禁詞</div><div class="own-word">${escapeHtml(secrets.banaWord)}</div>${
        candidates ? `<div class="own-candidates" style="margin-top:10px">${candidates}</div>` : ""
      }`;
      return;
    }
    els.ownWordCard.innerHTML = `<div class="own-label">這一局還沒有可顯示的禁詞</div>`;
  }

  async function refreshOwnSecrets() {
    if (!state.ownWordVisible) return;
    const secrets = await Bana.api("/api/host/own-secrets");
    renderOwnSecrets(secrets);
  }

  function render(data) {
    if (state.lastRound !== null && data.round !== state.lastRound) {
      hideOwnWord();
    }
    state.lastRound = data.round;
    state.data = data;
    refreshUrls(data);
    if (document.activeElement !== els.challengerName) {
      els.challengerName.value = data.challengerName || "阿明";
    }
    els.roundBadge.textContent = `第 ${data.round || 0} 局`;
    els.streakBadge.textContent = data.streakLabel || "尚無連勝";
    els.banaScoreText.textContent = `${data.banaScore || 0} 分`;
    els.challengerScoreText.textContent = `${data.challengerScore || 0} 分`;
    els.phaseText.textContent = phaseLabel(data);
    els.challengerPickStatus.textContent = data.challengerLocked
      ? "✅ 挑戰者已選好！"
      : data.phase === "picking"
        ? "等待挑戰者幫妳選詞…"
        : "挑戰者尚未選詞";
    els.noRepeat.checked = Boolean(data.noRepeat);
    renderPicks(data);

    if (data.phase === "bust") {
      els.revealBox.hidden = false;
      els.revealBox.innerHTML = `本局揭曉<br>Bana 禁詞：${data.banaWord || "—"}<br>挑戰者禁詞：${data.challengerWord || "—"}`;
    } else if (data.phase === "playing") {
      els.revealBox.hidden = false;
      els.revealBox.innerHTML = state.ownWordVisible
        ? `對戰進行中。挑戰者禁詞是「${data.challengerWord}」。`
        : `對戰進行中。挑戰者禁詞是「${data.challengerWord}」。妳自己的禁詞目前隱藏中。`;
    } else {
      els.revealBox.hidden = true;
    }

    const canToggleOwnWord = data.phase === "picking" || data.phase === "playing";
    els.ownWordToggle.disabled = !canToggleOwnWord;
    if (!canToggleOwnWord) hideOwnWord();
    if (state.ownWordVisible && canToggleOwnWord) {
      const key = `${data.round}:${data.phase}:${data.challengerLocked ? 1 : 0}:${data.hostLocked ? 1 : 0}`;
      if (state.ownSecretKey !== key) {
        state.ownSecretKey = key;
        refreshOwnSecrets().catch(() => {});
      }
    }

    document.getElementById("startRoundBtn").disabled = data.phase === "picking" || data.phase === "playing";
    document.getElementById("bustBana").disabled = data.phase !== "playing";
    document.getElementById("bustChallenger").disabled = data.phase !== "playing";
    syncTimerUi();
    maybeRingTimeUp(data);
  }

  function syncMuteButton() {
    if (!els.timerMute) return;
    els.timerMute.textContent = bell.isMuted() ? "鈴聲：關" : "鈴聲：開";
    els.timerMute.setAttribute("aria-pressed", bell.isMuted() ? "true" : "false");
  }

  function syncTimerUi() {
    if (!state.data) return;
    const ms = Bana.liveElapsed(state.data.timer, state.receivedAt);
    const timeUp = Bana.isTimeUp(state.data.timer, state.receivedAt);
    els.timerText.textContent = `⏱ ${Bana.formatTimer(ms)}`;
    els.timerText.classList.toggle("time-up", timeUp);
    if (els.timerPanel) els.timerPanel.classList.toggle("time-up", timeUp);
    if (els.timerStatus) {
      els.timerStatus.hidden = !timeUp;
      els.timerStatus.textContent = timeUp
        ? `⏰ 時間到！已停在 ${Bana.formatTimer(Bana.timerLimitMs(state.data.timer))}`
        : "";
    }
    const startBtn = document.getElementById("timerStart");
    if (startBtn) startBtn.disabled = timeUp;
  }

  function maybeRingTimeUp(data) {
    const timeUp = Bana.isTimeUp(data.timer, state.receivedAt);
    if (!state.primedTimer) {
      state.primedTimer = true;
      state.rangForExpiry = timeUp;
      return;
    }
    if (!timeUp) {
      state.rangForExpiry = false;
      return;
    }
    if (!state.rangForExpiry) {
      state.rangForExpiry = true;
      bell.play();
    }
  }

  function tickTimer() {
    if (!state.data) return;
    syncTimerUi();
    maybeRingTimeUp(state.data);
  }

  async function loadWords() {
    const result = await Bana.api("/api/host/words");
    const hiddenNote = result.hiddenSecretCount
      ? `<div class="word-item"><span class="word-text">對戰中已暫時隱藏妳的候選禁詞</span></div>`
      : "";
    els.wordList.innerHTML = hiddenNote + result.words
      .map(
        (word) => `<div class="word-item">
          <span class="word-text">${escapeHtml(word.text)}</span>
          <span class="word-meta">${word.builtin ? "內建" : escapeHtml(word.nickname || "投稿")}</span>
          <button class="btn btn-cream" data-del="${word.id}">刪除</button>
        </div>`
      )
      .join("");
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  Bana.connectEvents("host", null, (data, receivedAt) => {
    state.receivedAt = receivedAt;
    render(data);
    if (state.wordsRevealed && (state.lastWordCount !== data.wordCount || state.lastPhase !== data.phase)) {
      state.lastWordCount = data.wordCount;
      state.lastPhase = data.phase;
      loadWords().catch(() => {});
    } else {
      state.lastWordCount = data.wordCount;
      state.lastPhase = data.phase;
    }
  });

  setInterval(tickTimer, 200);

  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-copy");
      const text = document.getElementById(id).textContent;
      try {
        await navigator.clipboard.writeText(text);
        toast(els.copyToast, "已複製連結！", false);
      } catch {
        toast(els.copyToast, text, false);
      }
    });
  });

  document.getElementById("rotateBtn").addEventListener("click", async () => {
    try {
      await Bana.api("/api/host/rotate-token", { method: "POST", body: "{}" });
      toast(els.copyToast, "已換新的挑戰者連結，舊連結立刻失效。", false);
    } catch (err) {
      toast(els.copyToast, err.message, true);
    }
  });

  document.getElementById("saveNameBtn").addEventListener("click", async () => {
    try {
      await Bana.api("/api/host/settings", {
        method: "POST",
        body: JSON.stringify({ challengerName: els.challengerName.value }),
      });
      toast(els.hostToast, "挑戰者名稱已更新", false);
    } catch (err) {
      toast(els.hostToast, err.message, true);
    }
  });

  document.addEventListener("pointerdown", () => bell.unlock());
  document.addEventListener("keydown", () => bell.unlock());
  syncMuteButton();

  document.getElementById("timerStart").addEventListener("click", () => {
    bell.unlock();
    Bana.api("/api/host/timer", { method: "POST", body: JSON.stringify({ action: "start" }) });
  });
  document.getElementById("timerPause").addEventListener("click", () => {
    bell.unlock();
    Bana.api("/api/host/timer", { method: "POST", body: JSON.stringify({ action: "pause" }) });
  });
  document.getElementById("timerReset").addEventListener("click", () => {
    bell.unlock();
    Bana.api("/api/host/timer", { method: "POST", body: JSON.stringify({ action: "reset" }) });
  });
  if (els.timerBellTest) {
    els.timerBellTest.addEventListener("click", () => {
      bell.unlock();
      bell.play();
    });
  }
  if (els.timerMute) {
    els.timerMute.addEventListener("click", () => {
      bell.unlock();
      bell.toggleMute();
      syncMuteButton();
    });
  }

  document.getElementById("startRoundBtn").addEventListener("click", async () => {
    hideOwnWord();
    try {
      await Bana.api("/api/host/start-round", { method: "POST", body: "{}" });
    } catch (err) {
      toast(els.hostToast, err.message, true);
    }
  });

  els.ownWordToggle.addEventListener("click", async () => {
    if (state.ownWordVisible) {
      hideOwnWord();
      if (state.data) render(state.data);
      return;
    }
    state.ownWordVisible = true;
    els.ownWordToggle.textContent = "🙈 隱藏我的禁詞";
    try {
      await refreshOwnSecrets();
      if (state.data) render(state.data);
    } catch (err) {
      hideOwnWord();
      toast(els.hostToast, err.message, true);
    }
  });

  document.getElementById("bustBana").addEventListener("click", async () => {
    try {
      await Bana.api("/api/host/bust", { method: "POST", body: JSON.stringify({ who: "bana" }) });
    } catch (err) {
      toast(els.hostToast, err.message, true);
    }
  });

  document.getElementById("bustChallenger").addEventListener("click", async () => {
    try {
      await Bana.api("/api/host/bust", { method: "POST", body: JSON.stringify({ who: "challenger" }) });
    } catch (err) {
      toast(els.hostToast, err.message, true);
    }
  });

  document.querySelectorAll("[data-score-side]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await Bana.api("/api/host/score", {
          method: "POST",
          body: JSON.stringify({
            side: btn.getAttribute("data-score-side"),
            delta: Number(btn.getAttribute("data-score-delta")),
          }),
        });
      } catch (err) {
        toast(els.hostToast, err.message, true);
      }
    });
  });

  document.getElementById("resetScoreBtn").addEventListener("click", async () => {
    try {
      await Bana.api("/api/host/score", {
        method: "POST",
        body: JSON.stringify({ reset: true }),
      });
      toast(els.hostToast, "比分已歸零", false);
    } catch (err) {
      toast(els.hostToast, err.message, true);
    }
  });

  document.getElementById("nextChallengerBtn").addEventListener("click", () => {
    els.nextBox.hidden = !els.nextBox.hidden;
  });

  document.getElementById("confirmNextBtn").addEventListener("click", async () => {
    try {
      await Bana.api("/api/host/next-challenger", {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("nextName").value,
          keepBanaStreak: document.getElementById("keepBanaStreak").checked,
          resetScore: document.getElementById("resetScoreOnNext").checked,
        }),
      });
      els.nextBox.hidden = true;
      document.getElementById("resetScoreOnNext").checked = false;
      toast(els.hostToast, "已換下一位挑戰者，並產生新連結。", false);
    } catch (err) {
      toast(els.hostToast, err.message, true);
    }
  });

  document.getElementById("toggleWordsBtn").addEventListener("click", () => {
    state.wordsRevealed = !state.wordsRevealed;
    els.wordList.classList.toggle("blurred", !state.wordsRevealed);
    document.getElementById("toggleWordsBtn").textContent = state.wordsRevealed ? "重新模糊詞庫" : "顯示詞庫";
    if (state.wordsRevealed) loadWords().catch(() => {});
    else els.wordList.innerHTML = "";
  });

  document.getElementById("noRepeat").addEventListener("change", async (event) => {
    await Bana.api("/api/host/settings", {
      method: "POST",
      body: JSON.stringify({ noRepeat: event.target.checked }),
    });
  });

  document.getElementById("addWordBtn").addEventListener("click", async () => {
    try {
      await Bana.api("/api/host/words", {
        method: "POST",
        body: JSON.stringify({ word: document.getElementById("newWord").value }),
      });
      document.getElementById("newWord").value = "";
      if (state.wordsRevealed) await loadWords();
    } catch (err) {
      toast(els.hostToast, err.message, true);
    }
  });

  document.getElementById("restoreBtn").addEventListener("click", async () => {
    await Bana.api("/api/host/words/restore", { method: "POST", body: "{}" });
    if (state.wordsRevealed) await loadWords();
    toast(els.hostToast, "已補回內建起始詞，並清空抽過紀錄。觀眾投稿會保留。", false);
  });

  els.wordList.addEventListener("click", async (event) => {
    const id = event.target.getAttribute("data-del");
    if (!id) return;
    await Bana.api(`/api/host/words/${id}`, { method: "DELETE" });
    if (state.wordsRevealed) await loadWords();
  });
})();
