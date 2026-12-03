import { SchemaType, type Schema } from "@google/generative-ai";
import { modelsWithFallback } from "@/lib/gemini";
import { generateWithRetry } from "@/lib/aiRetry";
import { FAST_MODEL, FAST_FALLBACKS } from "@/lib/fastModels";
import {
  fillGap, hasGap, normalize, HINT_SET_SIZE, HARD_SET_SIZE,
  type CourseCard, type CourseItem, type GrammarCourse, type ItemKind, type WorkedExample,
} from "./course";

/**
 * Soạn khoá bài theo bậc cho một điểm ngữ pháp, chia BA lượt gọi AI:
 *
 *   lesson — thẻ mở đầu, 2–4 quy tắc + 1 lỗi hay mắc (mỗi thẻ một ví dụ làm mẫu), thẻ tổng kết
 *   items  — 7 câu cho mỗi thẻ (2 chọn, 2 điền, 3 viết lại/sửa lỗi): dùng trong bài và để chữa
 *   sets   — 35 câu cho hai bộ luyện (15 có gợi ý, 20 không gợi ý)
 *
 * Chia ra vì một lượt viết cả ~60 câu mất quá 50 giây — quá hạn 60 giây của hàm
 * Vercel. Mỗi lượt là một request riêng do trình duyệt gọi lần lượt.
 *
 * Câu chữ do AI viết mới theo khung của dự án — không chép câu, bài tập hay lời
 * giải thích của trang nào (kể cả trang được dùng làm mẫu tính năng).
 */

export type CoursePart = "lesson" | "items" | "sets";

export interface GenContext {
  targetLanguage: string;
  explainIn: string;
  /** Người học đơn ngữ (giải thích bằng chính thứ tiếng đang học) thì bỏ phần dịch. */
  monolingual: boolean;
  level: string;
  scale: string;
  familyTitle: string;
  groupTitle: string;
  pointTitle: string;
  /** Ghi chú soạn tay (quy tắc, lỗi hay gặp) — bài sinh ra không được nói ngược. */
  pinned: string;
}

// Đo trước khi đặt: xem ghi chú ở route `course`.
export const PART_TIMEOUT_MS = 45_000;
const BUDGET_MS = 55_000;

const EXAMPLE: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    en: { type: SchemaType.STRING },
    gloss: { type: SchemaType.STRING },
    focus: { type: SchemaType.STRING, description: "Đúng chữ thể hiện điểm ngữ pháp, chép nguyên văn từ câu" },
  },
  required: ["en", "gloss", "focus"],
};

const CARD = (withWorked: boolean): Schema => ({
  type: SchemaType.OBJECT,
  properties: {
    title: { type: SchemaType.STRING },
    body: { type: SchemaType.STRING, description: "1 câu dẫn rồi 2–4 dòng bắt đầu bằng '- '. Ngắn." },
    formula: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING }, description: "0–2 công thức, vd 'S + did not + V'" },
    examples: { type: SchemaType.ARRAY, items: EXAMPLE, description: "2–3 ví dụ" },
    ...(withWorked
      ? {
          worked: {
            type: SchemaType.OBJECT,
            description: "Một ví dụ làm mẫu: biến đổi câu nguồn thành câu đích qua 2–3 bước",
            properties: {
              instruction: { type: SchemaType.STRING },
              source: { type: SchemaType.STRING },
              target: { type: SchemaType.STRING },
              steps: {
                type: SchemaType.ARRAY,
                items: {
                  type: SchemaType.OBJECT,
                  properties: {
                    do: { type: SchemaType.STRING, description: "Việc làm ở bước này (ngôn ngữ giải thích)" },
                    result: { type: SchemaType.STRING, description: "Câu sau bước này (thứ tiếng đang học)" },
                  },
                  required: ["do", "result"],
                },
              },
            },
            required: ["instruction", "source", "target", "steps"],
          },
        }
      : {}),
  },
  required: ["title", "body", "formula", "examples", ...(withWorked ? ["worked"] : [])],
});

const LESSON_SCHEMA: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    sample: { type: SchemaType.STRING, description: "Một câu ví dụ ngắn, điển hình nhất cho điểm này" },
    intro: CARD(false),
    rules: { type: SchemaType.ARRAY, items: CARD(true), description: "2–4 quy tắc" },
    mistake: CARD(true),
    recap: CARD(false),
  },
  required: ["sample", "intro", "rules", "mistake", "recap"],
};

