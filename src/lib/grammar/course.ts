/**
 * Bài ngữ pháp theo bậc — phần thuần (không DB, không React).
 *
 * Mô phỏng cách học của aioenglish.com/ngu-phap, nhưng nội dung là của dự án:
 * mỗi điểm ngữ pháp có một "khoá" do AI soạn theo khung trong code rồi lưu lại
 * (`GrammarLesson.course`), gồm thẻ quy tắc, ví dụ làm mẫu từng bước, kho câu
 * luyện và hai bộ luyện cố định.
 *
 * Bốn bậc của một điểm:
 *   0 Chưa học → 1 Làm quen (xong bài hướng dẫn) → 2 Đã nắm (bộ có gợi ý ≥ 80%)
 *   → 3 Thuần thục (bộ không gợi ý ≥ 90%).
 *
 * Bài hướng dẫn: đi qua từng thẻ quy tắc; sau mỗi thẻ là làm mẫu, một câu chọn,
 * một câu điền, một câu viết lại/sửa lỗi. Câu viết lại/sửa lỗi quyết định quy
 * tắc đó qua hay chưa — sai thì chèn tối đa hai vòng chữa (chọn → điền → viết),
 * vẫn sai thì ghi là "yếu" và đi tiếp. Tới thẻ Tổng kết là kiểm tra cuối 5 câu,
 * một lần thử, không gợi ý, đúng ≥ 4/5 mới qua; trượt ba lần là dừng tới mai.
 */

// ── Kiểu dữ liệu ────────────────────────────────────────────────────────────

export type ItemKind = "choice" | "gap" | "transform" | "fix";
export type CardKind = "intro" | "rule" | "mistake" | "recap";

export interface CourseExample {
  en: string;
  /** Nghĩa theo ngôn ngữ giải thích của người học; rỗng nếu học đơn ngữ. */
  gloss: string;
  /** Chữ cần tô trong câu (điểm ngữ pháp nằm ở đâu). */
  focus: string;
}

export interface CourseCard {
  id: string;
  kind: CardKind;
  title: string;
  /** Nhiều dòng; dòng bắt đầu "- " là gạch đầu dòng. */
  body: string;
  formula: string[];
  examples: CourseExample[];
}

export interface WorkedExample {
  id: string;
  cardId: string;
  instruction: string;
  source: string;
  target: string;
  steps: { do: string; result: string }[];
}

export interface CourseItem {
  id: string;
  kind: ItemKind;
  cardId: string;
  /** Yêu cầu ("Đổi sang câu phủ định"…), theo ngôn ngữ giải thích. */
  instruction: string;
  /** Câu đề. Với gap/choice có đúng một chỗ trống "___"; với fix là câu sai. */
  source: string;
  gloss: string;
  /** Câu đúng hoàn chỉnh. */
  target: string;
  accepted: string[];
  /** gap: chữ điền vào chỗ trống. choice: phương án đúng. */
  answer: string;
  /** choice: các phương án (có cả đáp án). gap: các chip để chọn (có thể rỗng). */
  options: string[];
  hint: string;
  explain: string;
}

export interface GrammarCourse {
  v: 1;
  /** Một câu ví dụ ngắn, hiện cạnh tên điểm ở danh sách. */
  sample: string;
  cards: CourseCard[];
  worked: WorkedExample[];
  items: CourseItem[];
  /** Hai bộ luyện cố định — không bao giờ dùng trong bài hướng dẫn. */
  sets?: { hint: string[]; hard: string[] };
}

export const HINT_SET_SIZE = 15;
export const HARD_SET_SIZE = 20;
export const EXIT_SIZE = 5;
export const EXIT_TRIES_PER_DAY = 3;
export const MAX_REMEDIATION_ROUNDS = 2;
export const RUNG_HINT_PCT = 80;
export const RUNG_HARD_PCT = 90;

export const isProduction = (k: ItemKind) => k === "transform" || k === "fix";
export const isRuleCard = (c: CourseCard) => c.kind === "rule" || c.kind === "mistake";

// ── Bậc ─────────────────────────────────────────────────────────────────────

