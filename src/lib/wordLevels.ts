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

export function wordInfo(term: string): WordInfo | null {
  index ??= build();
  return index.get(term.trim().toLowerCase()) ?? null;
}
