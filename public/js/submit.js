(function () {
  const track = document.getElementById("hazardTrack");
  track.innerHTML = Array.from({ length: 12 }, () => `<span class="hazard-badge">🍌⚠ 禁詞注意 🍌⚠</span>`).join("");

  const form = document.getElementById("submitForm");
  const toast = document.getElementById("toast");
  const wordCount = document.getElementById("wordCount");

  function showToast(message, isError) {
    toast.textContent = message;
    toast.classList.add("show");
    toast.classList.toggle("err", Boolean(isError));
  }

  function applyState(state) {
    if (typeof state.wordCount === "number") {
      wordCount.textContent = String(state.wordCount);
    }
  }

  Bana.connectEvents("submit", null, applyState);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const word = document.getElementById("word").value;
    const nickname = document.getElementById("nickname").value;
    try {
      const result = await Bana.api("/api/submit", {
        method: "POST",
        body: JSON.stringify({ word, nickname }),
      });
      showToast(result.message || "投稿成功！🍌", false);
      form.reset();
      document.getElementById("word").focus();
    } catch (err) {
      showToast(err.message || "投稿失敗，請再試一次", true);
    }
  });
})();
