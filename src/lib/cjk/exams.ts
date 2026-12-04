/**
 * Luyện đề HSK / TOCFL / JLPT / TOPIK — cấu trúc đề RÚT GỌN theo đề thật.
 *
 * Không có ngân hàng đề mở nào dùng được, và đề của VocaPy là sản phẩm của họ (lại tải qua
 * API), nên mỗi đề do AI soạn mới theo khung dưới đây rồi lưu lại để làm lại / xem lại.
 * Số câu mỗi phần rút còn ~10 cho vừa một lần gọi AI và một buổi ngồi 20–40 phút; điểm quy
 * theo tỉ lệ về thang thật (vd 200 hay 180) và ngưỡng đạt quy theo cùng tỉ lệ. Giao diện
 * phải nói rõ đây là đề rút gọn do AI soạn — không giả làm đề thi thật.
 *
 * Dùng được cả máy chủ lẫn trình duyệt (không import gì nặng).
 */
import type { CjkCode } from "./codes";

export type SectionId = "listening" | "reading" | "writing" | "vocab" | "grammar";
export type ItemKind = "choice" | "order" | "fill";

export interface ExamSection {
  id: SectionId;
  title: string;
  count: number;
  minutes: number;
  /** Mô tả dạng câu đưa cho AI và hiện ở bảng cấu trúc đề. */
  kinds: string;
}

export interface ExamDef {
  id: string;
  code: CjkCode;
  title: string;
  level: string;
  /** Mô tả cấp cho AI: vốn từ, độ dài câu… */
  brief: string;
  maxScore: number;
  passScore: number;
  /** Mỗi phần phải đạt tỉ lệ tối thiểu này (điểm sàn kiểu JLPT); 0 = không có sàn. */
  sectionFloor: number;
  sections: ExamSection[];
}

const L = (count: number, minutes: number, kinds: string): ExamSection => ({ id: "listening", title: "Nghe", count, minutes, kinds });
const R = (count: number, minutes: number, kinds: string): ExamSection => ({ id: "reading", title: "Đọc", count, minutes, kinds });
const W = (count: number, minutes: number, kinds: string): ExamSection => ({ id: "writing", title: "Viết", count, minutes, kinds });

function hsk(level: number, code: "cmn" | "cmn-TW"): ExamDef {
  const words = [0, 150, 300, 600, 1200, 2500, 5000][level];
  const tw = code === "cmn-TW";
  const sections: ExamSection[] = [
    L(10, 10, level <= 2 ? "nghe câu ngắn rồi chọn đáp án đúng; nghe hội thoại hai câu rồi trả lời" : "nghe hội thoại ngắn/dài rồi trả lời câu hỏi"),
    R(10, 12, level <= 2 ? "chọn từ điền vào câu; chọn câu đáp phù hợp" : "chọn từ điền chỗ trống; đọc đoạn ngắn trả lời câu hỏi"),
  ];
  if (level >= 3) sections.push(W(5, 10, "sắp xếp từ cho sẵn thành câu đúng (dạng order); điền chữ Hán còn thiếu (dạng fill)"));
  return {
    id: `${tw ? "tocfl" : "hsk"}-${level}`,
    code,
    title: tw ? `TOCFL cấp ${level} (mô phỏng)` : `HSK ${level}`,
    level: String(level),
    brief: `${tw ? "Tiếng Hoa Đài Loan, CHỮ PHỒN THỂ, cách dùng từ của Đài Loan" : "Tiếng Trung phổ thông, CHỮ GIẢN THỂ"}; trình độ tương đương HSK ${level} (vốn khoảng ${words} từ). Câu ngắn gọn đúng cấp, không dùng từ vượt cấp.`,
    maxScore: level <= 2 ? 200 : 300,
    passScore: level <= 2 ? 120 : 180,
    sectionFloor: 0,
    sections,
  };
}

function jlpt(n: number): ExamDef {
  const pass = { 5: 80, 4: 90, 3: 95, 2: 90, 1: 100 }[n as 1 | 2 | 3 | 4 | 5];
  return {
    id: `jlpt-n${n}`,
    code: "ja",
    title: `JLPT N${n}`,
    level: `N${n}`,
    brief: `Tiếng Nhật trình độ JLPT N${n}. Dùng kanji và từ vựng đúng cấp N${n}; với N5/N4 viết kèm kana cho chữ khó trong đề.`,
    maxScore: 180,
    passScore: pass,
    sectionFloor: 19 / 60,
    sections: [
      { id: "vocab", title: "Chữ & từ vựng", count: 10, minutes: 8, kinds: "cách đọc kanji; chọn kanji đúng; chọn từ điền vào câu; từ đồng nghĩa" },
      { id: "grammar", title: "Ngữ pháp & đọc hiểu", count: 10, minutes: 14, kinds: "chọn mẫu ngữ pháp điền chỗ trống; sắp xếp thành phần câu (dạng order); đọc đoạn ngắn trả lời" },
      L(10, 10, "nghe hội thoại rồi chọn đáp án; nghe một câu rồi chọn câu đáp phù hợp"),
    ],
  };
}

