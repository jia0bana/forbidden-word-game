import Link from "next/link";
import { FestiveChrome } from "../components/FestiveChrome";
import {
  PUBLIC_SUBMIT_FALLBACK,
  PUBLIC_SUBMIT_LOAD_ERROR,
  type PublicSubmitState,
} from "@/lib/public-state";
import { loadPublicSubmitState } from "@/lib/public-state.server";
import { SubmitForm } from "./SubmitForm";

export const dynamic = "force-dynamic";

export default async function SubmitPage() {
  let initial: PublicSubmitState = PUBLIC_SUBMIT_FALLBACK;
  let initialError = "";

  try {
    initial = await loadPublicSubmitState();
  } catch {
    initialError = PUBLIC_SUBMIT_LOAD_ERROR;
  }

  return (
    <>
      <FestiveChrome />
      <main className="shell">
        <section className="hero">
          <h1>🎄 注音猜聖誕禮物 🎁</h1>
          <p className="lead">每個字只寫第一個注音，讓 Bana 猜猜看！</p>
          <aside className="hint-box" aria-label="投稿提示">
            <p className="hint-box-rule">禮物金額 600 元以內，必須為實物</p>
            <p className="hint-box-tip">小提示：例如 /生活日常用品/辦公室</p>
            <p className="hint-box-note">如果有想要的顏色，也可以直接打在注音欄裡；但不要故意加太多贅詞或寫得太長，不然可能會完全猜不到喔</p>
          </aside>
        </section>

        <section className="paper">
          <div className="paper-head">
            <h2>🎅 寫下你的願望</h2>
            <span className="pill-tag">一人一次</span>
          </div>
          <SubmitForm initial={initial} initialError={initialError} />
        </section>
        <p className="foot-note">🎄 最後會抽一位猴子送禮物喔！</p>
        <p className="privacy-link">
          <Link href="/privacy">隱私說明</Link>
        </p>
      </main>
    </>
  );
}