const ITEM: Schema = {
  type: SchemaType.OBJECT,
  properties: {
    card: { type: SchemaType.NUMBER, description: "Số thứ tự thẻ quy tắc mà câu này luyện (từ 1)" },
    kind: { type: SchemaType.STRING, format: "enum", enum: ["choice", "gap", "transform", "fix"] },
    instruction: { type: SchemaType.STRING },
    source: { type: SchemaType.STRING },
    gloss: { type: SchemaType.STRING },
    target: { type: SchemaType.STRING },
    accepted: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    answer: { type: SchemaType.STRING },
    options: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    hint: { type: SchemaType.STRING },
    explain: { type: SchemaType.STRING },
  },
  required: ["card", "kind", "instruction", "source", "gloss", "target", "accepted", "answer", "options", "hint", "explain"],
};

const ITEM_NO_CARD: Schema = {
  ...ITEM,
  properties: Object.fromEntries(Object.entries(ITEM.properties ?? {}).filter(([k]) => k !== "card")),
  required: (ITEM.required ?? []).filter((k) => k !== "card"),
};

/** Câu luyện theo từng thẻ — ép đúng số nhóm và số câu, kẻo model ra mỗi thẻ một câu. */
const groupedSchema = (groups: number): Schema => ({
  type: SchemaType.OBJECT,
  properties: {
    groups: {
      type: SchemaType.ARRAY,
      minItems: groups,
      maxItems: groups,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          card: { type: SchemaType.NUMBER },
          items: { type: SchemaType.ARRAY, minItems: 7, maxItems: 8, items: ITEM_NO_CARD },
        },
        required: ["card", "items"],
      },
    },
  },
  required: ["groups"],
});

// Không ép số câu bằng minItems/maxItems ở đây: 20 phần tử × ITEM làm Gemini
// báo 400 "schema produces a constraint that has too many states" (đo 04/12).
// Số câu nằm trong lời nhắc; thiếu vài câu thì bộ ngắn hơn chứ không hỏng.
const SET_SCHEMA: Schema = {
  type: SchemaType.OBJECT,
  properties: { items: { type: SchemaType.ARRAY, items: ITEM } },
  required: ["items"],
};

function baseRules(ctx: GenContext) {
  return `Bạn soạn bài ngữ pháp ${ctx.targetLanguage} cho người tự học trình độ ${ctx.level} (thang ${ctx.scale}).

Quy tắc chung:
- Giải thích, tiêu đề, yêu cầu đề, gợi ý viết bằng ${ctx.explainIn}. Câu ví dụ và câu đề viết bằng ${ctx.targetLanguage}.
- ${ctx.monolingual ? 'Trường "gloss" để chuỗi rỗng.' : `Trường "gloss" là nghĩa của câu bằng ${ctx.explainIn}.`}
- Viết bằng lời của chính bạn, câu mới hoàn toàn. Không chép câu chữ hay bài tập của sách hay trang web nào.
- Từ vựng trong tầm ${ctx.level}: đang dạy ngữ pháp, không đánh đố từ vựng.
- Câu là câu người ta nói thật, ngắn (dưới 14 từ).${ctx.pinned ? `\n\n${ctx.pinned}\n\nKhông nói ngược những điều trên; đừng chép lại nguyên các câu Sai/Đúng ở đó.` : ""}`;
}

