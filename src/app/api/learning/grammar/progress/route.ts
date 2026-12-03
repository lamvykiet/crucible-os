import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { resolvePoint } from "@/lib/bookGrammar";
import { PROGRESS_SELECT, shapeProgress, parseJson, rungOf, EMPTY_LESSON } from "@/lib/grammar/progressServer";

export const dynamic = "force-dynamic";

/**
 * Ghi tiến độ một điểm ngữ pháp. Trả bậc trước/sau để màn học báo "Bạn đã nắm…".
 *
 * Sự kiện:
 *   guided-step {state, restart?}  lưu chỗ đang học (gửi thưa, ≤ 1 lần/15 s, và khi rời trang)
 *   guided-done {pct}              xong bài hướng dẫn (% kiểm tra cuối)
 *   set-done {set, pct, partial, items[{id, ok}]}
 *                                  xong bộ luyện ("hint" | "hard") hoặc lượt ôn ("review");
 *                                  partial = rời giữa chừng: chỉ nhớ câu sai, không tính điểm
 *   known {on}                     tự đánh dấu "Đã biết"
 *   doc-read                       đã mở tài liệu của điểm
 *
 * Nhận cả body text/plain vì `navigator.sendBeacon` lúc rời trang gửi kiểu đó.
 */

const MAX_STATE = 60_000;
const MAX_WEAK = 60;

export async function POST(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const body = parseJson<Record<string, unknown>>(await req.text(), {});
    const langCode = String(body.langCode ?? "en");
    const event = (body.event ?? {}) as Record<string, unknown>;
    const type = String(event.type ?? "");
    const found = await resolvePoint(user.id, langCode, String(body.pointId ?? ""));
    if (!found) return NextResponse.json({ success: false, error: "Không tìm thấy điểm ngữ pháp này" }, { status: 404 });

    const key = { userId_pointId_langCode: { userId: user.id, pointId: found.point.id, langCode } };
    const row = await prisma.grammarLesson.findUnique({ where: key, select: PROGRESS_SELECT });
    const rungBefore = row ? rungOf(row) : 0;

    const data: Record<string, unknown> = {};
    const now = new Date();

    if (type === "guided-step") {
      const state = JSON.stringify(event.state ?? null);
      if (state.length > MAX_STATE) return NextResponse.json({ success: false, error: "Trạng thái bài quá lớn" }, { status: 413 });
      // Bài đã xong thì thôi lưu chỗ dở (gói tin rời trang có thể tới sau gói "xong").
      if (row?.guidedDone && event.restart !== true) {
        return NextResponse.json({ success: true, progress: shapeProgress(row), rungBefore, rungAfter: rungBefore });
      }
      // restart = đang học lại một bài đã xong: lưu chỗ dở nhưng KHÔNG gỡ guidedDone —
      // học lại không làm tụt bậc.
      data.guidedState = state;
    } else if (type === "guided-done") {
      data.guidedDone = true;
      data.guidedPct = clampPct(event.pct);
      data.guidedState = null;
      // Học lại bài hướng dẫn là đủ để gỡ cờ "Nên học lại".
      data.needsRelearn = false;
    } else if (type === "set-done") {
      const set = String(event.set ?? "");
      if (!["hint", "hard", "review"].includes(set)) {
        return NextResponse.json({ success: false, error: "Bộ luyện không hợp lệ" }, { status: 400 });
      }
      const items = (Array.isArray(event.items) ? event.items : [])
        .map((x) => x as { id?: unknown; ok?: unknown })
        .filter((x) => typeof x.id === "string")
        .slice(0, 100);
      // Câu hay sai: sai thì đưa lên đầu, đúng thì gỡ ra.
      let weak = parseJson<string[]>(row?.weakItems, []);
      for (const it of items) {
        const id = String(it.id);
        weak = weak.filter((w) => w !== id);
        if (it.ok !== true) weak.unshift(id);
      }
      data.weakItems = JSON.stringify(weak.slice(0, MAX_WEAK));
      data.practiceCount = { increment: items.length };
      data.correctCount = { increment: items.filter((x) => x.ok === true).length };
      if (event.partial !== true) {
        const pct = clampPct(event.pct);
        if (set === "hint") data.hintBest = Math.max(row?.hintBest ?? 0, pct);
        if (set === "hard") data.hardBest = Math.max(row?.hardBest ?? 0, pct);
        if (set === "review") {
          data.lastReviewAt = now;
          data.lastReviewPct = pct;
          // Ôn dưới 50% → quên nhiều, phải học lại bài hướng dẫn (giống AIO "Nên học lại").
          data.needsRelearn = pct < 50;
        }
      }
    } else if (type === "known") {
      data.knownAt = event.on === false ? null : now;
      if (event.on !== false) data.needsRelearn = false;
    } else if (type === "doc-read") {
      data.docReadAt = now;
    } else {
      return NextResponse.json({ success: false, error: "Sự kiện không hợp lệ" }, { status: 400 });
    }

    // Lộ trình coi bài ngữ pháp của chương là "đã học" khi viewedAt có giá trị.
    if ((type === "guided-step" || type === "guided-done") && !row?.viewedAt) data.viewedAt = now;

    const saved = await prisma.grammarLesson.upsert({
      where: key,
      create: {
        userId: user.id,
        pointId: found.point.id,
        langCode,
        ...EMPTY_LESSON,
        ...Object.fromEntries(
          Object.entries(data).map(([k, v]) => [k, v && typeof v === "object" && "increment" in v ? (v as { increment: number }).increment : v])
        ),
      },
      update: data,
      select: PROGRESS_SELECT,
    });
    const rungAfter = rungOf(saved);
    // Cột `rung` chỉ để truy vấn nhanh; nguồn sự thật vẫn là các cột gốc.
    await prisma.grammarLesson.update({ where: key, data: { rung: rungAfter } });

    return NextResponse.json({ success: true, progress: shapeProgress(saved), rungBefore, rungAfter });
  } catch (error) {
    console.error("Grammar progress error:", error);
    return NextResponse.json({ success: false, error: "Không lưu được tiến độ" }, { status: 500 });
  }
}

function clampPct(x: unknown) {
  const n = Math.round(Number(x));
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
}
