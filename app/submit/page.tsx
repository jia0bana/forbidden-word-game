"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FestiveChrome } from "../components/FestiveChrome";
import { normalizeZhuyin, zhuyinWarnings } from "@/lib/validate";

type PublicState = {
  open: boolean;
  count: number;
  limit: number;
  viewerToken: string;
  alreadySubmitted: boolean;
};

const TOKEN_KEY = "bana_viewer_token";
const SUBMITTED_KEY = "bana_submitted";

function readLocal(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeLocal(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode can block storage; the cookie still marks this browser.
  }
}

export default function SubmitPage() {
  const [state, setState] = useState<PublicState | null>(null);
  const [nickname, setNickname] = useState("");
  const [zhuyin, setZhuyin] = useState("");
  const [answer, setAnswer] = useState("");
  const [company, setCompany] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const warnings = useMemo(() => zhuyinWarnings(normalizeZhuyin(zhuyin) || zhuyin), [zhuyin]);

  async function load() {
    const localToken = readLocal(TOKEN_KEY);
    const localSubmitted = readLocal(SUBMITTED_KEY) === "1";
    const res = await fetch("/api/public", {
      cache: "no-store",
      headers: localToken ? { "x-viewer-token": localToken } : undefined,
    });
    const data = (await res.json()) as PublicState;
    if (data.viewerToken) writeLocal(TOKEN_KEY, data.viewerToken);
    setState(data);
    if (data.alreadySubmitted || localSubmitted) {
      writeLocal(SUBMITTED_KEY, "1");
      setDone(true);
    }
  }

  useEffect(() => {
    void load().catch(() => setError("目前讀不到投稿狀態，請稍後再試"));
    const timer = window.setInterval(() => void load().catch(() => undefined), 4000);
    return () => window.clearInterval(timer);
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (readLocal(SUBMITTED_KEY) === "1") {
      setDone(true);
      setError("你已經投稿過囉");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          nickname,
          zhuyin,
          answer,
          company,
          viewerToken: readLocal(TOKEN_KEY),
          submitted: readLocal(SUBMITTED_KEY) === "1",
        }),
      });
      const data = (await res.json()) as { error?: string; viewerToken?: string };
      if (data.viewerToken) writeLocal(TOKEN_KEY, data.viewerToken);
      if (!res.ok) {
        setError(data.error || "投稿失敗，請再試一次");
        if (res.status === 409) {
          writeLocal(SUBMITTED_KEY, "1");
          setDone(true);
        }
        return;
      }
      writeLocal(SUBMITTED_KEY, "1");
      setDone(true);
      await load();
    } catch {
      setError("網路不穩，請再試一次");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <FestiveChrome />
      <main className="shell">
        <section className="hero">
          <h1>🎄 注音猜聖誕禮物 🎁</h1>
          <p className="lead">每個字只寫第一個注音，讓 Bana 猜猜看！</p>
        </section>

        <section className="paper">
          <div className="paper-head">
            <h2>🎅 寫下你的願望</h2>
            <span className="pill-tag">一人一次</span>
          </div>
          <div className="paper-body">
            {!state ? (
              <p className="lead">正在準備投稿頁…</p>
            ) : done || state.alreadySubmitted ? (
              <div className="ok">
                <h2>你已經投稿過囉</h2>
                <p className="lead">謝謝你，Bana 等等就會來猜你的注音禮物。</p>
              </div>
            ) : !state.open ? (
              <div className="ok">
                <h2>投稿已截止</h2>
                <p className="lead">今晚的注音投稿已經關閉，謝謝大家。</p>
              </div>
            ) : (
              <form onSubmit={onSubmit}>
                <p className="muted">
                  目前 {state.count} / {state.limit} 筆
                </p>
                <label htmlFor="nickname">暱稱</label>
                <input
                  id="nickname"
                  maxLength={16}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="直播上要怎麼叫你"
                  required
                />
                <label htmlFor="zhuyin">注音投稿</label>
                <input
                  id="zhuyin"
                  className="zhuyin-input"
                  maxLength={40}
                  value={zhuyin}
                  onChange={(e) => setZhuyin(e.target.value)}
                  placeholder="ㄉㄌㄐㄐㄅ"
                  required
                />
                <p className="hint">每個字只寫第一個注音，例如：電流急急棒 → ㄉㄌㄐㄐㄅ</p>
                {warnings.map((warning) => (
                  <p className="warn" key={warning}>
                    {warning}
                  </p>
                ))}
                <label htmlFor="answer">正確答案</label>
                <input
                  id="answer"
                  maxLength={30}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="這個禮物真正是什麼"
                  required
                />
                <p className="hint">寫下你真正想要的禮物，直播時 Bana 會揭曉對答案</p>
                <div className="hp" aria-hidden="true">
                  <label htmlFor="company">公司</label>
                  <input id="company" tabIndex={-1} autoComplete="off" value={company} onChange={(e) => setCompany(e.target.value)} />
                </div>
                {error ? <p className="error">{error}</p> : null}
                <div className="actions">
                  <button className="btn" type="submit" disabled={busy}>
                    {busy ? "送出中…" : "🎁 送出投稿"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
        <p className="foot-note">🎄 最後會抽一位猴子送禮物喔！</p>
        <p className="privacy-link">
          <Link href="/privacy">隱私說明</Link>
        </p>
      </main>
    </>
  );
}
