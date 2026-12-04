/**
 * Xử lý chữ cho bốn thứ tiếng Á Đông, dùng được cả máy chủ lẫn trình duyệt.
 */

const MARKS: Record<string, string> = {
  ā: "a1", á: "a2", ǎ: "a3", à: "a4", ē: "e1", é: "e2", ě: "e3", è: "e4",
  ī: "i1", í: "i2", ǐ: "i3", ì: "i4", ō: "o1", ó: "o2", ǒ: "o3", ò: "o4",
  ū: "u1", ú: "u2", ǔ: "u3", ù: "u4", ǖ: "v1", ǘ: "v2", ǚ: "v3", ǜ: "v4",
};

/**
 * Số thanh của từng âm tiết, dạng "3-4" như cột `DictionaryItem.tone` đang dùng.
 * "nǐ hǎo" → "3-3"; âm không dấu là thanh nhẹ (5). Pinyin viết liền ("bàba") thì
 * đếm theo số nguyên âm mang dấu + đoán thanh nhẹ ở cuối — đủ cho bài luyện thanh.
 */
export function pinyinTones(pinyin: string | null | undefined): string | null {
  if (!pinyin) return null;
  const sylls = pinyin.trim().split(/[\s'·-]+/).filter(Boolean);
  const tones: number[] = [];
  for (const s of sylls) {
    const marked = [...s].map((c) => MARKS[c]).filter(Boolean);
    if (sylls.length === 1 && marked.length > 1) {
      // viết liền: mỗi dấu một âm tiết
      for (const m of marked) tones.push(Number(m.slice(-1)));
      continue;
    }
    tones.push(marked.length ? Number(marked[0].slice(-1)) : 5);
  }
  return tones.length ? tones.join("-") : null;
}

/** Bỏ dấu thanh, số thanh, khoảng trắng — để so pinyin/romaji "gần đúng". */
export function plainLatin(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ü|u:|v/g, "u")
    .replace(/[0-9\s'’·\-.,!?;:()]/g, "");
}

/** Bỏ dấu câu và khoảng trắng — để so chữ Hán/kana/hangul. */
export function plainScript(s: string) {
  return s.replace(/[\s.,!?;:()（）。、，！？～〜・\-"'「」]/g, "");
}

/** Pinyin có dấu → "ni3hao3" để so khi người học gõ số thanh. */
export function numberedPinyin(s: string) {
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((syl) => {
      let tone = "";
      const base = [...syl.normalize("NFC")]
        .map((c) => {
          const m = MARKS[c];
          if (m) {
            tone = m.slice(-1);
            return m[0] === "v" ? "u" : m[0];
          }
          return c;
        })
        .join("");
      return base + tone;
    })
    .join("")
    .replace(/[^a-z0-9]/g, "");
}

/** Hiragana ↔ katakana để chấp nhận cả hai khi gõ cách đọc tiếng Nhật. */
export const toHiragana = (s: string) =>
  [...s].map((c) => {
    const code = c.codePointAt(0)!;
    return code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 0x60) : c;
  }).join("");

export const isHanChar = (ch: string) => /\p{Script=Han}/u.test(ch);
export const hanChars = (s: string) => [...new Set([...s].filter(isHanChar))];