const ITEM_RULES = `Cách viết từng dạng câu:
- choice: "source" là câu có đúng MỘT chỗ trống "___". "options" 3 phương án, chỉ một đúng; "answer" = phương án đúng (chép y hệt); "target" = câu hoàn chỉnh đã điền. Phương án sai là lỗi người học hay mắc thật.
- gap: "source" có đúng MỘT chỗ trống "___", có thể kèm gợi ý trong ngoặc ngay sau, vd "She ___ (go) home."; "answer" = chữ điền vào; "target" = câu hoàn chỉnh; "options" = 3 chữ để chọn (có "answer").
- transform: "instruction" là yêu cầu biến đổi, chọn một trong các mẫu: đổi sang phủ định / câu hỏi / thì khác, đổi chủ ngữ thành "…", nối hai câu bằng "…", thêm "…" vào câu, đổi "…" sang số nhiều / so sánh hơn, thay "…" bằng "…", viết lại câu bắt đầu bằng "…", đặt câu hỏi với "…". "source" câu gốc, "target" câu đích; "answer" để rỗng; "options" rỗng.
- fix: "source" là câu SAI đúng một chỗ, đúng lỗi của điểm ngữ pháp này; "target" câu đã sửa; "instruction" = "Câu này sai một chỗ, gõ lại cho đúng" (theo ngôn ngữ giải thích); "answer" rỗng; "options" rỗng.
- "accepted": các cách viết khác cũng đúng của "target" (vd dạng viết tắt / không viết tắt), có thể rỗng.
- "hint": một câu nhắc hướng làm, KHÔNG lộ đáp án. "explain": một câu nói vì sao đáp án đúng.`;

const ruleCards = (cards: CourseCard[]) => cards.filter((c) => c.kind === "rule" || c.kind === "mistake");

interface Call {
  system: string;
  prompt: string;
  schema: Schema;
}

export function lessonCall(ctx: GenContext): Call {
  return {
    system: `${baseRules(ctx)}

Soạn khung bài hướng dẫn:
- "intro": định nghĩa ngắn — điểm này dùng để làm gì.
- "rules": 2–4 quy tắc, mỗi quy tắc một ý dạy được (cấu tạo, cách dùng, ngoại lệ). Mỗi quy tắc có một "worked" — ví dụ làm mẫu biến câu nguồn thành câu đích qua 2–3 bước, bước cuối cho ra đúng câu đích.
- "mistake": lỗi người Việt hay mắc nhất với điểm này (tiêu đề nói rõ lỗi), có "worked" sửa câu sai thành câu đúng.
- "recap": tổng kết 3–4 dòng.`,
    prompt: head(ctx),
    schema: LESSON_SCHEMA,
  };
}

const head = (ctx: GenContext) =>
  `Họ: ${ctx.familyTitle}\nNhóm: ${ctx.groupTitle}\nĐiểm ngữ pháp: ${ctx.pointTitle}\nCấp: ${ctx.level}`;

const cardList = (cards: CourseCard[]) =>
  ruleCards(cards)
    .map((c, i) => `${i + 1}. ${c.title}${c.formula.length ? ` (${c.formula.join("; ")})` : ""}`)
    .join("\n");

/** Câu luyện cho một nhóm thẻ (số thứ tự tính từ 1 trong danh sách thẻ quy tắc). */
export function itemsCall(ctx: GenContext, cards: CourseCard[], numbers: number[]): Call {
  const all = ruleCards(cards);
  const mine = numbers.map((n) => `${n}. ${all[n - 1]?.title}${all[n - 1]?.kind === "mistake" ? " (lỗi hay mắc)" : ""}`).join("\n");
  return {
    system: `${baseRules(ctx)}

${ITEM_RULES}

Ra câu luyện cho TỪNG thẻ được giao: mỗi thẻ một nhóm, "card" = số thứ tự của thẻ, đúng 7 câu —
2 choice, 2 gap, 2 transform, 1 fix (thẻ lỗi hay mắc: 2 choice, 2 gap, 1 transform, 2 fix).
Câu phải luyện ĐÚNG quy tắc của thẻ đó.`,
    prompt: `${head(ctx)}\n\nToàn bộ thẻ của bài:\n${cardList(cards)}\n\nThẻ được giao lượt này:\n${mine}`,
    schema: groupedSchema(numbers.length),
  };
}

export function setCall(ctx: GenContext, cards: CourseCard[], kind: "hint" | "hard"): Call {
  const spec =
    kind === "hint"
      ? `15 câu cho BỘ CÓ GỢI Ý: 5 choice, 5 gap, 3 transform, 2 fix.`
      : `20 câu cho BỘ KHÔNG GỢI Ý (khó hơn, người học phải tự viết): 6 gap, 8 transform, 6 fix.`;
  return {
    system: `${baseRules(ctx)}

${ITEM_RULES}

Ra ${spec}
Trải đều các thẻ quy tắc ("card" = số thứ tự thẻ, mỗi thẻ ít nhất 3 câu). Câu mới, không trùng nhau.`,
    prompt: `${head(ctx)}\n\nCác thẻ quy tắc:\n${cardList(cards)}`,
    schema: SET_SCHEMA,
  };
}

