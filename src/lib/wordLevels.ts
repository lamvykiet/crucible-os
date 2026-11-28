import { LEVEL_WORDS } from "./vocabPacks/openLists.data";

/**
 * Tra nhanh cấp CEFR, IPA (giọng Mỹ) và từ loại của một từ tiếng Anh từ danh
 * sách mở đã nạp sẵn (CEFR-J + Octanove C1/C2 + CMUdict).
 *
 * Dùng để từ điển KHÔNG phải hỏi AI những thứ đã có dữ kiện chuẩn: cấp độ do
 * AI đoán hay lệch một hai bậc, và phiên âm AI viết đôi khi sai dấu nhấn.
 *
 * Chỉ chạy ở máy chủ: khối dữ liệu ~300 KB không nên vào bundle trình duyệt.
 */
interface WordInfo {
  level: string;
  ipaUs: string;
  pos: string;
}

let index: Map<string, WordInfo> | null = null;

function build() {
  const map = new Map<string, WordInfo>();
  for (const [level, block] of Object.entries(LEVEL_WORDS)) {
    for (const line of block.split("\n")) {
      if (!line) continue;
      const [term, ipaUs = "", pos = ""] = line.split("|");
      const key = term.toLowerCase();
      // Khối được duyệt từ A1 lên C2 — giữ cấp thấp nhất nếu một từ có ở hai cấp.
      if (!map.has(key)) map.set(key, { level, ipaUs, pos });
    }
  }
  return map;
}

/**
 * Các dạng gốc có thể của một từ đã chia: số nhiều, quá khứ, -ing, so sánh.
 * Danh sách chỉ ghi dạng gốc ("circumstance"), còn người học hay bôi đen đúng
 * chữ trong câu ("circumstances") — không đưa về gốc thì từ quen cũng bị coi là
 * "cấp ước lượng".
 */
function baseForms(word: string): string[] {
  const w = word;
  const out: string[] = [];
  if (w.endsWith("ies")) out.push(w.slice(0, -3) + "y");
  if (w.endsWith("es")) out.push(w.slice(0, -2));
  if (w.endsWith("s") && !w.endsWith("ss")) out.push(w.slice(0, -1));
  if (w.endsWith("ied")) out.push(w.slice(0, -3) + "y");
  if (w.endsWith("iest")) out.push(w.slice(0, -4) + "y");
  if (w.endsWith("ier")) out.push(w.slice(0, -3) + "y");
  if (w.endsWith("ed")) out.push(w.slice(0, -2), w.slice(0, -1));
  if (w.endsWith("ing")) out.push(w.slice(0, -3), w.slice(0, -3) + "e");
  if (w.endsWith("er")) out.push(w.slice(0, -2), w.slice(0, -1));
  if (w.endsWith("est")) out.push(w.slice(0, -3), w.slice(0, -2));
  // Phụ âm cuối nhân đôi: stopped → stop, running → run.
  for (const f of [...out]) if (/([b-df-hj-np-tv-z])\1$/.test(f)) out.push(f.slice(0, -1));
  return out.filter((f) => f.length >= 2);
}

export function wordInfo(term: string): WordInfo | null {
  index ??= build();
  const key = term.trim().toLowerCase();
  const direct = index.get(key);
  if (direct) return direct;
  // Chỉ đưa về gốc với một chữ đơn; cụm từ thì phải khớp nguyên văn.
  if (key.includes(" ")) return null;
  for (const form of baseForms(key)) {
    const hit = index.get(form);
    // IPA của dạng gốc không phải IPA của chữ đã chia — chỉ mượn cấp và từ loại.
    if (hit) return { ...hit, ipaUs: "" };
  }
  return null;
}
