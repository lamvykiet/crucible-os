/**
 * Bộ luyện ngữ pháp kiểu VocaPy cho Trung / Đài / Nhật / Hàn.
 *
 * Mỗi điểm ngữ pháp (khung soạn tay trong `src/lib/grammar/{cmn,ja,ko}.ts`) có ~20 câu
 * luyện do AI soạn MỘT lần rồi giữ lại, chia bộ 10 câu. Bốn dạng như VocaPy: chọn đáp án,
 * xếp từ thành câu, nối cặp, gõ đáp án. Lưu điểm TỐT NHẤT của từng bộ; điểm "hoàn thành"
 * khi mọi bộ đều đã có điểm.
 *
 * Lưu ở bảng `PracticeItem` sẵn có (`skill = "cjk-grammar"`, `topic = pointId`) — không
 * thêm bảng. Mọi truy vấn PracticeItem khác đều lọc theo `skill` nên không lẫn.
 *
 * Dùng được cả máy chủ lẫn trình duyệt.
 */

export const GRAMMAR_SKILL = "cjk-grammar";
export const SET_SIZE = 10;

export type GKind = "choice" | "reorder" | "match" | "text";

/** Một câu, bản đầy đủ (chỉ ở máy chủ). */
export interface GItem {
  kind: GKind;
  prompt: string;
  /** choice: phương án. */
  options?: string[];
  /** reorder: các mảnh ĐÃ XÁO. */
  pieces?: string[];
  /** match: vế trái (cố định) và vế phải ĐÃ XÁO. */
  lefts?: string[];
  rights?: string[];
  /**
   * choice: nội dung phương án đúng. reorder: các mảnh theo đúng thứ tự.
   * match: vế phải đúng cho từng vế trái. text: các đáp án chấp nhận.
   */
  answer: string[];
  explanation: string;
}

/** Bản gửi xuống trình duyệt: không có đáp án và giải thích. */
export type PublicItem = Omit<GItem, "answer" | "explanation">;

export type Response = string | string[];

export interface StoredGrammar {
  items: GItem[];
  /** Điểm tốt nhất từng bộ, khoá là số thứ tự bộ (0-based). */
  best: Record<string, { correct: number; total: number }>;
}

/**
 * Chia bộ như VocaPy: mỗi bộ 10 câu; phần dư 1–3 câu gộp vào bộ cuối (23 câu → 10 + 13).
 * Trả về [đầu, cuối) của từng bộ.
 */
export function setRanges(n: number): [number, number][] {
  if (n <= 0) return [];
  let count = Math.ceil(n / SET_SIZE);
  const rest = n % SET_SIZE;
  if (count > 1 && rest > 0 && rest <= 3) count -= 1;
  return Array.from({ length: count }, (_, i) => [i * SET_SIZE, i === count - 1 ? n : (i + 1) * SET_SIZE]);
}

const norm = (s: string) => s.replace(/[\s.,!?;:。、，！？「」『』'"“”‘’()（）·…\-~～]/g, "").toLowerCase();

export function gradeItem(it: GItem, r: Response | null | undefined): boolean {
  if (r == null) return false;
  switch (it.kind) {
    case "choice":
      return typeof r === "string" && r === it.answer[0];
    case "text":
      return typeof r === "string" && !!norm(r) && it.answer.some((a) => norm(a) === norm(r));
    case "reorder":
      return Array.isArray(r) && norm(r.join("")) === norm(it.answer.join(""));
    case "match":
      return Array.isArray(r) && r.length === it.answer.length && r.every((x, i) => x === it.answer[i]);
  }
}

/** Câu trả lời đúng viết thành một dòng để hiện sau khi chấm. */
export function answerText(it: GItem, joiner: string): string {
  if (it.kind === "reorder") return it.answer.join(joiner);
  if (it.kind === "match") return (it.lefts ?? []).map((l, i) => `${l} — ${it.answer[i]}`).join(" · ");
  if (it.kind === "text") return it.answer.join(" / ");
  return it.answer[0];
}

export const toPublic = (it: GItem): PublicItem => ({
  kind: it.kind,
  prompt: it.prompt,
  ...(it.options ? { options: it.options } : {}),
  ...(it.pieces ? { pieces: it.pieces } : {}),
  ...(it.lefts ? { lefts: it.lefts, rights: it.rights } : {}),
});

/** Tiếng Hàn viết cách giữa các cụm; Trung/Nhật viết liền. */
export const pieceJoiner = (code: string) => (code === "ko" ? " " : "");