export interface RungInput {
  guidedDone: boolean;
  hintBest: number | null;
  hardBest: number | null;
  known: boolean;
  needsRelearn: boolean;
  /** Đã "nắm" theo cách tính cũ (6 câu trắc nghiệm ≥ 80%) — giữ để khỏi mất tiến độ. */
  legacyMastered?: boolean;
}

export function computeRung(p: RungInput): number {
  if (p.known && !p.needsRelearn) return 3;
  let r = 0;
  if (p.guidedDone) r = 1;
  if ((p.hintBest ?? -1) >= RUNG_HINT_PCT || (p.hardBest ?? -1) >= RUNG_HINT_PCT) r = 2;
  if ((p.hardBest ?? -1) >= RUNG_HARD_PCT) r = 3;
  if (p.legacyMastered && r < 2) r = 2;
  return r;
}

export const RUNG_NAMES: { en: string; vi: string }[] = [
  { en: "Not started", vi: "Chưa học" },
  { en: "Familiar", vi: "Làm quen" },
  { en: "Got it", vi: "Đã nắm" },
  { en: "Mastered", vi: "Thuần thục" },
];

// ── Chuẩn hoá và chấm câu gõ ────────────────────────────────────────────────

const CONTRACTIONS: Record<string, string> = {
  "don't": "do not", "doesn't": "does not", "didn't": "did not", "isn't": "is not",
  "aren't": "are not", "wasn't": "was not", "weren't": "were not", "haven't": "have not",
  "hasn't": "has not", "hadn't": "had not", "won't": "will not", "wouldn't": "would not",
  "can't": "cannot", "couldn't": "could not", "shouldn't": "should not", "mustn't": "must not",
  "needn't": "need not", "mightn't": "might not", "shan't": "shall not",
  "i'm": "i am", "you're": "you are", "we're": "we are", "they're": "they are",
  "i've": "i have", "you've": "you have", "we've": "we have", "they've": "they have",
  "i'll": "i will", "you'll": "you will", "he'll": "he will", "she'll": "she will",
  "we'll": "we will", "they'll": "they will", "it'll": "it will",
  "i'd": "i would", "you'd": "you would", "he'd": "he would", "she'd": "she would",
  "we'd": "we would", "they'd": "they would", "let's": "let us",
  "it's": "it is", "he's": "he is", "she's": "she is", "that's": "that is",
  "there's": "there is", "what's": "what is", "who's": "who is", "where's": "where is",
};

