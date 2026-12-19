(function (global) {
  const DEFAULT_TIMER_LIMIT_MS = 7 * 60 * 1000;

  function timerLimitMs(timer) {
    const limit = Number(timer?.limitMs);
    return Number.isFinite(limit) && limit > 0 ? limit : DEFAULT_TIMER_LIMIT_MS;
  }

  function formatTimer(ms) {
    const total = Math.max(0, Math.floor((ms || 0) / 1000));
    const m = String(Math.floor(total / 60)).padStart(2, "0");
    const s = String(total % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function liveElapsed(timer, receivedAt) {
    if (!timer) return 0;
    const limit = timerLimitMs(timer);
    let ms = timer.elapsedMs || 0;
    if (timer.running) ms += Math.max(0, Date.now() - receivedAt);
    return Math.min(Math.max(0, ms), limit);
  }

  function isTimeUp(timer, receivedAt) {
    if (!timer) return false;
    if (timer.expired) return true;
    return liveElapsed(timer, receivedAt) >= timerLimitMs(timer);
  }

  function createHostBell() {
    let ctx = null;
    let muted = false;
    try {
      muted = localStorage.getItem("bana-timer-muted") === "1";
    } catch {
      muted = false;
    }

    function unlock() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!ctx) ctx = new AudioCtx();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    }

    function tone(audio, freq, start, duration, gainValue) {
      const osc = audio.createOscillator();
      const overtone = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "triangle";
      overtone.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      overtone.frequency.setValueAtTime(freq * 2.01, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      overtone.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      overtone.start(start);
      osc.stop(start + duration + 0.03);
      overtone.stop(start + duration + 0.03);
    }

    function play() {
      if (muted) return false;
      const audio = unlock();
      if (!audio) return false;
      const now = audio.currentTime + 0.01;
      tone(audio, 784, now, 0.22, 0.22);
      tone(audio, 988, now + 0.16, 0.22, 0.24);
      tone(audio, 1318, now + 0.32, 0.62, 0.28);
      return true;
    }

    function setMuted(next) {
      muted = Boolean(next);
      try {
        localStorage.setItem("bana-timer-muted", muted ? "1" : "0");
      } catch {
        // ignore storage failures
      }
      return muted;
    }

    return {
      unlock,
      play,
      isMuted() {
        return muted;
      },
      setMuted,
      toggleMute() {
        return setMuted(!muted);
      },
    };
  }

  function connectEvents(role, token, onState) {
    const params = new URLSearchParams({ role });
    if (token) params.set("token", token);
    let es;
    let closed = false;

    function open() {
      if (closed) return;
      es = new EventSource(`/api/events?${params.toString()}`);
      es.onmessage = (event) => {
        try {
          onState(JSON.parse(event.data), Date.now());
        } catch (err) {
          console.error(err);
        }
      };
    }

    open();
    return {
      close() {
        closed = true;
        if (es) es.close();
      },
    };
  }

  async function api(path, options = {}) {
    const res = await fetch(path, {
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
    });
    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }
    if (!res.ok || data.ok === false) {
      const err = new Error(data.message || "操作失敗");
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function $(id) {
    return document.getElementById(id);
  }

  global.Bana = {
    formatTimer,
    liveElapsed,
    isTimeUp,
    timerLimitMs,
    createHostBell,
    connectEvents,
    api,
    $,
    DEFAULT_TIMER_LIMIT_MS,
  };
})(window);
