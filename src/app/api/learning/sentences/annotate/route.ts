import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { annotateSentence } from "@/lib/annotateSentence";

export const runtime = "nodejs";

/**
 * Chú thích IPA + từ loại cho từng chữ của tối đa 20 câu tiếng Anh — cho chip
 * từ ở màn Gõ câu. Không gọi AI, không ghi DB; xem `src/lib/annotateSentence.ts`.
 */
export async function POST(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  const body = await req.json().catch(() => ({}));
  const texts: string[] = (Array.isArray(body.texts) ? body.texts : [])
    .slice(0, 20)
    .map((t: unknown) => String(t ?? "").slice(0, 400));
  if (!texts.length) return NextResponse.json({ success: false, error: "Chưa có câu nào" }, { status: 400 });

  return NextResponse.json({ success: true, annotations: texts.map(annotateSentence) });
}
