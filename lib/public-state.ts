export type PublicSubmitState = {
  open: boolean;
  count: number;
  limit: number;
  alreadySubmitted: boolean;
};

export const PUBLIC_SUBMIT_FALLBACK: PublicSubmitState = {
  open: true,
  count: 0,
  limit: 20,
  alreadySubmitted: false,
};

export const PUBLIC_SUBMIT_LOAD_ERROR = "目前讀不到投稿狀態，請稍後再試";
