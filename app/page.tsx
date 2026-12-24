import Link from "next/link";
import { FestiveChrome } from "./components/FestiveChrome";

export default function HomePage() {
  return (
    <>
      <FestiveChrome />
      <main className="shell">
        <section className="hero">
          <p className="serif">蕉バナ Bana 聖誕夜直播</p>
          <h1>🎄 注音猜聖誕禮物 🎁</h1>
          <p className="lead">每個字只寫第一個注音，讓 Bana 猜猜看！</p>
        </section>
        <section className="paper">
          <div className="paper-head">
            <h2>🎅 今晚怎麼玩</h2>
          </div>
          <div className="paper-body">
            <p className="lead">填暱稱、注音投稿和正確答案就能投稿。一人只能投一次。正確答案預設會關起來。</p>
            <div className="actions">
              <Link className="btn" href="/submit">
                🎁 我要投稿
              </Link>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
