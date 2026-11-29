import { prisma } from "./prisma";
import { roundBand } from "./ieltsFormat";

/**
 * Band IELTS ƯỚC LƯỢNG cho bốn kỹ năng, tính từ bài người học đã làm trong app.
 * Không phải điểm thi — giao diện phải ghi "ước lượng", và kỹ năng chưa có bài
 * nào thì trả `null` (không bịa số: luật "không dữ liệu giả").
 *
 * - Viết, Nói: trung bình band của 3 lần gần nhất đã được chấm (bảng
 *   WritingSubmission / SpeakingAttempt — AI chấm theo bốn tiêu chí).
 * - Đọc, Nghe: mỗi bài lấy band ứng với cấp CEFR của bài (cùng thang với Lộ
 *   trình), rồi trừ theo tỉ lệ sai: đúng ≥ 80% giữ nguyên, 60–79% trừ 0,5, dưới
 *   60% trừ 1. Trung bình 5 bài gần nhất, làm tròn 0,5.
 */

const LEVEL_TO_BAND: Record<string, number> = { A1: 2.5, A2: 3.5, B1: 5.0, B2: 6.5, C1: 7.5, C2: 8.5 };
const RECENT_GRADED = 3;
const RECENT_PRACTICE = 5;

export interface SkillBand {
  band: number | null;
  /** Số bài đã dùng để tính — giao diện ghi "từ N bài". */
  basis: number;
}

export interface IeltsBands {
  listening: SkillBand;
  reading: SkillBand;
  writing: SkillBand;
  speaking: SkillBand;
}

const avg = (xs: number[]) => (xs.length ? roundBand(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

async function practiceBand(userId: string, languageId: string, skill: "reading" | "listening"): Promise<SkillBand> {
  const rows = await prisma.practiceItem.findMany({
    where: { userId, languageId, skill, attempts: { gt: 0 } },
    orderBy: { lastDoneAt: "desc" },
    take: RECENT_PRACTICE,
    select: { level: true, attempts: true, correctCount: true, content: true },
  });
  const bands: number[] = [];
  for (const r of rows) {
    const base = LEVEL_TO_BAND[r.level];
    if (base === undefined) continue;
    let questions = 0;
    try {
      questions = (JSON.parse(r.content) as { questions?: unknown[] }).questions?.length ?? 0;
    } catch {}
    if (!questions) continue;
    const accuracy = r.correctCount / (r.attempts * questions);
    bands.push(base - (accuracy >= 0.8 ? 0 : accuracy >= 0.6 ? 0.5 : 1));
  }
  return { band: avg(bands), basis: bands.length };
}

export async function estimateBands(userId: string, languageId: string): Promise<IeltsBands> {
  const [listening, reading, writingRows, speakingRows] = await Promise.all([
    practiceBand(userId, languageId, "listening"),
    practiceBand(userId, languageId, "reading"),
    prisma.writingSubmission.findMany({
      where: { userId, languageId, band: { not: null } },
      orderBy: { createdAt: "desc" },
      take: RECENT_GRADED,
      select: { band: true },
    }),
    prisma.speakingAttempt.findMany({
      where: { userId, languageId, band: { not: null } },
      orderBy: { createdAt: "desc" },
      take: RECENT_GRADED,
      select: { band: true },
    }),
  ]);
  const w = writingRows.map((r) => r.band!);
  const s = speakingRows.map((r) => r.band!);
  return {
    listening,
    reading,
    writing: { band: avg(w), basis: w.length },
    speaking: { band: avg(s), basis: s.length },
  };
}