function topik(level: 1 | 2): ExamDef {
  return level === 1
    ? {
        id: "topik-1",
        code: "ko",
        title: "TOPIK I",
        level: "1–2",
        brief: "Tiếng Hàn trình độ TOPIK I (cấp 1–2): đời sống hằng ngày, câu ngắn, đuôi câu 아요/어요, 습니다.",
        maxScore: 200,
        passScore: 80,
        sectionFloor: 0,
        sections: [
          L(10, 10, "nghe câu hỏi chọn câu trả lời; nghe hội thoại ngắn chọn nơi chốn/chủ đề/nội dung đúng"),
          R(10, 14, "chọn chủ đề của câu; chọn từ điền chỗ trống; đọc đoạn ngắn chọn nội dung đúng"),
        ],
      }
    : {
        id: "topik-2",
        code: "ko",
        title: "TOPIK II",
        level: "3–6",
        brief: "Tiếng Hàn trình độ TOPIK II (cấp 3–6): tin tức, xã hội, văn viết, ngữ pháp trung–cao cấp.",
        maxScore: 300,
        passScore: 120,
        sectionFloor: 0,
        sections: [
          L(10, 12, "nghe hội thoại/bài nói chọn ý chính, thái độ người nói, nội dung đúng"),
          W(4, 10, "điền cụm từ còn thiếu vào câu/đoạn (dạng fill, đáp án ngắn)"),
          R(10, 18, "chọn ngữ pháp điền chỗ trống; chọn câu tóm tắt ý chính; đọc đoạn văn trả lời"),
        ],
      };
}

export const EXAMS: ExamDef[] = [
  ...[1, 2, 3, 4, 5, 6].map((l) => hsk(l, "cmn")),
  ...[1, 2, 3, 4, 5, 6].map((l) => hsk(l, "cmn-TW")),
  ...[5, 4, 3, 2, 1].map(jlpt),
  topik(1),
  topik(2),
];

export const examsFor = (code: string) => EXAMS.filter((e) => e.code === code);
export const examById = (id: string) => EXAMS.find((e) => e.id === id) ?? null;
export const examMinutes = (e: ExamDef) => e.sections.reduce((n, s) => n + s.minutes, 0);
export const examCount = (e: ExamDef) => e.sections.reduce((n, s) => n + s.count, 0);

/** Một câu trong đề đã soạn. */
export interface ExamItem {
  kind: ItemKind;
  /** Lời băng nghe (đọc bằng giọng máy). Chỉ phần Nghe. */
  script?: string;
  /** Đoạn đọc chung. */
  passage?: string;
  prompt: string;
  /** choice: phương án; order: các mảnh để xếp. */
  options: string[];
  /** choice: nội dung phương án đúng; order/fill: câu/cụm đúng. */
  answer: string;
  explanation: string;
}

export interface ExamPaper {
  sections: { id: SectionId; title: string; minutes: number; items: ExamItem[] }[];
}

const norm = (s: string) => s.replace(/[\s.,!?;:。、，！？「」'"“”‘’()（）·…\-]/g, "").toLowerCase();

export const itemCorrect = (it: ExamItem, ans: string | null | undefined) =>
  !!ans && (it.kind === "choice" ? ans === it.answer : norm(ans) === norm(it.answer));

/** Chấm cả đề: điểm từng phần quy về thang thật, đạt/chưa đạt, lý do. */
export function gradeExam(def: ExamDef, paper: ExamPaper, answers: Record<string, (string | null)[]>) {
  const perSection = def.maxScore / paper.sections.length;
  const sections = paper.sections.map((s) => {
    const a = answers[s.id] ?? [];
    const correct = s.items.filter((it, i) => itemCorrect(it, a[i])).length;
    const ratio = s.items.length ? correct / s.items.length : 0;
    return { id: s.id, title: s.title, correct, total: s.items.length, score: Math.round(ratio * perSection), max: Math.round(perSection), ratio };
  });
  const score = sections.reduce((n, s) => n + s.score, 0);
  const pass = def.passScore;
  const belowFloor = def.sectionFloor ? sections.filter((s) => s.ratio < def.sectionFloor).map((s) => s.title) : [];
  return { score, max: def.maxScore, pass, passed: score >= pass && belowFloor.length === 0, belowFloor, sections };
}
