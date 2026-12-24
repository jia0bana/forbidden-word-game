"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { FestiveChrome } from "../components/FestiveChrome";

type Submission = {
  id: string;
  nickname: string;
  zhuyin: string;
  hint: string;
  correct_answer: string;
  done: boolean;
  excluded_from_draw: boolean;
  is_test: boolean;
};

type HostState = {
  submissions_open: boolean;
  selected_id: string | null;
  final_guess: string;
  answer_revealed: boolean;
  winner_id: string | null;
  has_guess_image: boolean;
  guess_rev: number;
  submission_limit: number;
};

export default function HostPage() {
  const [state, setState] = useState<HostState | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [guess, setGuess] = useState("");
  const [guessDirty, setGuessDirty] = useState(false);
  const [limitDraft, setLimitDraft] = useState("20");
  const [limitDirty, setLimitDirty] = useState(false);
  const [error, setError] = useState("");
  const [spinName, setSpinName] = useState("");
  const [drawing, setDrawing] = useState(false);
  const [copied, setCopied] = useState("");
  const [testNickname, setTestNickname] = useState("");
  const [testZhuyin, setTestZhuyin] = useState("");
  const [testAnswer, setTestAnswer] = useState("");
  const [testBusy, setTestBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    const res = await fetch("/api/host/state", { cache: "no-store" });
    const data = (await res.json()) as { state: HostState; submissions: Submission[]; error?: string };
    if (!res.ok) {
      setError(data.error || "讀取失敗");
      return;
    }
    setState(data.state);
    setSubmissions(data.submissions);
    if (!guessDirty) setGuess(data.state.final_guess);
    if (!limitDirty) setLimitDraft(String(data.state.submission_limit));
  }

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 1200);
    return () => window.clearInterval(timer);
  }, [guessDirty, limitDirty]);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const item = [...(event.clipboardData?.items ?? [])].find((entry) => entry.type.startsWith("image/"));
      const file = item?.getAsFile();
      if (file) {
        event.preventDefault();
        void uploadImage(file);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const selectedIndex = useMemo(
    () => submissions.findIndex((item) => item.id === state?.selected_id),
    [submissions, state?.selected_id],
  );
  const selected = submissions.find((item) => item.id === state?.selected_id);
  const winner = submissions.find((item) => item.id === state?.winner_id);
  const testCount = submissions.filter((item) => item.is_test).length;
  const viewerCount = submissions.length - testCount;
  const submitUrl = typeof window === "undefined" ? "/submit" : `${window.location.origin}/submit`;
  const obsUrl = typeof window === "undefined" ? "/obs" : `${window.location.origin}/obs`;

  async function act(body: Record<string, unknown>) {
    setError("");
    const res = await fetch("/api/host/action", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as { error?: string; winner?: { nickname: string } };
    if (!res.ok) {
      setError(data.error || "操作失敗");
      return null;
    }
    await load();
    return data;
  }

  async function uploadImage(file: File) {
    setError("");
    const form = new FormData();
    form.set("image", file);
    const res = await fetch("/api/host/guess-image", { method: "POST", body: form });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) setError(data.error || "圖片上傳失敗");
    else await load();
  }

  async function move(delta: number) {
    if (submissions.length === 0) return;
    const next = selectedIndex < 0 ? 0 : (selectedIndex + delta + submissions.length) % submissions.length;
    await act({ action: "select", id: submissions[next].id });
    setGuessDirty(false);
  }

  async function draw() {
    const pool = submissions.filter((item) => !item.excluded_from_draw);
    if (pool.length === 0) {
      setError("沒有可以抽的投稿");
      return;
    }
    setDrawing(true);
    const started = Date.now();
    const timer = window.setInterval(() => {
      setSpinName(pool[Math.floor(Math.random() * pool.length)].nickname);
    }, 70);
    const result = await act({ action: "draw" });
    const wait = Math.max(0, 1600 - (Date.now() - started));
    await new Promise((resolve) => window.setTimeout(resolve, wait));
    window.clearInterval(timer);
    setSpinName(result?.winner?.nickname || "");
    setDrawing(false);
  }

  async function saveTest(event: FormEvent) {
    event.preventDefault();
    setTestBusy(true);
    const result = await act({
      action: "testSubmit",
      nickname: testNickname,
      zhuyin: testZhuyin,
      answer: testAnswer,
    });
    setTestBusy(false);
    if (result) {
      setTestNickname("");
      setTestZhuyin("");
      setTestAnswer("");
    }
  }

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(label);
  }

  return (
    <>
      <FestiveChrome />
      <main className="host-shell">
        <section className="host-top">
          <h1>🎄 注音猜聖誕禮物 主控台</h1>
          <span className="pill-tag">主播專用</span>
        </section>

        <section className="host-links">
          <div className="limit-row">
            <strong>觀眾投稿頁</strong>
            <input readOnly value={submitUrl} />
            <button className="ghost" type="button" onClick={() => void copy("submit", submitUrl)}>
              {copied === "submit" ? "已複製" : "複製"}
            </button>
          </div>
          <div className="limit-row" style={{ marginTop: 10 }}>
            <strong>OBS 來源頁</strong>
            <input readOnly value={`${obsUrl}　1920×1080`} />
            <button className="ghost" type="button" onClick={() => void copy("obs", obsUrl)}>
              {copied === "obs" ? "已複製" : "複製"}
            </button>
          </div>
        </section>

        <section className="limit-box">
          <div className="limit-row">
            <strong>
              投稿 {viewerCount} / {state?.submission_limit ?? 20}
            </strong>
            <span className="pill-tag">測試 {testCount}</span>
            <span className="muted">{state?.submissions_open ? "投稿開放中" : "投稿已關閉"}</span>
            <button className="ghost" type="button" onClick={() => void act({ action: "open", open: !state?.submissions_open })}>
              {state?.submissions_open ? "關閉投稿" : "開放投稿"}
            </button>
            <label htmlFor="limit" style={{ margin: 0 }}>
              上限
            </label>
            <input
              id="limit"
              style={{ width: 90 }}
              value={limitDraft}
              onChange={(e) => {
                setLimitDraft(e.target.value);
                setLimitDirty(true);
              }}
            />
            <button
              className="gold"
              type="button"
              onClick={async () => {
                await act({ action: "limit", limit: Number(limitDraft) });
                setLimitDirty(false);
              }}
            >
              更新上限
            </button>
            <a className="ghost" href="/api/host/export">
              匯出 CSV
            </a>
          </div>
        </section>

        <section className="paper test-box">
          <div className="paper-head">
            <h2>測試投稿</h2>
            <span className="pill-tag">主辦練習用</span>
          </div>
          <form className="paper-body" onSubmit={(event) => void saveTest(event)}>
            <p className="muted">會進列表、OBS 和抽獎，但不算進觀眾投稿上限，也不會因此關閉投稿。</p>
            <div className="test-fields">
              <div>
                <label htmlFor="test-nickname">暱稱</label>
                <input
                  id="test-nickname"
                  maxLength={16}
                  value={testNickname}
                  onChange={(e) => setTestNickname(e.target.value)}
                  placeholder="練習用暱稱"
                  required
                />
              </div>
              <div>
                <label htmlFor="test-zhuyin">注音投稿</label>
                <input
                  id="test-zhuyin"
                  className="zhuyin-input"
                  maxLength={40}
                  value={testZhuyin}
                  onChange={(e) => setTestZhuyin(e.target.value)}
                  placeholder="ㄉㄌㄐㄐㄅ"
                  required
                />
              </div>
              <div>
                <label htmlFor="test-answer">正確答案</label>
                <input
                  id="test-answer"
                  maxLength={30}
                  value={testAnswer}
                  onChange={(e) => setTestAnswer(e.target.value)}
                  placeholder="真正的禮物"
                  required
                />
              </div>
            </div>
            <div className="guess-row" style={{ marginTop: 12 }}>
              <button className="gold" type="submit" disabled={testBusy}>
                {testBusy ? "加入中…" : "加入測試投稿"}
              </button>
              <button
                className="danger"
                type="button"
                disabled={testCount === 0}
                onClick={() => {
                  if (window.confirm("只刪除測試投稿，觀眾投稿會保留。確定清除？")) {
                    void act({ action: "clearTests" });
                  }
                }}
              >
                清除測試投稿
              </button>
            </div>
          </form>
        </section>

        <div className="host-grid">
          <section className="paper list-card">
            <div className="list-head">
              <h2>投稿列表</h2>
              <span className="pill-tag">
                觀眾 {viewerCount}・測試 {testCount}・{state?.submissions_open ? "投稿開放中" : "投稿已關閉"}
              </span>
            </div>
            {submissions.length === 0 ? <p className="paper-body">還沒有投稿。</p> : null}
            {submissions.map((item, index) => {
              const show = Boolean(revealed[item.id]);
              return (
                <article
                  key={item.id}
                  className={`item${item.id === state?.selected_id ? " selected" : ""}${item.done ? " done" : ""}`}
                >
                  <div className="item-head">
                    <div className="nick">
                      {index + 1}. {item.nickname}
                    </div>
                    {item.is_test ? <span className="badge">測試</span> : null}
                    {item.id === state?.selected_id ? <span className="badge">顯示中</span> : null}
                    {item.done ? <span className="badge">已猜完</span> : null}
                    {item.excluded_from_draw ? <span className="badge">不抽這筆</span> : null}
                  </div>
                  <p className="zhuyin">{item.zhuyin}</p>
                  {item.hint ? (
                    <p className="item-hint">
                      <span>小提示</span> {item.hint}
                    </p>
                  ) : null}
                  <div className="answer-row">
                    <span>正確答案</span>
                    <span className={`answer${show ? "" : " hidden"}`}>{show ? item.correct_answer : "？？？？"}</span>
                    <button className="ghost" type="button" onClick={() => setRevealed((prev) => ({ ...prev, [item.id]: !show }))}>
                      {show ? "關起來" : "打開"}
                    </button>
                  </div>
                  <div className="item-actions">
                    <button className="pine" type="button" onClick={() => void act({ action: "select", id: item.id })}>
                      顯示到 OBS
                    </button>
                    <button className="ghost" type="button" onClick={() => void act({ action: "done", id: item.id, done: !item.done })}>
                      {item.done ? "標成未猜" : "標成已猜完"}
                    </button>
                    <button
                      className="ghost"
                      type="button"
                      onClick={() => void act({ action: "exclude", id: item.id, excluded: !item.excluded_from_draw })}
                    >
                      {item.excluded_from_draw ? "重新加入抽獎" : "排除抽獎"}
                    </button>
                    <button
                      className="danger"
                      type="button"
                      onClick={() => {
                        if (window.confirm(`刪除 ${item.nickname} 的投稿？`)) void act({ action: "delete", id: item.id });
                      }}
                    >
                      刪除
                    </button>
                  </div>
                </article>
              );
            })}
            <div className="item-actions" style={{ padding: 16 }}>
              <button className="ghost" type="button" onClick={() => void move(-1)}>
                ← 上一筆
              </button>
              <button className="pine" type="button" onClick={() => void move(1)}>
                下一筆 →
              </button>
              <button className="ghost" type="button" onClick={() => void act({ action: "select", id: "" })}>
                清空畫面
              </button>
            </div>
          </section>

          <div className="side-stack">
            <section className="guess-box">
              <h2>✏️ 我的最終答案</h2>
              <p className="muted">{selected ? `目前顯示：${selected.nickname}` : "尚未選擇投稿"}</p>
              {selected?.hint ? <p className="selected-hint">小提示：{selected.hint}</p> : null}
              <div
                className="guess-preview"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const file = event.dataTransfer.files[0];
                  if (file) void uploadImage(file);
                }}
              >
                {state?.has_guess_image ? (
                  <>
                    <img src={`/api/host/guess-image?v=${state.guess_rev}`} alt="最終答案圖片" />
                    <button
                      className="danger"
                      type="button"
                      style={{ position: "absolute", top: 8, right: 8, minHeight: 32 }}
                      onClick={() => void act({ action: "clearGuessImage" })}
                    >
                      移除
                    </button>
                  </>
                ) : (
                  <span className="muted">可貼上或上傳圖片</span>
                )}
              </div>
              <div className="guess-row">
                <button className="gold" type="button" onClick={() => fileRef.current?.click()}>
                  上傳圖片
                </button>
                <button className="ghost" type="button" onClick={() => fileRef.current?.click()}>
                  貼上圖片
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadImage(file);
                    event.target.value = "";
                  }}
                />
              </div>
              <label htmlFor="guess">文字答案</label>
              <input
                id="guess"
                maxLength={40}
                value={guess}
                onChange={(e) => {
                  setGuess(e.target.value);
                  setGuessDirty(true);
                }}
                placeholder="也可以只打字"
              />
              <div className="guess-row" style={{ marginTop: 12 }}>
                <button
                  className="pine"
                  type="button"
                  onClick={async () => {
                    await act({ action: "guess", guess });
                    setGuessDirty(false);
                  }}
                >
                  放到 OBS
                </button>
                <button
                  className="ghost"
                  type="button"
                  onClick={async () => {
                    setGuess("");
                    await act({ action: "guess", guess: "" });
                    await act({ action: "clearGuessImage" });
                    setGuessDirty(false);
                  }}
                >
                  清空
                </button>
              </div>
              <div className="actions">
                <button className="btn" type="button" onClick={() => void act({ action: "reveal", revealed: !state?.answer_revealed })}>
                  {state?.answer_revealed ? "在 OBS 藏起正確答案" : "🎉 在 OBS 揭曉正確答案"}
                </button>
              </div>
            </section>

            <section className="lottery">
              <h2>🎁 抽獎</h2>
              <button className="btn" type="button" disabled={drawing} onClick={() => void draw()}>
                {drawing ? "抽獎中…" : state?.winner_id ? "🎁 再抽一次" : "🎁 抽一位送禮物"}
              </button>
              {drawing || spinName ? <p className="spin">{spinName || "準備開抽"}</p> : null}
              {winner ? <p className="winner-banner">🏆 {winner.nickname}</p> : null}
              <div className="guess-row" style={{ marginTop: 12 }}>
                <button className="ghost" type="button" onClick={() => void act({ action: "draw" })}>
                  重抽
                </button>
                <button className="pine" type="button" onClick={() => void act({ action: "clearWinner" })}>
                  在 OBS 收起得獎者
                </button>
              </div>
            </section>
          </div>
        </div>
        {error ? <p className="error">{error}</p> : null}
      </main>
    </>
  );
}
