const BOPOMOFO = /[\u3105-\u312F\u31A0-\u31BF]/;
const HAN = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const TONE = /[\u02CA\u02C7\u02CB\u02D9\u02C9\u0300-\u0304]/;
const CONTROL = /[\u0000-\u001F\u007F]/;

export const LIMITS = {
  nickname: 16,
  zhuyin: 40,
  hint: 30,
  answer: 30,
  guess: 40,
} as const;

export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export function validateNickname(value: unknown): string | null {
  const nickname = cleanText(value, LIMITS.nickname);
  if (nickname.length < 1 || nickname.length > LIMITS.nickname) return null;
  if (CONTROL.test(nickname)) return null;
  return nickname;
}

export function normalizeZhuyin(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, "").slice(0, LIMITS.zhuyin);
}

export function zhuyinWarnings(value: string): string[] {
  const warnings: string[] = [];
  if (HAN.test(value)) {
    warnings.push("投稿裡有中文字。每個字只寫第一個注音就好，例如：電流急急棒 → ㄉㄌㄐㄐㄅ");
  }
  if (TONE.test(value)) {
    warnings.push("不用寫聲調。每個字只寫第一個注音符號就好。");
  }
  if (value && !BOPOMOFO.test(value)) {
    warnings.push("看起來還沒有注音符號。每個字只寫第一個注音，例如：電流急急棒 → ㄉㄌㄐㄐㄅ");
  }
  return warnings;
}

export function validateZhuyin(value: unknown): string | null {
  const zhuyin = normalizeZhuyin(value);
  if (zhuyin.length < 1 || zhuyin.length > LIMITS.zhuyin) return null;
  if (CONTROL.test(zhuyin)) return null;
  return zhuyin;
}

export function validateHint(value: unknown): string | null {
  if (value == null || value === "") return "";
  if (typeof value !== "string") return null;
  const hint = cleanText(value, LIMITS.hint);
  if (hint.length > LIMITS.hint) return null;
  if (CONTROL.test(hint)) return null;
  return hint;
}

export function validateAnswer(value: unknown): string | null {
  const answer = cleanText(value, LIMITS.answer);
  if (answer.length < 1 || answer.length > LIMITS.answer) return null;
  if (CONTROL.test(answer)) return null;
  return answer;
}

export function validateGuess(value: unknown): string {
  return cleanText(value, LIMITS.guess);
}

export function validateLimit(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(n) || n < 1 || n > 200) return null;
  return n;
}
