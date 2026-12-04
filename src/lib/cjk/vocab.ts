/**
 * Kho từ của bốn thứ tiếng Á Đông (kiểu VocaPy): Trung đại lục, Đài Loan, Nhật, Hàn.
 *
 * Dữ liệu sinh sẵn bằng `scripts/build-cjk-vocab.mjs` từ các nguồn mở (HSK, TOCFL,
 * JLPT, danh sách từ của Viện Quốc ngữ Hàn Quốc, CVDICT…) — xem đầu script đó.
 * File JSON chỉ nạp ở máy chủ: nặng 1–2 MB, không gửi xuống trình duyệt.
 *
 * Mỗi thứ tiếng: `words` (mảng từ, không trùng) và `paths` (lộ trình: HSK 1, JLPT N5,
 * chủ đề "Ăn uống"…), mỗi lộ trình chia thành nhiều BỘ ~30 từ. Bộ là đơn vị học:
 * bấm "Học bộ này" thì cả bộ thành một `Deck` + thẻ FSRS như mọi bộ thẻ khác.
 */
import type { CjkCode } from "./codes";
export { CJK_CODES, isCjk, type CjkCode } from "./codes";

/** Một từ. Trường vắng = nguồn không có, đừng bịa. */
export interface CjkWord {
  /** Chữ chính: giản thể (cmn), phồn thể (cmn-TW), kanji/kana (ja), hangul (ko). */
  w: string;
  /** Dạng chữ còn lại: phồn thể (cmn) / giản thể (cmn-TW). */
  a?: string;
  /** Cách đọc chính: pinyin (cmn), chú âm (cmn-TW), kana (ja). */
  r?: string;
  /** Phiên âm Latin phụ: pinyin (cmn-TW), romaji (ja), romaja (ko). */
  p?: string;
  /** Âm Hán-Việt. */
  hv?: string;
  /** Hanja (ko). */
  hj?: string;
  vi?: string;
  en?: string;
  pos?: string;
  /** Lượng từ (cmn). */
  mw?: string;
}

export interface CjkPath {
  id: string;
  group: string;
  title: string;
  level: string;
  sets: number[][];
}

interface CjkData {
  code: CjkCode;
  sources: string[];
  words: CjkWord[];
  paths: CjkPath[];
}

const cache = new Map<CjkCode, Promise<CjkData>>();

export function loadCjk(code: CjkCode): Promise<CjkData> {
  let p = cache.get(code);
  if (!p) {
    p = (
      code === "cmn"
        ? import("./data/cmn.json")
        : code === "cmn-TW"
          ? import("./data/cmn-TW.json")
          : code === "ja"
            ? import("./data/ja.json")
            : import("./data/ko.json")
    ).then((m) => (m.default ?? m) as unknown as CjkData);
    cache.set(code, p);
  }
  return p;
}

/** Tra một từ theo chữ chính (để bổ sung Hán-Việt, cách đọc phụ… cho thẻ đã lưu). */
const indexCache = new Map<CjkCode, Map<string, CjkWord>>();
export async function wordIndex(code: CjkCode) {
  let idx = indexCache.get(code);
  if (!idx) {
    const data = await loadCjk(code);
    idx = new Map();
    for (const w of data.words) if (!idx.has(w.w)) idx.set(w.w, w);
    indexCache.set(code, idx);
  }
  return idx;
}

/** Nhãn gắn lên `Deck.topic` để biết bộ thẻ này sinh từ bộ nào của kho. */
export const setTopic = (pathId: string, setIndex: number) => `cjk:${pathId}:${setIndex}`;
export function parseSetTopic(topic: string | null | undefined) {
  const m = topic?.match(/^cjk:(.+):(\d+)$/);
  return m ? { pathId: m[1], setIndex: Number(m[2]) } : null;
}

/** Nghĩa hiện trên thẻ: tiếng Việt nếu có, không thì tiếng Anh. */
export const meaningOf = (w: CjkWord) => w.vi ?? w.en ?? "";

/** Cách đọc lưu vào `DictionaryItem.phonetic`, theo đúng hệ của thứ tiếng. */
export const readingOf = (code: CjkCode, w: CjkWord) =>
  code === "ko" ? w.p ?? "" : code === "cmn-TW" ? [w.r, w.p].filter(Boolean).join(" · ") : w.r ?? w.p ?? "";
