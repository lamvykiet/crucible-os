import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { syllabusFor, countByLevel, countPoints } from "@/lib/grammarSyllabus";
import { loadBookNotes, mergeBookNotes } from "@/lib/bookGrammar";
import { PROGRESS_SELECT, shapeProgress, loadSamples, type PointProgress } from "@/lib/grammar/progressServer";
import { getPathPref } from "@/lib/pathServer";

export const dynamic = "force-dynamic";

/**
 * Khung chương trình ngữ pháp, kèm tiến độ của người dùng.
 *
 * Khung nằm trong code chứ không trong cơ sở dữ liệu: thứ tự học và cấp độ của
 * từng điểm cần ổn định, và nếu để trong bảng thì mỗi lần muốn sửa một dòng
 * phải viết migration. Bảng chỉ giữ thứ thuộc về người dùng — đã xem bài nào,
 * luyện đúng bao nhiêu câu.
 *
 * Ngoại lệ là ngữ pháp rút từ SÁCH người dùng học: sách thì không biết trước,
 * nên phần đó nằm ở bảng `BookGrammarNote` và được trộn vào khung ngay tại đây.
 * Trộn ở một chỗ duy nhất, nên khung trong code và khung trên màn hình không thể
 * lệch nhau.
 */
export async function GET(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const url = new URL(req.url);
    const langCode = url.searchParams.get("lang")?.trim() || "en";
    const languageId = url.searchParams.get("languageId")?.trim() || "";

    // Ngữ pháp là của từng thứ tiếng. Thứ tiếng chưa có khung riêng thì nói
    // thẳng là chưa có, đừng trả khung tiếng Anh ra cho người đang học tiếng Hàn.
    const syllabus = syllabusFor(langCode);
    const notes = await loadBookNotes(user.id, langCode);

    if (!syllabus) {
      return NextResponse.json({
        success: true,
        families: [],
        scale: null,
        levels: [],
        references: [],
        total: 0,
        byLevel: {},
        viewedCount: 0,
        progress: {},
        supplements: {},
        bookFamilyIds: [],
      });
    }

    const merged = mergeBookNotes(syllabus, notes);

    const [lessons, samples, pathPref] = await Promise.all([
      prisma.grammarLesson.findMany({ where: { userId: user.id, langCode }, select: PROGRESS_SELECT }),
      loadSamples(user.id, langCode),
      languageId ? getPathPref(user.id, languageId).catch(() => null) : Promise.resolve(null),
    ]);

    // Tiến độ theo bậc (0–3). Giữ thêm viewed/practiceCount/correctCount/mastered
    // cho chỗ nào còn đọc kiểu cũ.
    const progress: Record<string, PointProgress & { viewed: boolean; practiceCount: number; correctCount: number; mastered: boolean }> =
      Object.fromEntries(
        lessons.map((l) => {
          const p = shapeProgress(l);
          return [
            l.pointId,
            { ...p, viewed: l.viewedAt != null, practiceCount: l.practiceCount, correctCount: l.correctCount, mastered: p.rung >= 2 },
          ];
        })
      );

    // Thứ tự lộ trình: theo cấp, trong mỗi cấp theo thứ tự họ → nhóm của khung.
    // "Học tiếp" và "điểm kế tiếp" đi theo thứ tự này.
    const order: string[] = [];
    for (const lv of syllabus.levels) {
      for (const family of merged.families) {
        for (const g of family.groups) for (const p of g.points) if (p.level === lv) order.push(p.id);
      }
    }
    for (const family of merged.families) {
      for (const g of family.groups) for (const p of g.points) if (!order.includes(p.id)) order.push(p.id);
    }

    // "Đã nắm" (bậc ≥ 2) theo cấp — chỉ tính điểm của khung trong code, như byLevel.
    const masteredByLevel: Record<string, number> = Object.fromEntries(syllabus.levels.map((lv) => [lv, 0]));
    for (const family of syllabus.families) {
      for (const g of family.groups) {
        for (const p of g.points) {
          if ((progress[p.id]?.rung ?? 0) >= 2) masteredByLevel[p.level] = (masteredByLevel[p.level] ?? 0) + 1;
        }
      }
    }

    return NextResponse.json({
      success: true,
      families: merged.families,
      scale: syllabus.scale,
      levels: syllabus.levels,
      references: syllabus.references,
      total: countPoints(merged.families),
      // Đếm theo cấp chỉ tính khung trong code: chip lọc là để dạo khung chuẩn,
      // và điểm từ sách có thể mang cấp không nằm trong thang của khung đó.
      byLevel: countByLevel(syllabus),
      viewedCount: lessons.filter((l) => l.viewedAt !== null).length,
      masteredCount: Object.values(progress).filter((p) => p.mastered).length,
      samples,
      order,
      /** Cấp người học đang theo ở Lộ trình — "Học tiếp" bắt đầu tìm từ cấp này. */
      userLevel: pathPref?.level ?? null,
      masteredByLevel,
      progress,
      /** Phần bổ sung từ sách, tra theo id điểm trong khung. */
      supplements: merged.supplements,
      /** Những họ do sách mang vào, để giao diện nói rõ nguồn. */
      bookFamilyIds: merged.bookFamilyIds,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Không đọc được chương trình";
    console.error("Grammar syllabus error:", error);
    return NextResponse.json({ success: false, error: message, families: [] }, { status: 500 });
  }
}
