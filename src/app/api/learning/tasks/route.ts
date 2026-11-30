import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const TZ = "Asia/Ho_Chi_Minh";
const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Nửa đêm hôm nay theo giờ Việt Nam, lưu dưới dạng mốc UTC. */
function todayStart(): Date {
  return new Date(`${dayFormatter.format(new Date())}T00:00:00.000Z`);
}

/**
 * Việc cần làm trong ngày.
 *
 * Ba việc mặc định được tạo trong lần mở đầu tiên mỗi ngày. Đây là *khung đếm*
 * chứ không phải dữ liệu bịa: tiến độ luôn tính từ `ReviewLog` thật, và việc
 * nào chưa làm thì đứng ở 0. Người dùng ẩn bớt hoặc sửa chỉ tiêu tuỳ ý.
 */
const DEFAULT_TASKS = [
  { kind: "review", label: "Ôn hết thẻ tới hạn", target: 20, reward: 5 },
  { kind: "newCards", label: "Học thẻ mới", target: 5, reward: 3 },
  { kind: "pomodoro", label: "Một phiên tập trung", target: 1, reward: 2 },
  // Ba việc của khu học tiếng (30/11/2026) — sáu việc như "nhiệm vụ hằng ngày"
  // của aioenglish.com. Tiến độ đọc từ bảng thật: SentenceLog, GrammarLesson,
  // PracticeItem.
  { kind: "typing", label: "Gõ hoặc dịch 8 câu", target: 8, reward: 3 },
  { kind: "grammar", label: "Một bài ngữ pháp", target: 1, reward: 2 },
  { kind: "skill", label: "Một bài nghe hoặc đọc", target: 1, reward: 3 },
];

