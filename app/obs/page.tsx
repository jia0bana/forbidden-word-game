"use client";

import { useEffect, useState } from "react";

type ObsState = {
  selected: { nickname: string; zhuyin: string; hint: string } | null;
  finalGuess: string;
  hasGuessImage: boolean;
  guessRev: number;
  revealedAnswer: string | null;
  winner: { nickname: string } | null;
  drawNonce: number;
};

export default function ObsPage() {
  const [state, setState] = useState<ObsState | null>(null);

  useEffect(() => {
    document.body.classList.add("obs-page");
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/obs", { cache: "no-store" });
        const data = (await res.json()) as ObsState;
        if (alive) setState(data);
      } catch {
        // Keep the last good frame if a poll fails.
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 800);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.body.classList.remove("obs-page");
    };
  }, []);

  const selected = state?.selected;
  const showGuess = Boolean(state?.finalGuess || state?.hasGuessImage);

  return (
    <main className="obs-stage">
      {selected ? (
        <div className="obs-wrap">
          <div className="obs-banner">🎄 聖誕注音許願・猜猜我想要什麼 🎁</div>
          <div style={{ width: "100%" }}>
            <div className="obs-nick">🐵 {selected.nickname} 的願望</div>
            <section className="obs-card">
              <p className="obs-label">注音投稿</p>
              <p className="obs-zhuyin">{selected.zhuyin}</p>
              {selected.hint ? <p className="obs-hint">小提示：{selected.hint}</p> : null}
            </section>
          </div>
          <div className="obs-bottom">
            <section className="obs-side guess">
              <h2>🍌 Bana 的最終答案</h2>
              <div className="obs-side-body">
                {showGuess ? (
                  <>
                    {state?.hasGuessImage ? (
                      <img src={`/api/obs/guess-image?v=${state.guessRev}`} alt="Bana 的最終答案圖片" />
                    ) : null}
                    {state?.finalGuess ? <span>{state.finalGuess}</span> : null}
                  </>
                ) : (
                  <span className="obs-hidden">？ ？ ？</span>
                )}
              </div>
            </section>
            <section className="obs-side answer">
              <h2>🎁 正確答案</h2>
              <div className="obs-side-body">
                {state?.revealedAnswer ? <span>{state.revealedAnswer}</span> : <span className="obs-hidden">？ ？ ？</span>}
              </div>
            </section>
          </div>
        </div>
      ) : null}

      {state?.winner ? (
        <section className="obs-winner" key={state.drawNonce}>
          <div className="obs-winner-card">
            <p className="obs-winner-label">今晚的幸運觀眾</p>
            <p className="obs-winner-name">{state.winner.nickname}</p>
          </div>
        </section>
      ) : null}
    </main>
  );
}
