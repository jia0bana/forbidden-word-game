(function (global) {
  function formatTimer(ms) {
    const total = Math.max(0, Math.floor((ms || 0) / 1000));
    const m = String(Math.floor(total / 60)).padStart(2, "0");
    const s = String(total % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function liveElapsed(timer, receivedAt) {
    if (!timer) return 0;
    if (!timer.running) return timer.elapsedMs || 0;
    return (timer.elapsedMs || 0) + Math.max(0, Date.now() - receivedAt);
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

  global.Bana = { formatTimer, liveElapsed, connectEvents, api, $ };
})(window);