export async function GET() {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const taskDate = todayStart();
    const nextDay = new Date(taskDate.getTime() + 86_400_000);

    let tasks = await prisma.dailyTask.findMany({
      where: { userId: user.id, taskDate: { gte: taskDate, lt: nextDay } },
      orderBy: { createdAt: "asc" },
    });

    // Tạo các việc mặc định còn THIẾU trong ngày — kể cả hôm danh sách đã có
    // từ trước khi thêm loại việc mới. Việc người dùng ẩn vẫn còn bản ghi nên
    // không bị tạo lại.
    const have = new Set(tasks.map((t) => t.kind));
    const missing = DEFAULT_TASKS.filter((t) => !have.has(t.kind));
    if (missing.length > 0) {
      await prisma.dailyTask.createMany({
        data: missing.map((t) => ({ ...t, taskDate, userId: user.id })),
      });
      tasks = await prisma.dailyTask.findMany({
        where: { userId: user.id, taskDate: { gte: taskDate, lt: nextDay } },
        orderBy: { createdAt: "asc" },
      });
    }

    // Tiến độ đọc từ nhật ký ôn thật, không tin vào con số đã lưu — nếu người
    // dùng ôn ở màn khác thì cột `progress` sẽ lạc hậu.
    const logs = await prisma.reviewLog.findMany({
      where: { userId: user.id, reviewedAt: { gte: taskDate, lt: nextDay } },
      select: { state: true },
    });

    const reviewed = logs.length;
    const learnedNew = logs.filter((l) => l.state === 1).length;

    const today = { gte: taskDate, lt: nextDay };
    const [sentencesToday, grammarToday, skillToday, lang] = await Promise.all([
      prisma.sentenceLog.count({ where: { userId: user.id, lastDoneAt: today } }),
      prisma.grammarLesson.count({ where: { userId: user.id, updatedAt: today } }),
      prisma.practiceItem.count({ where: { userId: user.id, skill: { in: ["reading", "listening"] }, lastDoneAt: today } }),
      // Thứ tiếng để các việc học tiếng trỏ đúng màn: ưu tiên tiếng Anh.
      prisma.language.findFirst({
        where: { userId: user.id, active: true },
        orderBy: [{ code: "asc" }],
        select: { id: true, code: true },
      }),
    ]);
    const enLang =
      (await prisma.language.findFirst({ where: { userId: user.id, code: "en" }, select: { id: true } })) ?? lang;
    const base = enLang ? `/learning/languages/${enLang.id}` : null;
    const HREF: Record<string, string | null> = {
      typing: base && `${base}/typing`,
      grammar: base && `${base}/grammar`,
      skill: base && `${base}/listening`,
    };

    const withProgress = tasks.map((t) => {
      const progress =
        t.kind === "review" ? reviewed
        : t.kind === "newCards" ? learnedNew
        : t.kind === "typing" ? sentencesToday
        : t.kind === "grammar" ? grammarToday
        : t.kind === "skill" ? skillToday
        : t.progress;
      return { ...t, progress: Math.min(progress, t.target), href: HREF[t.kind] ?? null };
    });

    // Cộng kim cương MỘT lần cho mỗi việc vừa xong: chỉ bản ghi còn completedAt
    // = null mới được đánh dấu, nên mở trang nhiều lần không cộng trùng. Trước
    // đây phần thưởng chỉ được tính để hiện, chưa bao giờ vào ví.
    let credited = 0;
    for (const t of withProgress) {
      if (!t.visible || t.completedAt || t.progress < t.target) continue;
      const { count } = await prisma.dailyTask.updateMany({
        where: { id: t.id, completedAt: null },
        data: { completedAt: new Date(), progress: t.progress },
      });
      if (count === 1 && t.reward > 0) credited += t.reward;
    }
    if (credited > 0) {
      await prisma.learnerPref.upsert({
        where: { userId: user.id },
        create: { userId: user.id, diamonds: credited },
        update: { diamonds: { increment: credited } },
      });
    }

    const visible = withProgress.filter((t) => t.visible);
    const doneCount = visible.filter((t) => t.progress >= t.target).length;

    return NextResponse.json({
      success: true,
      tasks: withProgress,
      // Phần trăm hoàn thành trong ngày, để vẽ vòng tiến độ.
      percent: visible.length ? Math.round((doneCount / visible.length) * 100) : 0,
      reward: visible.filter((t) => t.progress >= t.target).reduce((s, t) => s + t.reward, 0),
      /** Kim cương vừa cộng ở lượt đọc này (việc vừa xong). */
      credited,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Không đọc được nhiệm vụ";
    console.error("Daily tasks error:", error);
    return NextResponse.json({ success: false, error: message, tasks: [] }, { status: 500 });
  }
}

/** Đổi chỉ tiêu, màu, ẩn/hiện, hoặc cộng tiến độ cho việc tự đếm (Pomodoro). */
export async function PATCH(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const { id, increment, ...rest } = await req.json();
    if (!id) return NextResponse.json({ success: false, error: "Thiếu id" }, { status: 400 });

    const owned = await prisma.dailyTask.findFirst({ where: { id, userId: user.id } });
    if (!owned) return NextResponse.json({ success: false, error: "Không tìm thấy" }, { status: 404 });

    const allowed = ["label", "target", "visible", "color"] as const;
    const data: Record<string, unknown> = Object.fromEntries(
      allowed.filter((k) => rest[k] !== undefined).map((k) => [k, rest[k]])
    );

    if (data.target !== undefined) {
      data.target = Math.min(500, Math.max(1, Number(data.target) || 1));
    }

    // Pomodoro không để lại dấu vết trong `ReviewLog`, nên nó tự cộng tiến độ.
    if (increment) {
      const next = Math.min(owned.progress + Number(increment), owned.target);
      data.progress = next;
      if (next >= owned.target && !owned.completedAt) data.completedAt = new Date();
    }

    const task = await prisma.dailyTask.update({ where: { id }, data });
    return NextResponse.json({ success: true, task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Không sửa được";
    console.error("Update task error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
