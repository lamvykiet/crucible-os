import { prisma } from "@/lib/prisma";
import { isMastered } from "@/lib/grammarMastery";
import { computeRung, type GuidedState } from "./course";

/**
 * Tiến độ một điểm ngữ pháp, dạng giao diện đọc — dùng chung cho trang chính,
 * trang một điểm và màn học.
 *
 * Bậc luôn tính lại từ các cột gốc (guidedDone, hintBest, hardBest, knownAt,
 * needsRelearn) chứ không tin cột `rung` — cột đó chỉ để truy vấn nhanh.
 */
export interface PointProgress {
  rung: number;
  known: boolean;
  guidedDone: boolean;
  guidedPct: number | null;
  /** Đang dở bài hướng dẫn. */
  inProgress: boolean;
  /** Bài dở đang ở kiểm tra cuối ("Còn kiểm tra cuối bài"). */
  inExit: boolean;
  hintBest: number | null;
  hardBest: number | null;
  weakCount: number;
  lastReviewAt: string | null;
  lastReviewPct: number | null;
  needsRelearn: boolean;
  updatedAt: string | null;
}

export const PROGRESS_SELECT = {
  pointId: true,
  guidedDone: true,
  guidedPct: true,
  guidedState: true,
  hintBest: true,
  hardBest: true,
  weakItems: true,
  lastReviewAt: true,
  lastReviewPct: true,
  needsRelearn: true,
  knownAt: true,
  practiceCount: true,
  correctCount: true,
  updatedAt: true,
  viewedAt: true,
} as const;

export interface ProgressRow {
  guidedDone: boolean;
  guidedPct: number | null;
  guidedState: string | null;
  hintBest: number | null;
  hardBest: number | null;
  weakItems: string | null;
  lastReviewAt: Date | null;
  lastReviewPct: number | null;
  needsRelearn: boolean;
  knownAt: Date | null;
  practiceCount: number;
  correctCount: number;
  updatedAt: Date;
  viewedAt?: Date | null;
}

export const parseJson = <T,>(raw: string | null | undefined, fallback: T): T => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

/**
 * "Đã nắm" theo cách cũ (6 câu trắc nghiệm, ≥ 80%) chỉ tính khi chưa có tiến độ
 * kiểu mới — để người đã luyện trước khi đổi không bị tụt về "Chưa học".
 */
const legacy = (r: ProgressRow) =>
  !r.guidedDone && r.hintBest === null && r.hardBest === null && isMastered(r.practiceCount, r.correctCount);

export function rungOf(r: ProgressRow) {
  return computeRung({
    guidedDone: r.guidedDone,
    hintBest: r.hintBest,
    hardBest: r.hardBest,
    known: Boolean(r.knownAt),
    needsRelearn: r.needsRelearn,
    legacyMastered: legacy(r),
  });
}

export function shapeProgress(r: ProgressRow | null): PointProgress {
  if (!r) {
    return {
      rung: 0, known: false, guidedDone: false, guidedPct: null, inProgress: false, inExit: false,
      hintBest: null, hardBest: null, weakCount: 0, lastReviewAt: null, lastReviewPct: null,
      needsRelearn: false, updatedAt: null,
    };
  }
  const state = parseJson<GuidedState | null>(r.guidedState, null);
  return {
    rung: rungOf(r),
    known: Boolean(r.knownAt) && !r.needsRelearn,
    guidedDone: r.guidedDone,
    guidedPct: r.guidedPct,
    // Có chỗ dở là đang học — kể cả đang HỌC LẠI một bài đã xong (guidedDone vẫn true).
    inProgress: Boolean(state),
    inExit: Boolean(state) && state?.phase === "exit",
    hintBest: r.hintBest,
    hardBest: r.hardBest,
    weakCount: parseJson<string[]>(r.weakItems, []).length,
    lastReviewAt: r.lastReviewAt?.toISOString() ?? null,
    lastReviewPct: r.lastReviewPct,
    needsRelearn: r.needsRelearn,
    updatedAt: r.updatedAt.toISOString(),
  };
}

/**
 * Câu ví dụ cho từng điểm (hiện cạnh tên điểm ở danh sách), đọc thẳng trường
 * `sample` trong JSON của khoá bài — tránh kéo cả khoá bài (~30 KB/điểm) về chỉ
 * để lấy một câu. Chưa có khoá bài thì lấy câu ví dụ đầu của bài kiểu cũ.
 */
export async function loadSamples(userId: string, langCode: string): Promise<Record<string, string>> {
  try {
    const rows = await prisma.$queryRaw<{ pointId: string; sample: string | null }[]>`
      SELECT "pointId",
             COALESCE(
               CASE WHEN "course" LIKE '{%' THEN ("course"::json ->> 'sample') END,
               CASE WHEN "examples" LIKE '[%' THEN ("examples"::json -> 0 ->> 'sentence') END
             ) AS sample
      FROM "GrammarLesson"
      WHERE "userId" = ${userId} AND "langCode" = ${langCode}`;
    return Object.fromEntries(rows.filter((r) => r.sample).map((r) => [r.pointId, r.sample as string]));
  } catch (error) {
    console.error("Grammar samples error:", error);
    return {};
  }
}

/** Giá trị mặc định cho các cột bắt buộc của bài kiểu cũ khi tạo dòng chỉ để ghi tiến độ. */
export const EMPTY_LESSON = { summary: "", useWhen: "", structures: "[]", examples: "[]" };
