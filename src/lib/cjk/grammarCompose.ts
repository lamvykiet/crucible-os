import { SchemaType, type Schema } from "@google/generative-ai";
import { modelsWithFallback } from "@/lib/gemini";
import { FAST_MODEL, FAST_FALLBACKS } from "@/lib/fastModels";
import { generateWithRetry } from "@/lib/aiRetry";
import type { GItem, GKind } from "./grammarSets";

/** Soạn ~20 câu luyện cho một điểm ngữ pháp Trung/Đài/Nhật/Hàn. Chỉ dùng ở máy chủ. */

const ITEM: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    kind: { type: SchemaType.STRING, description: "choice | reorder | match | text" },
    prompt: { type: SchemaType.STRING, description: "Đề bài. choice/text: câu có chỗ trống ____ (kèm nghĩa tiếng Việt trong ngoặc nếu cần). reorder: nghĩa tiếng Việt của câu cần xếp. match: yêu cầu nối." },
    options: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING }, description: "choice: 3–4 phương án. Dạng khác: mảng rỗng." },
    pieces: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING }, description: "reorder: 3–7 mảnh của câu đúng, theo ĐÚNG thứ tự. Dạng khác: mảng rỗng." },
    pairs: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.OBJECT, properties: { left: { type: SchemaType.STRING }, right: { type: SchemaType.STRING } }, required: ["left", "right"] },
      description: "match: 3–4 cặp nối (vd vế đầu ↔ vế cuối câu, câu ↔ nghĩa). Dạng khác: mảng rỗng.",
    },
    answer: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING }, description: "choice: [chép NGUYÊN VĂN phương án đúng]. text: 1–3 cách viết đúng của cụm điền vào. reorder/match: mảng rỗng." },
    explanation: { type: SchemaType.STRING, description: "Giải thích ngắn bằng tiếng Việt, có dịch nghĩa câu" },
  },
  required: ["kind", "prompt", "explanation"],
};
const SCHEMA: Schema = {
  type: SchemaType.OBJECT,
  properties: { items: { type: SchemaType.ARRAY, items: ITEM } },
  required: ["items"],
};

interface Raw {
  kind?: string;
  prompt?: string;
  options?: string[];
  pieces?: string[];
  pairs?: { left?: string; right?: string }[];
  answer?: string[];
  explanation?: string;
}

const strs = (a: unknown) => (Array.isArray(a) ? a.map((x) => String(x ?? "").trim()).filter(Boolean) : []);

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Xáo cho tới khi khác thứ tự đúng (nếu có thể). */
function shuffleApart(a: string[]): string[] {
  if (new Set(a).size < 2) return a;
  for (let k = 0; k < 8; k++) {
    const s = shuffle(a);
    if (s.some((x, i) => x !== a[i])) return s;
  }
  return [...a].reverse();
}

export function cleanItem(r: Raw): GItem | null {
  const kind = (["choice", "reorder", "match", "text"].includes(String(r.kind)) ? r.kind : "choice") as GKind;
  const prompt = String(r.prompt ?? "").trim();
  const explanation = String(r.explanation ?? "").trim();
  if (!prompt) return null;
  if (kind === "choice") {
    const options = [...new Set(strs(r.options))];
    const answer = strs(r.answer)[0];
    if (options.length < 2 || options.length > 4 || !answer || !options.includes(answer)) return null;
    return { kind, prompt, options, answer: [answer], explanation };
  }
  if (kind === "text") {
    const answer = strs(r.answer).slice(0, 3);
    if (!answer.length || answer.some((a) => a.length > 40)) return null;
    return { kind, prompt, answer, explanation };
  }
  if (kind === "reorder") {
    const pieces = strs(r.pieces);
    if (pieces.length < 3 || pieces.length > 8) return null;
    return { kind, prompt, pieces: shuffleApart(pieces), answer: pieces, explanation };
  }
  const pairs = (Array.isArray(r.pairs) ? r.pairs : [])
    .map((p) => ({ left: String(p?.left ?? "").trim(), right: String(p?.right ?? "").trim() }))
    .filter((p) => p.left && p.right);
  // Vế phải trùng nhau thì không chấm được cặp nào đúng.
  if (pairs.length < 3 || pairs.length > 5 || new Set(pairs.map((p) => p.right)).size !== pairs.length) return null;
  const lefts = pairs.map((p) => p.left);
  const answer = pairs.map((p) => p.right);
  return { kind, prompt, lefts, rights: shuffleApart(answer), answer, explanation };
}

const LANG: Record<string, string> = {
  cmn: "tiếng Trung phổ thông, CHỮ GIẢN THỂ",
  "cmn-TW": "tiếng Hoa Đài Loan, CHỮ PHỒN THỂ, cách dùng từ của Đài Loan",
  ja: "tiếng Nhật (với cấp N5/N4 kèm kana cho kanji khó, viết dạng 漢字(かな))",
  ko: "tiếng Hàn",
};

export async function composeGrammarItems(
  code: string,
  point: { title: string; level: string },
  scale: string,
  groupTitle: string
): Promise<GItem[]> {
  const sys = `Bạn soạn bài luyện ngữ pháp ${LANG[code] ?? code} cho người Việt tự học.
Luật:
- Mọi câu kiểm tra ĐÚNG điểm ngữ pháp được giao, không lạc sang điểm khác. Từ vựng giữ trong tầm cấp ${point.level} (${scale}).
- Tự soạn câu mới, KHÔNG chép sách, đề thi hay trang web nào.
- Mỗi câu chỉ một lời giải đúng. Phương án nhiễu là lỗi người Việt hay mắc thật (vd dịch từng chữ theo tiếng Việt), không ngớ ngẩn.
- Câu, phương án, mảnh xếp viết bằng ngôn ngữ đang học; chỉ phần nghĩa trong đề và giải thích viết tiếng Việt.
- Không đánh A/B/C/D trước phương án. Đề không lộ đáp án.
- Dạng match: mỗi vế trái chỉ ghép được với ĐÚNG MỘT vế phải; không ra cặp hoán đổi cho nhau vẫn đúng.
- Dạng text chỉ dùng khi đáp án là MỘT cụm ngắn duy nhất (1–6 chữ), nêu rõ gợi ý trong ngoặc.`;
  const prompt = `Điểm ngữ pháp: ${point.title}\nNhóm: ${groupTitle}\nCấp: ${point.level}\n\nSoạn đúng 22 câu: 12 câu choice, 5 câu reorder, 2 câu match, 3 câu text. Xếp xen kẽ các dạng, câu dễ trước câu khó.`;
  const res = await generateWithRetry(
    modelsWithFallback({ generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0.7 }, systemInstruction: sys }, FAST_MODEL, FAST_FALLBACKS),
    prompt,
    { timeoutMs: 45_000, totalBudgetMs: 54_000 }
  );
  const parsed = JSON.parse(res.response.text()) as { items?: Raw[] };
  const items = (parsed.items ?? []).map(cleanItem).filter((x): x is GItem => !!x).slice(0, 20);
  if (items.length < 10) throw new Error("AI không soạn đủ câu luyện hợp lệ, thử lại sau");
  return items;
}
