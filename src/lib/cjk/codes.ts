/** Bốn thứ tiếng có kho từ kiểu VocaPy. Tách riêng để giao diện import mà không kéo JSON theo. */
export const CJK_CODES = ["cmn", "cmn-TW", "ja", "ko"] as const;
export type CjkCode = (typeof CJK_CODES)[number];
export const isCjk = (code: string | null | undefined): code is CjkCode =>
  !!code && (CJK_CODES as readonly string[]).includes(code);
