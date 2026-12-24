import Link from "next/link";
import { FestiveChrome } from "../components/FestiveChrome";

export default function PrivacyPage() {
  return (
    <>
      <FestiveChrome />
      <main className="shell">
        <section className="hero">
          <h1>🎄 隱私說明 🎁</h1>
          <p className="lead">注音猜聖誕禮物</p>
        </section>
        <section className="paper">
          <div className="paper-head">
            <h2>🎅 這頁在做什麼</h2>
          </div>
          <div className="paper-body privacy-copy">
            <p>這是蕉バナ的直播投稿頁，用來玩注音猜聖誕禮物。</p>
            <p>觀眾不用登入就能投稿。網站會留下一個小小的瀏覽器標記，好讓同一位觀眾只能投稿一次。</p>
            <p>會保存的資料有：暱稱、注音投稿、正確答案，以及這個瀏覽器標記。</p>
            <p>這些資料只用於這場直播，以及直播結束時的抽獎。</p>
            <p>如有問題，可以透過蕉バナ的社群帳號聯絡她。</p>
            <div className="actions">
              <Link className="ghost" href="/submit">
                回投稿頁
              </Link>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
