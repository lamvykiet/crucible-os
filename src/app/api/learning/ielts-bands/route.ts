import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { estimateBands } from "@/lib/ieltsBands";

export const dynamic = "force-dynamic";

/**
 * Band IELTS ước lượng cho Nghe/Đọc/Viết/Nói của một thứ tiếng (khối "Kỹ năng
 * thi IELTS" ở trang Tiếng Anh). Cách tính và lý do ở `src/lib/ieltsBands.ts`.
 */
export async function GET(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  const languageId = new URL(req.url).searchParams.get("languageId")?.trim() ?? "";
  const lang = await prisma.language.findFirst({ where: { id: languageId, userId: user.id }, select: { id: true } });
  if (!lang) return NextResponse.json({ success: false, error: "Không tìm thấy thứ tiếng này" }, { status: 404 });

  try {
    const bands = await estimateBands(user.id, lang.id);
    return NextResponse.json({ success: true, estimated: true, bands });
  } catch (error) {
    console.error("IELTS bands error:", error);
    return NextResponse.json({ success: false, error: "Không tính được band" }, { status: 500 });
  }
}
