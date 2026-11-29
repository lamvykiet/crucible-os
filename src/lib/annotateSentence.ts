import { LEVEL_WORDS } from "./vocabPacks/openLists.data";
import { INFLECTED_WORDS } from "./wordIpa.data";

/**
 * Chú thích từng chữ của một câu tiếng Anh: IPA (giọng Mỹ, CMUdict) và từ loại
 * — cho các "chip từ" của màn Gõ câu (phiên âm trên, nhãn từ loại dưới).
 *
 * KHÔNG gọi AI: tra danh sách đã nạp (CEFR-J/Octanove + dạng đã chia). Từ loại
 * của một chữ nhiều nghĩa ("work" n/v) chọn bằng vài luật theo chữ đứng trước
 * (sau "the/my…" → danh từ, sau "I/you/will/to…" → động từ). Đúng phần lớn câu
 * luyện; giao diện coi là gợi ý, không phải phân tích ngữ pháp chuẩn.
 *
 * Chỉ chạy ở máy chủ — khối dữ liệu ~550 KB.
 */

export type PosCode =
  | "n" | "v" | "adj" | "adv" | "prep" | "pron" | "det" | "art" | "conj" | "modal" | "aux" | "num" | "interj" | "part" | "";

export interface AnnotatedToken {
  /** Chữ như hiện trong câu, kèm dấu câu dính theo. */
  text: string;
  /** IPA, trống nếu không có trong danh sách (tên riêng, từ hiếm). */
  ipa: string;
  pos: PosCode;
  /** Nhãn tiếng Việt cho chip. */
  posVi: string;
  posEn: string;
}

const LABEL: Record<Exclude<PosCode, "">, [string, string]> = {
  n: ["Noun", "Danh từ"], v: ["Verb", "Động từ"], adj: ["Adjective", "Tính từ"], adv: ["Adverb", "Trạng từ"],
  prep: ["Preposition", "Giới từ"], pron: ["Pronoun", "Đại từ"], det: ["Determiner", "Hạn định từ"],
  art: ["Article", "Mạo từ"], conj: ["Conjunction", "Liên từ"], modal: ["Modal verb", "Động từ khuyết thiếu"],
  aux: ["Auxiliary", "Trợ động từ"], num: ["Number", "Số từ"], interj: ["Interjection", "Thán từ"],
  part: ["Particle", "Tiểu từ"],
};

/** Dạng rút gọn hay gặp: IPA (Mỹ) và vai trò — danh sách gốc không có chúng. */
const CONTRACTIONS: Record<string, [string, PosCode]> = {
  "don't": ["doʊnt", "aux"], "doesn't": ["ˈdʌzənt", "aux"], "didn't": ["ˈdɪdənt", "aux"],
  "isn't": ["ˈɪzənt", "aux"], "aren't": ["ɑrnt", "aux"], "wasn't": ["ˈwʌzənt", "aux"], "weren't": ["wɝnt", "aux"],
  "haven't": ["ˈhævənt", "aux"], "hasn't": ["ˈhæzənt", "aux"], "hadn't": ["ˈhædənt", "aux"],
  "can't": ["kænt", "modal"], "couldn't": ["ˈkʊdənt", "modal"], "won't": ["woʊnt", "modal"],
  "wouldn't": ["ˈwʊdənt", "modal"], "shouldn't": ["ˈʃʊdənt", "modal"], "mustn't": ["ˈmʌsənt", "modal"],
  "i'm": ["aɪm", "pron"], "i've": ["aɪv", "pron"], "i'll": ["aɪl", "pron"], "i'd": ["aɪd", "pron"],
  "you're": ["jʊr", "pron"], "you've": ["juv", "pron"], "you'll": ["jul", "pron"],
  "we're": ["wɪr", "pron"], "we've": ["wiv", "pron"], "we'll": ["wil", "pron"],
  "they're": ["ðɛr", "pron"], "they've": ["ðeɪv", "pron"], "they'll": ["ðeɪl", "pron"],
  "he's": ["hiz", "pron"], "she's": ["ʃiz", "pron"], "it's": ["ɪts", "pron"], "that's": ["ðæts", "pron"],
  "there's": ["ðɛrz", "pron"], "let's": ["lɛts", "v"], "what's": ["wʌts", "pron"],
};

