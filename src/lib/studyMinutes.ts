import { prisma } from "./prisma";

/**
 * Phút học ƯỚC LƯỢNG — theo ngày và theo kỹ năng — cho giao diện Học tập.
 *
 * App không có đồng hồ bấm cho từng màn, nên phút được quy từ việc đã làm, mỗi
 * loại một định mức (cùng tinh thần định mức phút của Kế hoạch hôm nay):
 *   ôn 1 thẻ 20 giây · gõ/dịch 1 câu 1 phút · 1 bài ngữ pháp 6 phút
 *   1 bài nghe/đọc 10 phút · 1 bài phát âm 8 phút
 *   viết: số phút người học ghi (thiếu thì 20) · nói: số giây thu âm + 2 phút chuẩn bị
 *
 * GIỚI HẠN phải nói rõ trên giao diện: ReviewLog, bài viết, bài nói có một dòng
 * cho MỖI lần làm nên ngày cũ đúng; còn SentenceLog / GrammarLesson / PracticeItem
 * chỉ giữ LẦN LÀM GẦN NHẤT, nên phần gõ câu, ngữ pháp, nghe/đọc của ngày cũ có
 * thể thiếu. Phiên tập trung (Pomodoro) là thời gian THẬT — trả riêng
 * `focusMinutes`, không cộng vào `minutes` để khỏi đếm hai lần.
 */

export type StudySkill = "vocabulary" | "typing" | "grammar" | "listening" | "reading" | "speaking" | "writing" | "pronunciation";

const PER = { review: 1 / 3, sentence: 1, grammar: 6, practice: 10, pronunciation: 8, writingDefault: 20, speakingPrep: 2 };
const TZ_OFFSET_MS = 7 * 3600 * 1000;

/** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD. */
const vnDay = (d: Date) => new Date(d.getTime() + TZ_OFFSET_MS).toISOString().slice(0, 10);

export interface DayMinutes {
  date: string;
  minutes: number;
  focusMinutes: number;
  bySkill: Partial<Record<StudySkill, number>>;
}

export async function studyMinutes(userId: string, languageId: string | null, days: number) {
  const now = new Date();
  const todayVN = vnDay(now);
  const start = new Date(Date.parse(`${todayVN}T00:00:00.000Z`) - TZ_OFFSET_MS - (days - 1) * 86_400_000);
  const lang = languageId ? { languageId } : {};

  const [reviews, sentences, grammar, practice, writing, speaking, focus] = await Promise.all([
    prisma.reviewLog.findMany({ where: { userId, ...lang, reviewedAt: { gte: start } }, select: { reviewedAt: true } }),
    prisma.sentenceLog.findMany({ where: { userId, ...lang, lastDoneAt: { gte: start } }, select: { lastDoneAt: true } }),
    prisma.grammarLesson.findMany({ where: { userId, updatedAt: { gte: start } }, select: { updatedAt: true } }),
    prisma.practiceItem.findMany({
      where: { userId, ...lang, lastDoneAt: { gte: start } },
      select: { lastDoneAt: true, skill: true },
    }),
    prisma.writingSubmission.findMany({ where: { userId, ...lang, createdAt: { gte: start } }, select: { createdAt: true, minutesSpent: true } }),
    prisma.speakingAttempt.findMany({ where: { userId, ...lang, createdAt: { gte: start } }, select: { createdAt: true, seconds: true } }),
    prisma.focusSession.findMany({ where: { userId, startedAt: { gte: start } }, select: { startedAt: true, seconds: true } }),
  ]);

  const map = new Map<string, DayMinutes>();
  for (let i = 0; i < days; i++) {
    // `start` là đúng nửa đêm giờ Việt Nam của ngày đầu, nên cộng nguyên ngày.
    const date = vnDay(new Date(start.getTime() + i * 86_400_000));
    map.set(date, { date, minutes: 0, focusMinutes: 0, bySkill: {} });
  }
  const add = (at: Date | null, skill: StudySkill, min: number) => {
    if (!at) return;
    const day = map.get(vnDay(at));
    if (!day) return;
    day.bySkill[skill] = (day.bySkill[skill] ?? 0) + min;
    day.minutes += min;
  };

  for (const r of reviews) add(r.reviewedAt, "vocabulary", PER.review);
  for (const s of sentences) add(s.lastDoneAt, "typing", PER.sentence);
  for (const g of grammar) add(g.updatedAt, "grammar", PER.grammar);
  for (const p of practice) {
    if (p.skill === "reading" || p.skill === "listening") add(p.lastDoneAt, p.skill, PER.practice);
    else if (p.skill === "pronunciation") add(p.lastDoneAt, "pronunciation", PER.pronunciation);
  }
  for (const w of writing) add(w.createdAt, "writing", w.minutesSpent ?? PER.writingDefault);
  for (const s of speaking) add(s.createdAt, "speaking", s.seconds / 60 + PER.speakingPrep);
  for (const f of focus) {
    const day = map.get(vnDay(f.startedAt));
    if (day) day.focusMinutes += f.seconds / 60;
  }

  const out = [...map.values()].map((d) => ({
    date: d.date,
    minutes: Math.round(d.minutes),
    focusMinutes: Math.round(d.focusMinutes),
    bySkill: Object.fromEntries(Object.entries(d.bySkill).map(([k, v]) => [k, Math.round(v)])),
  }));

  // Tuần này: thứ Hai → hôm nay (giờ Việt Nam).
  const todayIdx = (new Date(`${todayVN}T00:00:00Z`).getUTCDay() + 6) % 7;
  const week = out.slice(-1 - todayIdx);
  const weekBySkill: Partial<Record<StudySkill, number>> = {};
  for (const d of week) for (const [k, v] of Object.entries(d.bySkill)) weekBySkill[k as StudySkill] = (weekBySkill[k as StudySkill] ?? 0) + v;

  return {
    days: out,
    week: {
      from: week[0]?.date ?? todayVN,
      minutes: week.reduce((n, d) => n + d.minutes, 0),
      focusMinutes: week.reduce((n, d) => n + d.focusMinutes, 0),
      bySkill: weekBySkill,
    },
  };
}
