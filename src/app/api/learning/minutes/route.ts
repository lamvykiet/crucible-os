import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { studyMinutes } from "@/lib/studyMinutes";

export const dynamic = "force-dynamic";

/**
 * Phút học ƯỚC LƯỢNG theo ngày (mặc định 14 ngày) và theo kỹ năng trong tuần —
 * cho trang Học tập. Định mức, giới hạn và lý do: `src/lib/studyMinutes.ts`.
 * `?languageId=` để lọc một thứ tiếng; bỏ trống = mọi thứ tiếng.
 */
export async function GET(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  const params = new URL(req.url).searchParams;
  const days = Math.min(60, Math.max(1, Number(params.get("days")) || 14));
  const languageId = params.get("languageId")?.trim() || null;
  if (languageId) {
    const own = await prisma.language.findFirst({ where: { id: languageId, userId: user.id }, select: { id: true } });
    if (!own) return NextResponse.json({ success: false, error: "Không tìm thấy thứ tiếng này" }, { status: 404 });
  }

  try {
    const pref = languageId
      ? await prisma.learningPath.findUnique({
          where: { userId_languageId: { userId: user.id, languageId } },
          select: { minutesPerDay: true },
        })
      : null;
    const data = await studyMinutes(user.id, languageId, days);
    return NextResponse.json({
      success: true,
      estimated: true,
      ...data,
      /** Mục tiêu phút/ngày người học đặt ở Lộ trình (null nếu chưa thiết lập). */
      goalPerDay: pref?.minutesPerDay ?? null,
    });
  } catch (error) {
    console.error("Study minutes error:", error);
    return NextResponse.json({ success: false, error: "Không tính được phút học" }, { status: 500 });
  }
}
