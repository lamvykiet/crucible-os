import { SchemaType, type Schema } from "@google/generative-ai";
import { modelsWithFallback } from "@/lib/gemini";
import { FAST_MODEL, FAST_FALLBACKS } from "@/lib/fastModels";
import { generateWithRetry } from "@/lib/aiRetry";
import type { ExamDef, ExamItem, ExamPaper, ExamSection } from "./exams";

/** Soạn một đề mới bằng Gemini — mỗi phần một lượt gọi, chạy song song. Chỉ dùng ở máy chủ. */
const ITEM: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    kind: { type: SchemaType.STRING, description: "choice | order | fill" },
    script: { type: SchemaType.STRING, description: "Chỉ phần Nghe: lời băng (một người nói, hoặc hội thoại dạng 'A：… B：…'). Bỏ trống ở phần khác." },
    passage: { type: SchemaType.STRING, description: "Đoạn đọc nếu câu hỏi dựa trên đoạn văn; bỏ trống nếu không." },
    prompt: { type: SchemaType.STRING, description: "Câu hỏi/đề bài. Có chỗ trống thì viết ____ ." },
    options: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING }, description: "choice: 3–4 phương án; order: các mảnh từ cần xếp (đã xáo); fill: mảng rỗng" },
    answer: { type: SchemaType.STRING, description: "choice: chép NGUYÊN VĂN phương án đúng; order: câu hoàn chỉnh xếp đúng; fill: cụm từ đúng" },
    explanation: { type: SchemaType.STRING, description: "Giải thích ngắn bằng tiếng Việt, có dịch nghĩa câu" },
  },
  required: ["kind", "prompt", "options", "answer", "explanation"],
};
const SECTION_SCHEMA: Schema = {
  type: SchemaType.OBJECT,
  properties: { items: { type: SchemaType.ARRAY, items: ITEM } },
  required: ["items"],
};

function clean(raw: Partial<ExamItem>, section: ExamSection): ExamItem | null {
  const kind = raw.kind === "order" || raw.kind === "fill" ? raw.kind : "choice";
  const prompt = String(raw.prompt ?? "").trim();
  const answer = String(raw.answer ?? "").trim();
  const options = (Array.isArray(raw.options) ? raw.options : []).map((o) => String(o).trim()).filter(Boolean);
  if (!prompt && !raw.script) return null;
  if (!answer) return null;
  if (kind === "choice" && (options.length < 2 || !options.includes(answer))) return null;
  if (kind === "order" && options.length < 2) return null;
  // Điền tự do chỉ ở phần Viết (đáp án ngắn, một lời giải); phần khác điền tự do thì
  // nhiều cách đúng mà máy chỉ chấm được một — bỏ câu đó.
  if (kind === "fill" && section.id !== "writing") return null;
  if (section.id === "listening" && !String(raw.script ?? "").trim()) return null;
  return {
    kind,
    script: section.id === "listening" ? String(raw.script).trim() : undefined,
    passage: raw.passage ? String(raw.passage).trim() || undefined : undefined,
    prompt,
    options: kind === "fill" ? [] : options,
    answer,
    explanation: String(raw.explanation ?? "").trim(),
  };
}

export async function compose(def: ExamDef): Promise<ExamPaper> {
  const sys = `Bạn là người ra đề luyện thi ${def.title} cho người Việt tự học. ${def.brief}
Luật: tự soạn câu mới, KHÔNG chép đề thi thật hay đề của trang nào. Mỗi câu chỉ một đáp án đúng, phương án nhiễu hợp lý cùng loại. Đề không được lộ sẵn đáp án. Không đánh A/B/C/D trước phương án. Đề bài và phương án viết bằng ngôn ngữ đang thi; chỉ giải thích viết bằng tiếng Việt.`;
  const call = (s: ExamSection) =>
    generateWithRetry(
      modelsWithFallback({ generationConfig: { responseMimeType: "application/json", responseSchema: SECTION_SCHEMA, temperature: 0.8 }, systemInstruction: sys }, FAST_MODEL, FAST_FALLBACKS),
      `Soạn phần ${s.title.toUpperCase()} gồm đúng ${s.count + 2} câu. Dạng câu: ${s.kinds}. ${s.id === "writing" ? "Dùng kind \"order\" hoặc \"fill\" theo dạng câu." : "Mọi câu dùng kind \"choice\" (3–4 phương án), trừ khi dạng câu ghi rõ dạng order."}${
        s.id === "listening" ? " Mỗi câu PHẢI có 'script' là lời băng nghe (máy sẽ đọc, người học không thấy chữ); câu hỏi trả lời được chỉ nhờ nghe script." : ""
      }${s.id === "reading" || s.id === "grammar" ? " Câu đọc hiểu đưa đoạn văn vào 'passage' (mỗi đoạn dùng cho 1–3 câu, lặp lại đúng nguyên văn đoạn ở các câu dùng chung)." : ""}`,
      { timeoutMs: 45_000, totalBudgetMs: 54_000 }
    ).then((r) => JSON.parse(r.response.text()) as { items?: Partial<ExamItem>[] });

  const results = await Promise.all(def.sections.map(call));
  const sections = def.sections.map((s, i) => ({
    id: s.id,
    title: s.title,
    minutes: s.minutes,
    items: (results[i].items ?? []).map((it) => clean(it, s)).filter((x): x is ExamItem => !!x).slice(0, s.count),
  }));
  const short = sections.find((s, i) => s.items.length < Math.ceil(def.sections[i].count * 0.7));
  if (short) throw new Error(`Phần ${short.title} thiếu câu hợp lệ`);
  return { sections };
}