export async function runCall(call: Call): Promise<unknown> {
  const model = modelsWithFallback(
    {
      generationConfig: { responseMimeType: "application/json", responseSchema: call.schema, temperature: 0.7 },
      systemInstruction: call.system,
    },
    FAST_MODEL,
    FAST_FALLBACKS
  );
  const result = await generateWithRetry(model, call.prompt, { timeoutMs: PART_TIMEOUT_MS, totalBudgetMs: BUDGET_MS });
  return JSON.parse(result.response.text()) as unknown;
}

/** Nhóm theo thẻ → danh sách phẳng có "card". */
export const flattenGroups = (raw: unknown) => ({
  items: ((raw as { groups?: { card?: unknown; items?: unknown[] }[] })?.groups ?? []).flatMap((g) =>
    (Array.isArray(g?.items) ? g.items : []).map((it) => ({ ...(it as object), card: g.card }))
  ),
});

/**
 * Soạn một phần. Phần items và sets chạy HAI lượt song song (nửa số thẻ / hai
 * bộ), để mỗi request xong trong ~25 giây thay vì ~45.
 */
export async function generatePart(part: CoursePart, ctx: GenContext, cards: CourseCard[]) {
  if (part === "lesson") return shapeLesson(await runCall(lessonCall(ctx)));
  if (part === "items") {
    const n = ruleCards(cards).length;
    const all = Array.from({ length: n }, (_, i) => i + 1);
    const half = Math.ceil(n / 2);
    const groups = n > 2 ? [all.slice(0, half), all.slice(half)] : [all];
    const raws = await Promise.allSettled(groups.map((g) => runCall(itemsCall(ctx, cards, g))));
    const ok = raws.flatMap((r) => (r.status === "fulfilled" ? flattenGroups(r.value).items : []));
    if (!ok.length) {
      const fail = raws.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
      throw fail?.reason ?? new Error("AI không ra được câu luyện");
    }
    return shapeItems({ items: ok }, cards, "i");
  }
  const [hint, hard] = await Promise.allSettled([runCall(setCall(ctx, cards, "hint")), runCall(setCall(ctx, cards, "hard"))]);
  if (hint.status === "rejected") throw hint.reason;
  if (hard.status === "rejected") throw hard.reason;
  const h = shapeItems(hint.value, cards, "s");
  const d = shapeItems(hard.value, cards, "t");
  return {
    items: [...h.slice(0, HINT_SET_SIZE), ...d.slice(0, HARD_SET_SIZE)],
    sets: { hint: h.slice(0, HINT_SET_SIZE).map((i) => i.id), hard: d.slice(0, HARD_SET_SIZE).map((i) => i.id) },
  };
}

// ── Soát và ghép ────────────────────────────────────────────────────────────

const str = (x: unknown) => (typeof x === "string" ? x.trim() : "");
const strs = (x: unknown) => (Array.isArray(x) ? x.map(str).filter(Boolean) : []);

interface RawCard {
  title?: unknown; body?: unknown; formula?: unknown; examples?: unknown;
  worked?: { instruction?: unknown; source?: unknown; target?: unknown; steps?: unknown };
}

function card(raw: RawCard | undefined, id: string, kind: CourseCard["kind"]): CourseCard | null {
  if (!raw || !str(raw.title)) return null;
  const examples = (Array.isArray(raw.examples) ? raw.examples : [])
    .map((e: { en?: unknown; gloss?: unknown; focus?: unknown }) => ({ en: str(e?.en), gloss: str(e?.gloss), focus: str(e?.focus) }))
    .filter((e) => e.en);
  return { id, kind, title: str(raw.title), body: str(raw.body), formula: strs(raw.formula).slice(0, 3), examples: examples.slice(0, 3) };
}

function worked(raw: RawCard | undefined, cardId: string): WorkedExample | null {
  const w = raw?.worked;
  if (!w || !str(w.source) || !str(w.target)) return null;
  const steps = (Array.isArray(w.steps) ? w.steps : [])
    .map((s: { do?: unknown; result?: unknown }) => ({ do: str(s?.do), result: str(s?.result) }))
    .filter((s) => s.do && s.result);
  if (!steps.length) return null;
  // Bước cuối phải ra đúng câu đích; lệch thì sửa câu đích theo bước cuối.
  const target = normalize(steps.at(-1)!.result) === normalize(str(w.target)) ? str(w.target) : steps.at(-1)!.result;
  return { id: `w-${cardId}`, cardId, instruction: str(w.instruction), source: str(w.source), target, steps: steps.slice(0, 4) };
}

