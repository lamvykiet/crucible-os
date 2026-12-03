import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { syllabusFor } from "@/lib/grammarSyllabus";
import { loadBookNotes, mergeBookNotes } from "@/lib/bookGrammar";
import { grammarNote } from "@/lib/grammar/notes";
import { parseCourse } from "@/lib/grammar/courseGen";
import { parseJson } from "@/lib/grammar/progressServer";

export const dynamic = "force-dynamic";

/**
 * Tài liệu của một chủ đề ngữ pháp (= một nhóm trong khung, vd "Quá khứ đơn").
 *
 * Mỗi điểm của nhóm là một mục, gồm những gì ĐÃ CÓ THẬT — không gọi AI ở đây:
 *   - ghi chú soạn tay trong code (quy tắc, bảng tra, lỗi hay mắc, mẹo IELTS)
 *   - các thẻ quy tắc của khoá bài theo bậc, nếu người học đã mở bài đó
 *   - bài kiểu cũ (tóm tắt, công thức, ví dụ), nếu có
 * Điểm chưa có gì thì mục đó chỉ có tên và nút "Bắt đầu học" — không bịa chữ.
 */
export async function GET(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const url = new URL(req.url);
    const langCode = url.searchParams.get("lang")?.trim() || "en";
    const topicId = url.searchParams.get("topic")?.trim() || "";
    const syllabus = syllabusFor(langCode);
    if (!syllabus) return NextResponse.json({ success: false, error: "Thứ tiếng này chưa có khung ngữ pháp" }, { status: 404 });

    const merged = mergeBookNotes(syllabus, await loadBookNotes(user.id, langCode));
    let topic: { id: string; title: string; familyTitle: string; points: { id: string; title: string; level: string }[] } | null = null;
    for (const f of merged.families) {
      for (const g of f.groups) if (g.id === topicId) topic = { id: g.id, title: g.title, familyTitle: f.title, points: g.points };
    }
    if (!topic) return NextResponse.json({ success: false, error: "Không tìm thấy chủ đề này" }, { status: 404 });

    const levels = syllabus.levels;
    const points = [...topic.points].sort((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level));
    const rows = await prisma.grammarLesson.findMany({
      where: { userId: user.id, langCode, pointId: { in: points.map((p) => p.id) } },
      select: { pointId: true, course: true, summary: true, useWhen: true, structures: true, examples: true },
    });
    const byId = new Map(rows.map((r) => [r.pointId, r]));

    let words = 0;
    const count = (s: string) => {
      words += s.split(/\s+/).filter(Boolean).length;
      return s;
    };

    const sections = points.map((p) => {
      const row = byId.get(p.id);
      const course = parseCourse(row?.course ?? null);
      const note = grammarNote(langCode, p.id);
      const cards = (course?.cards ?? [])
        .filter((c) => c.kind !== "recap")
        .map((c) => ({ kind: c.kind, title: count(c.title), body: count(c.body), formula: c.formula, examples: c.examples }));
      const lesson = row?.summary
        ? {
            summary: count(row.summary),
            structures: parseJson<{ pattern: string; note: string }[]>(row.structures, []),
            examples: parseJson<{ sentence: string; note: string }[]>(row.examples, []),
          }
        : null;
      if (note) {
        for (const r of note.rules ?? []) count(r);
        for (const m of note.mistakes ?? []) count(`${m.wrong} ${m.right} ${m.why}`);
      }
      return { id: p.id, title: p.title, level: p.level, note, cards: cards.length ? cards : null, lesson: cards.length ? null : lesson };
    });

    return NextResponse.json({
      success: true,
      topic: { id: topic.id, title: topic.title, familyTitle: topic.familyTitle },
      sections,
      // ~200 từ/phút cho tài liệu học (đọc chậm hơn đọc lướt).
      readMinutes: Math.max(1, Math.round(words / 200)),
    });
  } catch (error) {
    console.error("Grammar topic error:", error);
    return NextResponse.json({ success: false, error: "Không tải được tài liệu" }, { status: 500 });
  }
}
