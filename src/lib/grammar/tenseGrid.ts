/**
 * Bảng 12 thì (3 mốc thời gian × 4 thể) ở tab "Ngữ pháp cốt lõi".
 *
 * Mỗi ô trỏ tới thứ ĐÃ CÓ trong khung tiếng Anh: hoặc cả một nhóm (học A→Z),
 * hoặc một điểm lẻ khi khung gộp thì đó vào nhóm lớn hơn (vd hiện tại hoàn
 * thành tiếp diễn là một điểm trong nhóm "Hiện tại hoàn thành"). Không tạo
 * điểm mới cho đẹp bảng — ô nào khung chưa có thì để trống.
 */
export type TenseCell = { kind: "topic" | "point"; id: string } | null;

export const TENSE_TIMES = [
  { id: "present", en: "Present", vi: "Hiện tại" },
  { id: "past", en: "Past", vi: "Quá khứ" },
  { id: "future", en: "Future", vi: "Tương lai" },
] as const;

export const TENSE_ASPECTS = [
  { id: "simple", en: "Simple", vi: "Đơn" },
  { id: "continuous", en: "Continuous", vi: "Tiếp diễn" },
  { id: "perfect", en: "Perfect", vi: "Hoàn thành" },
  { id: "perfect-continuous", en: "Perfect continuous", vi: "Hoàn thành tiếp diễn" },
] as const;

const EN_GRID: Record<string, Record<string, TenseCell>> = {
  present: {
    simple: { kind: "topic", id: "simple" },
    continuous: { kind: "topic", id: "continuous" },
    perfect: { kind: "topic", id: "perfect" },
    "perfect-continuous": { kind: "point", id: "perfect.perfect-continuous" },
  },
  past: {
    simple: { kind: "topic", id: "simple-past" },
    continuous: { kind: "topic", id: "past-continuous" },
    perfect: { kind: "point", id: "past-perfect.earlier" },
    "perfect-continuous": { kind: "point", id: "past-perfect.continuous" },
  },
  future: {
    simple: { kind: "point", id: "basic-future.will" },
    continuous: { kind: "point", id: "advanced-future.future-continuous" },
    perfect: { kind: "point", id: "advanced-future.future-perfect" },
    "perfect-continuous": { kind: "point", id: "advanced-future.future-perfect-continuous" },
  },
};

/** Bảng của một thứ tiếng; thứ tiếng không chia thì kiểu này (Hàn, Trung…) thì null. */
export const tenseGridFor = (code: string) => (code === "en" ? EN_GRID : null);