/** Lượt "lesson" → thẻ + làm mẫu. Trả null nếu thiếu phần cốt lõi. */
export function shapeLesson(raw: unknown): Pick<GrammarCourse, "sample" | "cards" | "worked"> | null {
  const r = (raw ?? {}) as { sample?: unknown; intro?: RawCard; rules?: RawCard[]; mistake?: RawCard; recap?: RawCard };
  const rulesRaw = (Array.isArray(r.rules) ? r.rules : []).slice(0, 4);
  const cards: CourseCard[] = [];
  const work: WorkedExample[] = [];
  const intro = card(r.intro, "intro", "intro");
  if (intro) cards.push(intro);
  rulesRaw.forEach((rc, i) => {
    const c = card(rc, `r${i + 1}`, "rule");
    if (!c) return;
    cards.push(c);
    const w = worked(rc, c.id);
    if (w) work.push(w);
  });
  const m = card(r.mistake, "m1", "mistake");
  if (m) {
    cards.push(m);
    const w = worked(r.mistake, m.id);
    if (w) work.push(w);
  }
  const recap = card(r.recap, "recap", "recap");
  if (recap) cards.push(recap);
  if (cards.filter((c) => c.kind === "rule").length < 1) return null;
  return { sample: str(r.sample), cards, worked: work };
}

/** Soát từng câu: dạng nào sai luật của dạng đó thì bỏ, đừng để người học gặp câu hỏng. */
export function shapeItems(raw: unknown, cards: CourseCard[], prefix: string): CourseItem[] {
  const ruleCards = cards.filter((c) => c.kind === "rule" || c.kind === "mistake");
  const list = (raw as { items?: unknown[] })?.items;
  const out: CourseItem[] = [];
  (Array.isArray(list) ? list : []).forEach((x) => {
    const r = x as Record<string, unknown>;
    const kind = str(r.kind) as ItemKind;
    if (!["choice", "gap", "transform", "fix"].includes(kind)) return;
    const idx = Math.round(Number(r.card)) - 1;
    const cardRef = ruleCards[idx] ?? ruleCards[0];
    if (!cardRef) return;
    const source = str(r.source);
    let target = str(r.target);
    let answer = str(r.answer);
    let options = strs(r.options);
    if (!source || !target) return;

    if (kind === "choice") {
      options = [...new Set(options)];
      if (options.length < 2 || options.length > 4) return;
      const hit = options.find((o) => normalize(o) === normalize(answer));
      if (!hit) return;
      answer = hit;
      // Câu đích là câu đề đã điền — model hay để mỗi chữ đáp án.
      if (hasGap(source)) target = fillGap(source, answer);
    } else if (kind === "gap") {
      if ((source.match(/_{2,}/g) ?? []).length !== 1 || !answer) return;
      // Câu đích phải là câu đề điền đáp án (bỏ phần gợi ý trong ngoặc).
      const filled = fillGap(source.replace(/(_{2,})\s*\([^)]*\)/, "$1"), answer);
      if (normalize(filled) !== normalize(target)) target = filled;
      options = [...new Set(options)];
      if (options.length && !options.some((o) => normalize(o) === normalize(answer))) options = [];
    } else {
      if (normalize(source) === normalize(target)) return;
      if (hasGap(source)) return;
      answer = "";
      options = [];
    }

    out.push({
      id: `${prefix}${out.length + 1}`,
      kind,
      cardId: cardRef.id,
      instruction: str(r.instruction),
      source,
      gloss: str(r.gloss),
      target,
      accepted: strs(r.accepted).filter((a) => normalize(a) !== normalize(target)).slice(0, 4),
      answer,
      options,
      hint: str(r.hint),
      explain: str(r.explain),
    });
  });
  return out;
}

export function parseCourse(raw: string | null): GrammarCourse | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as GrammarCourse;
    return c && Array.isArray(c.cards) && Array.isArray(c.items) ? c : null;
  } catch {
    return null;
  }
}
