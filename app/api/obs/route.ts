import { findSubmission, getState } from "@/lib/game";
import { publicJson } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const state = await getState();
  const selected = await findSubmission(state.selected_id);
  const winner = await findSubmission(state.winner_id);
  return publicJson({
    selected: selected
      ? {
          nickname: selected.nickname,
          zhuyin: selected.zhuyin,
          hint: selected.hint,
        }
      : null,
    finalGuess: state.final_guess,
    hasGuessImage: state.has_guess_image,
    guessRev: state.guess_rev,
    revealedAnswer: state.answer_revealed && selected ? selected.correct_answer : null,
    winner: winner ? { nickname: winner.nickname } : null,
    drawNonce: state.draw_nonce,
  });
}