/** Tách chữ đã chuẩn hoá: thường hoá, thống nhất dấu nháy, bỏ dấu câu. */
export function tokens(s: string): string[] {
  return s
    .replace(/[’‘ʼ`´]/g, "'")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}'\s-]/gu, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^['-]+|['-]+$/g, ""))
    .filter(Boolean);
}

export const normalize = (s: string) => tokens(s).join(" ");

/** Như normalize nhưng mở hết dạng viết tắt — "don't" và "do not" coi là một. */
export const loose = (s: string) =>
  tokens(s)
    .map((w) => CONTRACTIONS[w] ?? w)
    .join(" ")
    .replace(/\bcan not\b/g, "cannot");

/**
 * Câu gõ có khớp một trong các đáp án không.
 *
 * Khớp chặt trước; nếu đề KHÔNG hỏi về viết tắt thì cho qua cả khi khác nhau
 * mỗi chỗ viết tắt (gõ "do not" cho đáp án "don't").
 */
export function sameAnswer(typed: string, targets: string[], strictContractions = false): boolean {
  const t = normalize(typed);
  if (!t) return false;
  if (targets.some((x) => normalize(x) === t)) return true;
  if (strictContractions) return false;
  const l = loose(typed);
  return targets.some((x) => loose(x) === l);
}

/** Ghép chữ điền vào câu có "___". */
export const fillGap = (source: string, fill: string) => {
  const out = source.replace(/_{2,}/, fill.trim());
  // Chỗ trống đứng đầu câu thì viết hoa chữ đầu.
  return /^\s*_{2,}/.test(source) ? out.replace(/^\s*(\p{L})/u, (m) => m.toUpperCase()) : out;
};

export const hasGap = (s: string) => /_{2,}/.test(s);

/** Chấm một câu điền: so chữ điền với `answer`, hoặc cả câu với target. */
export function gradeGap(item: CourseItem, fill: string): boolean {
  if (!fill.trim()) return false;
  if (item.answer && sameAnswer(fill, [item.answer], /short|viết tắt|contract/i.test(item.instruction))) return true;
  return sameAnswer(fillGap(item.source, fill), [item.target, ...item.accepted]);
}

export function gradeTyped(item: CourseItem, typed: string): boolean {
  return sameAnswer(typed, [item.target, ...item.accepted]);
}

export function gradeChoice(item: CourseItem, picked: string): boolean {
  return normalize(picked) === normalize(item.answer || item.target);
}

/**
 * "Khung đáp án" (gợi ý bậc 2): giữ chữ cái lẻ, che chữ cái chẵn của mỗi từ.
 * "have been" → "h_v_ b_e_".
 */
export const maskFrame = (s: string) =>
  s
    .split(/(\s+)/)
    .map((w) => (/\s/.test(w) ? w : [...w].map((ch, i) => (i % 2 === 1 && /\p{L}/u.test(ch) ? "_" : ch)).join("")))
    .join("");

export type DiffOp = { op: "same" | "add" | "del"; word: string };

/** So từng chữ (LCS) giữa câu người học và đáp án, để tô chỗ sai. */
export function wordDiff(from: string, to: string): DiffOp[] {
  const a = from.trim().split(/\s+/).filter(Boolean);
  const b = to.trim().split(/\s+/).filter(Boolean);
  const na = a.map(normalize);
  const nb = b.map(normalize);
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--)
    for (let j = n - 1; j >= 0; j--)
      dp[i][j] = na[i] === nb[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (na[i] === nb[j]) {
      out.push({ op: "same", word: b[j] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ op: "del", word: a[i++] });
    else out.push({ op: "add", word: b[j++] });
  }
  while (i < m) out.push({ op: "del", word: a[i++] });
  while (j < n) out.push({ op: "add", word: b[j++] });
  return out;
}

// ── Ngẫu nhiên có hạt giống (để vào lại bài thì chọn câu giống hệt) ─────────

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Băm FNV-1a: đổi nội dung bài là đổi `rev`, bài đang học dở bắt đầu lại.
 * Hai bộ luyện KHÔNG tính vào: chúng soạn sau, dùng câu riêng (s*, t*), thêm vào
 * không làm đổi bài hướng dẫn.
 */
export function courseRev(c: GrammarCourse): string {
  const src = [
    ...c.cards.map((x) => x.id + x.title),
    ...c.items.filter((x) => x.id.startsWith("i")).map((x) => x.id + x.target),
    ...c.worked.map((x) => x.id),
  ].join("|");
  let h = 0x811c9dc5;
  for (let i = 0; i < src.length; i++) {
    h ^= src.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

// ── Bài hướng dẫn ───────────────────────────────────────────────────────────

export type Step =
  | { t: "card"; id: string }
  | { t: "worked"; id: string }
  | { t: "item"; id: string; role: "lesson" | "remedial" | "exit" };

export interface GuidedState {
  rev: string;
  /** Vị trí trong chuỗi soạn sẵn (`guidedSequence`). */
  pos: number;
  /** Bước chèn thêm đang chờ (vòng chữa, kiểm tra cuối) — chạy trước `pos`. */
  queue: Step[];
  passed: string[];
  weak: string[];
  rounds: Record<string, number>;
  /** Câu đã dùng, theo thứ tự — để chọn câu mới và lùi về câu cũ ít dùng nhất. */
  used: string[];
  phase: "blocks" | "exit" | "stopped" | "done";
  exit: { id: string; cardId: string; ok: boolean | null }[];
  prevExit: string[];
  exitTries: number;
  exitPassed: boolean;
  exitPct: number | null;
  stoppedDay: string | null;
  itemsDone: number;
  firstTry: number;
  seed: number;
}

const reserved = (c: GrammarCourse) => new Set([...(c.sets?.hint ?? []), ...(c.sets?.hard ?? [])]);

/** Các câu dành cho bài hướng dẫn (không thuộc hai bộ luyện). */
export const lessonItems = (c: GrammarCourse) => {
  const r = reserved(c);
  return c.items.filter((i) => !r.has(i.id));
};

/**
 * Chuỗi soạn sẵn: Mở đầu → [Quy tắc → Làm mẫu → chọn → điền → viết] × n → Tổng kết.
 * Mỗi quy tắc lấy câu ĐẦU TIÊN của từng dạng; phần còn lại để chữa và kiểm tra.
 */
export function guidedSequence(c: GrammarCourse): Step[] {
  const pool = lessonItems(c);
  const seq: Step[] = [];
  for (const card of c.cards) {
    if (card.kind === "recap") continue;
    seq.push({ t: "card", id: card.id });
    if (!isRuleCard(card)) continue;
    const w = c.worked.find((x) => x.cardId === card.id);
    if (w) seq.push({ t: "worked", id: w.id });
    const mine = pool.filter((i) => i.cardId === card.id);
    const choice = mine.find((i) => i.kind === "choice");
    const gap = mine.find((i) => i.kind === "gap");
    const prod = mine.find((i) => isProduction(i.kind));
    for (const it of [choice, gap, prod]) if (it) seq.push({ t: "item", id: it.id, role: "lesson" });
  }
  const recap = c.cards.find((x) => x.kind === "recap");
  if (recap) seq.push({ t: "card", id: recap.id });
  return seq;
}

export function startGuided(c: GrammarCourse, seed = Date.now()): GuidedState {
  return {
    rev: courseRev(c),
    pos: 0,
    queue: [],
    passed: [],
    weak: [],
    rounds: {},
    used: [],
    phase: "blocks",
    exit: [],
    prevExit: [],
    exitTries: 0,
    exitPassed: false,
    exitPct: null,
    stoppedDay: null,
    itemsDone: 0,
    firstTry: 0,
    seed,
  };
}

export function currentStep(s: GuidedState, seq: Step[]): Step | null {
  if (s.phase === "done" || s.phase === "stopped") return null;
  return s.queue[0] ?? seq[s.pos] ?? null;
}

const lessonIdsIn = (seq: Step[]) => new Set(seq.flatMap((x) => (x.t === "item" ? [x.id] : [])));

/** Chọn một câu "mới" cho quy tắc: chưa dùng, không thuộc bộ luyện, không nằm sẵn trong chuỗi. */
function pickFresh(
  c: GrammarCourse,
  s: GuidedState,
  cardId: string | null,
  kinds: ItemKind[],
  avoid: Set<string>,
  allowSeen: boolean
): CourseItem | null {
  const seq = guidedSequence(c);
  const inSeq = lessonIdsIn(seq);
  const used = new Set(s.used);
  const pool = lessonItems(c).filter(
    (i) => (cardId === null || i.cardId === cardId) && kinds.includes(i.kind) && !avoid.has(i.id)
  );
  const rand = rng(s.seed + s.used.length * 7919 + avoid.size * 31);
  const fresh = shuffle(
    pool.filter((i) => !used.has(i.id) && !inSeq.has(i.id)),
    rand
  );
  if (fresh.length) return fresh[0];
  if (!allowSeen) return null;
  // Lùi về câu đã gặp lâu nhất.
  const seen = pool.filter((i) => used.has(i.id) || inSeq.has(i.id));
  seen.sort((a, b) => s.used.indexOf(a.id) - s.used.indexOf(b.id));
  return seen[0] ?? null;
}

/** Khối chữa cho một quy tắc: chọn → điền → viết (ưu tiên cùng dạng câu vừa sai). */
function remediation(c: GrammarCourse, s: GuidedState, cardId: string, preferKind: ItemKind): Step[] | null {
  const avoid = new Set<string>();
  const out: Step[] = [];
  const choice = pickFresh(c, s, cardId, ["choice"], avoid, true);
  if (choice) {
    avoid.add(choice.id);
    out.push({ t: "item", id: choice.id, role: "remedial" });
  }
  const gap = pickFresh(c, s, cardId, ["gap"], avoid, true);
  if (gap) {
    avoid.add(gap.id);
    out.push({ t: "item", id: gap.id, role: "remedial" });
  }
  const other: ItemKind = preferKind === "fix" ? "transform" : "fix";
  const prod =
    pickFresh(c, s, cardId, [preferKind], avoid, false) ?? pickFresh(c, s, cardId, [other], avoid, false);
  if (!prod) return null;
  out.push({ t: "item", id: prod.id, role: "remedial" });
  return out;
}

/** Năm câu kiểm tra cuối: quy tắc yếu trước, mỗi quy tắc một câu, ưu tiên câu viết. */
function buildExit(c: GrammarCourse, s: GuidedState): GuidedState["exit"] {
  const rules = c.cards.filter(isRuleCard).map((x) => x.id);
  const order = [...s.weak.filter((id) => rules.includes(id)), ...rules.filter((id) => !s.weak.includes(id))];
  const avoid = new Set<string>(s.prevExit);
  const out: GuidedState["exit"] = [];
  const take = (it: CourseItem | null) => {
    if (!it || out.length >= EXIT_SIZE) return;
    avoid.add(it.id);
    out.push({ id: it.id, cardId: it.cardId, ok: null });
  };
  for (const id of order) take(pickFresh(c, s, id, ["transform", "fix"], avoid, false) ?? pickFresh(c, s, id, ["gap", "choice"], avoid, false));
  while (out.length < EXIT_SIZE) {
    const it = pickFresh(c, s, null, ["transform", "fix", "gap", "choice"], avoid, false);
    if (!it) break;
    take(it);
  }
  // Hết câu mới: dùng lại câu đã gặp (trừ đề lần trước), mỗi quy tắc một câu rồi tới bất kỳ.
  for (const id of order) if (out.length < EXIT_SIZE) take(pickFresh(c, s, id, ["transform", "fix", "gap", "choice"], avoid, true));
  while (out.length < EXIT_SIZE) {
    const it = pickFresh(c, s, null, ["transform", "fix", "gap", "choice"], avoid, true);
    if (!it) break;
    take(it);
  }
  return out;
}

const recapIndex = (c: GrammarCourse, seq: Step[]) => {
  const recap = c.cards.find((x) => x.kind === "recap");
  const i = recap ? seq.findIndex((x) => x.t === "card" && x.id === recap.id) : -1;
  return i >= 0 ? i : seq.length;
};

/** Sau khi đổi vị trí: tới thẻ Tổng kết mà chưa qua kiểm tra thì mở kiểm tra; hết chuỗi thì xong. */
function settle(c: GrammarCourse, s: GuidedState, seq: Step[]): GuidedState {
  if (s.queue.length || s.phase !== "blocks") return s;
  if (!s.exitPassed && s.pos >= recapIndex(c, seq)) {
    const exit = buildExit(c, s);
    if (!exit.length) return { ...s, exitPassed: true, exitPct: null, phase: s.pos >= seq.length ? "done" : "blocks" };
    return { ...s, phase: "exit", exit, queue: exit.map((e) => ({ t: "item", id: e.id, role: "exit" as const })) };
  }
  if (s.pos >= seq.length) return { ...s, phase: "done" };
  return s;
}

function advance(c: GrammarCourse, s: GuidedState, seq: Step[]): GuidedState {
  const next = s.queue.length ? { ...s, queue: s.queue.slice(1) } : { ...s, pos: s.pos + 1 };
  return settle(c, next, seq);
}

/** Bấm "Tiếp tục" ở thẻ hoặc ví dụ làm mẫu. */
export function afterRead(c: GrammarCourse, s: GuidedState): GuidedState {
  return advance(c, s, guidedSequence(c));
}

export interface ItemResult {
  /** Đúng ngay lần đầu, không xem đáp án. */
  correct: boolean;
  /** Cuối cùng có làm đúng (kể cả sau gợi ý). */
  solved: boolean;
  revealed: boolean;
  hintUsed: boolean;
}

/** Ghi kết quả một câu và quyết định bước kế. */
export function afterItem(c: GrammarCourse, s0: GuidedState, step: Extract<Step, { t: "item" }>, r: ItemResult, today: string): GuidedState {
  const seq = guidedSequence(c);
  const item = c.items.find((i) => i.id === step.id);
  let s: GuidedState = {
    ...s0,
    used: [...s0.used.filter((x) => x !== step.id), step.id],
    itemsDone: s0.itemsDone + 1,
    firstTry: s0.firstTry + (step.role !== "exit" && r.correct && !r.revealed && !r.hintUsed ? 1 : 0),
  };
  if (!item) return advance(c, s, seq);

  if (step.role === "exit") {
    const exit = s.exit.map((e) => (e.id === step.id && e.ok === null ? { ...e, ok: r.correct && !r.revealed } : e));
    s = { ...s, exit, queue: s.queue.slice(1) };
    if (exit.some((e) => e.ok === null)) return s;
    const ok = exit.filter((e) => e.ok).length;
    const n = exit.length;
    if (ok * 5 >= n * 4) {
      return settle(c, { ...s, phase: "blocks", exitPassed: true, exitPct: Math.round((ok / n) * 100), prevExit: exit.map((e) => e.id), exit: [] }, seq);
    }
    const tries = s.exitTries + 1;
    const failed = [...new Set(exit.filter((e) => !e.ok).map((e) => e.cardId))];
    const weak = [...new Set([...s.weak, ...failed])];
    if (tries >= EXIT_TRIES_PER_DAY) {
      return { ...s, phase: "stopped", exitTries: tries, stoppedDay: today, weak, prevExit: exit.map((e) => e.id), exit: [] };
    }
    let base: GuidedState = { ...s, phase: "blocks", exitTries: tries, weak, prevExit: exit.map((e) => e.id), exit: [] };
    const queue: Step[] = [];
    for (const cardId of failed) {
      const blk = remediation(c, base, cardId, "transform");
      if (blk) {
        queue.push(...blk);
        base = { ...base, used: [...base.used, ...blk.map((b) => b.id)] };
      }
    }
    // Chữa xong thì `settle` thấy đang đứng ở Tổng kết và mở đề mới.
    return settle(c, { ...base, used: s.used, queue }, seq);
  }

  if (isProduction(item.kind)) {
    const card = item.cardId;
    if (r.solved && !r.revealed) {
      return advance(c, { ...s, passed: [...new Set([...s.passed, card])], weak: s.weak.filter((w) => w !== card) }, seq);
    }
    const rounds = (s.rounds[card] ?? 0) + 1;
    s = { ...s, rounds: { ...s.rounds, [card]: rounds } };
    const blk = rounds <= MAX_REMEDIATION_ROUNDS ? remediation(c, s, card, item.kind) : null;
    if (!blk) return advance(c, { ...s, weak: [...new Set([...s.weak, card])] }, seq);
    // Chèn khối chữa ngay sau câu vừa làm.
    const rest = s.queue.length ? s.queue.slice(1) : [];
    const moved = s.queue.length ? s : { ...s, pos: s.pos + 1 };
    return { ...moved, queue: [...blk, ...rest] };
  }

  return advance(c, s, seq);
}

/** Mở lại một bài đã lưu: sai `rev` thì làm lại; đã dừng từ hôm trước thì cho kiểm tra lại. */
export function resumeGuided(c: GrammarCourse, saved: GuidedState | null, today: string): GuidedState | null {
  if (!saved || saved.rev !== courseRev(c)) return null;
  if (saved.phase === "stopped" && saved.stoppedDay !== today) {
    return settle(c, { ...saved, phase: "blocks", exitTries: 0, stoppedDay: null, queue: [] }, guidedSequence(c));
  }
  return saved;
}

/** Thanh tiến độ: mỗi quy tắc một phần + một phần cho kiểm tra cuối. */
export function guidedProgress(c: GrammarCourse, s: GuidedState): number {
  if (s.phase === "done") return 1;
  const seq = guidedSequence(c);
  const rules = c.cards.filter(isRuleCard).length;
  const units = rules + 1;
  if (s.phase === "exit") {
    const done = s.exit.filter((e) => e.ok !== null).length;
    return (rules + done / EXIT_SIZE) / units;
  }
  if (s.exitPassed) return (rules + 0.95) / units;
  let idx = -1;
  for (let i = 0; i <= Math.min(s.pos, seq.length - 1); i++) {
    const st = seq[i];
    if (st.t === "card" && c.cards.find((x) => x.id === st.id && isRuleCard(x))) idx++;
  }
  const cur = currentStep(s, seq);
  const frac = !cur ? 0 : cur.t === "card" ? 0.3 : cur.t === "worked" ? 0.6 : 0.8;
  return Math.max(0, Math.min(1, (Math.max(idx, 0) + (idx < 0 ? 0 : frac)) / units));
}

// ── Bộ luyện và ôn tập ──────────────────────────────────────────────────────

/** Hai bộ luyện cố định; thiếu thì lấy theo thứ tự: câu hay sai → chưa gặp → đã gặp. */
export function drillSet(c: GrammarCourse, kind: "hint" | "hard", seed: number): CourseItem[] {
  const ids = c.sets?.[kind] ?? [];
  const byId = new Map(c.items.map((i) => [i.id, i]));
  const items = ids.map((id) => byId.get(id)).filter((x): x is CourseItem => Boolean(x));
  return shuffle(items, rng(seed));
}

export function reviewSet(c: GrammarCourse, weak: string[], n: number, seed: number): CourseItem[] {
  const rand = rng(seed);
  const weakSet = new Set(weak);
  const all = c.items;
  const w = shuffle(all.filter((i) => weakSet.has(i.id)), rand);
  const prod = shuffle(all.filter((i) => !weakSet.has(i.id) && i.kind !== "choice"), rand);
  const rest = shuffle(all.filter((i) => !weakSet.has(i.id) && i.kind === "choice"), rand);
  return [...w, ...prod, ...rest].slice(0, n);
}

export const reviewVerdict = (pct: number) => (pct >= 80 ? "good" : pct >= 50 ? "weak" : "relearn");

// ── Danh sách: cần ôn, điểm kế tiếp ─────────────────────────────────────────

export interface HubProgress {
  rung: number;
  inProgress: boolean;
  lastReviewAt: string | null;
  needsRelearn: boolean;
  updatedAt: string | null;
}

const DAY = 86_400_000;

/**
 * Điểm "Cần ôn": phải học lại, hoặc nằm trong 3 điểm ôn lâu nhất (bậc ≥ 1) mà
 * lần ôn cuối đã ≥ 7 ngày (chưa ôn lần nào thì chỉ tính khi đã ở bậc ≥ 2).
 */
export function dueSet(progress: Record<string, HubProgress>, currentId: string | null, now = Date.now()): Set<string> {
  const due = new Set<string>();
  for (const [id, p] of Object.entries(progress)) {
    if (p.needsRelearn && !p.inProgress && id !== currentId) due.add(id);
  }
  const started = Object.entries(progress)
    .filter(([id, p]) => p.rung >= 1 && id !== currentId)
    .sort(([, a], [, b]) => (a.lastReviewAt ? Date.parse(a.lastReviewAt) : 0) - (b.lastReviewAt ? Date.parse(b.lastReviewAt) : 0))
    .slice(0, 3);
  for (const [id, p] of started) {
    const ok = p.lastReviewAt ? now - Date.parse(p.lastReviewAt) >= 7 * DAY : p.rung >= 2;
    if (ok) due.add(id);
  }
  return due;
}

/** Điểm kế tiếp theo thứ tự lộ trình: điểm sau đầu tiên chưa "nắm"; không có thì điểm liền sau. */
export function nextPoint(order: string[], current: string, rungOf: (id: string) => number): string | null {
  const i = order.indexOf(current);
  if (i < 0) return null;
  const later = order.slice(i + 1);
  return later.find((id) => rungOf(id) < 2) ?? later[0] ?? null;
}