const ARTICLES = new Set(["a", "an", "the"]);
const DETERMINERS = new Set(["my", "your", "his", "her", "its", "our", "their", "this", "that", "these", "those", "some", "any", "every", "each", "no", "a", "an", "the"]);
const SUBJECTS = new Set(["i", "you", "we", "they", "he", "she", "it", "people"]);
const MODALS = new Set(["can", "could", "will", "would", "shall", "should", "may", "might", "must"]);
const AUX = new Set(["am", "is", "are", "was", "were", "be", "been", "being", "do", "does", "did", "have", "has", "had"]);

let index: Map<string, { ipa: string; pos: string[] }> | null = null;

function build() {
  const map = new Map<string, { ipa: string; pos: string[] }>();
  const add = (block: string) => {
    for (const line of block.split("\n")) {
      if (!line) continue;
      const [term, ipa = "", pos = ""] = line.split("|");
      const key = term.toLowerCase();
      if (!map.has(key)) map.set(key, { ipa, pos: pos ? pos.split(",") : [] });
    }
  };
  for (const block of Object.values(LEVEL_WORDS)) add(block);
  add(INFLECTED_WORDS);
  return map;
}

const clean = (w: string) => w.toLowerCase().replace(/[’‘]/g, "'").replace(/^[^a-z']+|[^a-z']+$/g, "");

function pickPos(word: string, candidates: string[], prev: string, prevPos: PosCode, next: string, nextCands: string[]): PosCode {
  if (ARTICLES.has(word)) return "art";
  // "used to" + động từ là một cụm động từ (thói quen quá khứ).
  if (word === "used" && next === "to") return "v";
  // "to" trước một động từ là dấu nguyên thể, không phải giới từ.
  if (word === "to" && (prev === "used" || (nextCands.includes("v") && !DETERMINERS.has(next)))) return "part";
  if (MODALS.has(word)) return "modal";
  if (AUX.has(word) && prev !== "to") return candidates.includes("v") && !["is", "are", "am", "was", "were"].includes(word) ? "v" : "aux";
  const has = (p: string) => candidates.includes(p);
  // Giới từ thường gặp: CEFR-J ghi kèm adv/conj ("in", "for"), nhưng trước danh
  // từ/đại từ/mạo từ thì là giới từ.
  if (has("prep") && next && (DETERMINERS.has(next) || nextCands.some((c) => c === "n" || c === "pron" || c === "num"))) return "prep";
  if (has("n") && has("v")) {
    if (DETERMINERS.has(prev) || prevPos === "adj") return "n";
    if (SUBJECTS.has(prev) || MODALS.has(prev) || prev === "to" || prevPos === "adv" || prevPos === "aux" || prevPos === "modal" || prevPos === "part") return "v";
    // -ing ngay sau một động từ: danh động từ/tiếp diễn — vẫn ghi là động từ.
    if (word.endsWith("ing") && prevPos === "v") return "v";
  }
  if (has("adj") && has("adv") && (prevPos === "v" || prevPos === "aux")) return "adv";
  const first = candidates[0] ?? "";
  return (first in LABEL ? first : "") as PosCode;
}

function lookup(word: string) {
  const idx = (index ??= build());
  const c = CONTRACTIONS[word];
  if (c) return { ipa: c[0], pos: [c[1]], fixed: c[1] };
  const direct = idx.get(word);
  if (direct) return { ...direct, fixed: null };
  // Sở hữu cách: "brother's" → tra "brother".
  if (word.endsWith("'s")) {
    const base = idx.get(word.slice(0, -2));
    if (base) return { ipa: "", pos: base.pos, fixed: null };
  }
  return null;
}

export function annotateSentence(sentence: string): AnnotatedToken[] {
  const texts = sentence.trim().split(/\s+/).filter(Boolean);
  const words = texts.map(clean);
  const hits = words.map((w) => (w ? lookup(w) : null));
  const out: AnnotatedToken[] = [];
  let prevPos: PosCode = "";
  texts.forEach((text, i) => {
    const word = words[i];
    const hit = hits[i];
    let pos: PosCode = "";
    if (hit?.fixed) pos = hit.fixed;
    else if (word && hit) pos = pickPos(word, hit.pos, words[i - 1] ?? "", prevPos, words[i + 1] ?? "", hits[i + 1]?.pos ?? []);
    // Chữ lạ viết hoa giữa câu (tên riêng: Minh, Hanoi) hoặc mang 's sở hữu → danh từ.
    else if (word && ((i > 0 && /^[A-Z]/.test(text)) || word.endsWith("'s"))) pos = "n";
    const label = pos ? LABEL[pos] : null;
    out.push({ text, ipa: hit?.ipa ?? "", pos, posEn: label?.[0] ?? "", posVi: label?.[1] ?? "" });
    prevPos = pos;
  });
  return out;
}
