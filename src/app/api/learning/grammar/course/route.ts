import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { isTransientAiError, aiErrorMessage } from "@/lib/aiRetry";
import { promptLanguageName } from "@/lib/translationLanguages";
import { resolvePoint } from "@/lib/bookGrammar";
import { presetByCode } from "@/lib/languagePresets";
import { grammarNote, noteForPrompt } from "@/lib/grammar/notes";
import { generatePart, parseCourse, type CoursePart, type GenContext } from "@/lib/grammar/courseGen";
import type { GrammarCourse, CourseCard, CourseItem, WorkedExample } from "@/lib/grammar/course";
import { PROGRESS_SELECT, shapeProgress, EMPTY_LESSON } from "@/lib/grammar/progressServer";

export const runtime = "nodejs";
// Mỗi phần chạy trong ngân sách 55 giây (PART_TIMEOUT_MS 45 s/lượt). Đo 04/12/2026
// với gemini-2.5-flash: lesson 8,5 s (một lần 53 s do phải nhảy model), items
// 9,9 s (hai lượt song song), sets 13,1 s (hai lượt song song).
export const maxDuration = 60;

/**
 * Khoá bài theo bậc của một điểm ngữ pháp.
 *
 * GET  — đọc khoá bài (có thể chưa có / còn dở) và tiến độ. Không gọi AI.
 * POST — soạn MỘT phần còn thiếu: "lesson" (thẻ + làm mẫu), "items" (câu dùng
 *        trong bài), "sets" (hai bộ luyện). Trình duyệt gọi lần lượt.
 *
 * Đáp án đi kèm khoá bài xuống trình duyệt — khác phần trắc nghiệm cũ chấm ở
 * máy chủ — vì bài hướng dẫn cần chấm ngay từng lần gõ, hiện khung đáp án và
 * so chữ tại chỗ. Đây là app học của một người; thứ cần giữ kín là tiến độ
 * (ghi qua /progress), không phải đáp án bài tập.
 */

async function context(userId: string, langCode: string, pointId: string) {
  const found = await resolvePoint(userId, langCode, pointId);
  if (!found) return null;
  const pref = await prisma.learnerPref.findUnique({ where: { userId }, select: { translationLanguage: true } });
  const ctx: GenContext = {
    targetLanguage: presetByCode(langCode)?.nativeName ?? "English",
    explainIn: promptLanguageName(pref?.translationLanguage),
    monolingual: (pref?.translationLanguage ?? "vi") === langCode,
    level: found.point.level,
    scale: found.syllabus.scale,
    familyTitle: found.family.title,
    groupTitle: found.group.title,
    pointTitle: found.point.title,
    pinned: noteForPrompt(grammarNote(langCode, found.point.id)),
  };
  return { found, ctx };
}

function meta(found: NonNullable<Awaited<ReturnType<typeof resolvePoint>>>) {
  return {
    id: found.point.id,
    title: found.point.title,
    level: found.point.level,
    groupId: found.group.id,
    groupTitle: found.group.title,
    familyTitle: found.family.title,
  };
}

export async function GET(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;
  try {
    const url = new URL(req.url);
    const langCode = url.searchParams.get("lang")?.trim() || "en";
    const pointId = url.searchParams.get("pointId")?.trim() || "";
    const found = await resolvePoint(user.id, langCode, pointId);
    if (!found) return NextResponse.json({ success: false, error: "Không tìm thấy điểm ngữ pháp này" }, { status: 404 });
    const row = await prisma.grammarLesson.findUnique({
      where: { userId_pointId_langCode: { userId: user.id, pointId: found.point.id, langCode } },
      select: { ...PROGRESS_SELECT, course: true },
    });
    return NextResponse.json({
      success: true,
      point: meta(found),
      course: parseCourse(row?.course ?? null),
      guidedState: row?.guidedState ? JSON.parse(row.guidedState) : null,
      weakItems: row?.weakItems ? JSON.parse(row.weakItems) : [],
      progress: shapeProgress(row ?? null),
    });
  } catch (error) {
    console.error("Grammar course GET error:", error);
    return NextResponse.json({ success: false, error: "Không đọc được bài" }, { status: 500 });
  }
}

/** Phần nội dung của bài kiểu cũ suy từ khoá bài — để trang tài liệu có chữ ngay. */
function legacyFields(c: Pick<GrammarCourse, "cards">) {
  const intro = c.cards.find((x) => x.kind === "intro");
  const rules = c.cards.filter((x) => x.kind === "rule");
  return {
    summary: (intro?.body ?? rules[0]?.body ?? "").replace(/^- /gm, "").trim(),
    useWhen: intro?.title ?? "",
    structures: JSON.stringify(rules.flatMap((r) => r.formula.map((f) => ({ pattern: f, note: r.title })))),
    examples: JSON.stringify(c.cards.flatMap((x) => x.examples).slice(0, 5).map((e) => ({ sentence: e.en, note: e.focus }))),
  };
}

export async function POST(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;

  try {
    const body = await req.json();
    const langCode = String(body.langCode ?? "en");
    const part = String(body.part ?? "") as CoursePart;
    const refresh = Boolean(body.refresh);
    if (!["lesson", "items", "sets"].includes(part)) {
      return NextResponse.json({ success: false, error: "Phần bài không hợp lệ" }, { status: 400 });
    }
    const got = await context(user.id, langCode, String(body.pointId ?? ""));
    if (!got) return NextResponse.json({ success: false, error: "Không tìm thấy điểm ngữ pháp này" }, { status: 404 });
    const { found, ctx } = got;
    const key = { userId_pointId_langCode: { userId: user.id, pointId: found.point.id, langCode } };

    const row = await prisma.grammarLesson.findUnique({ where: key, select: { course: true, summary: true } });
    const current = parseCourse(row?.course ?? null);
    const reply = async (course: GrammarCourse | null) => {
      const fresh = await prisma.grammarLesson.findUnique({ where: key, select: PROGRESS_SELECT });
      return NextResponse.json({ success: true, course, progress: shapeProgress(fresh ?? null) });
    };

    // Phần đã có thì trả luôn — bấm hai lần hay hai tab cùng mở không đốt thêm lượt AI.
    const has = (c: GrammarCourse | null) =>
      !c ? false
      : part === "lesson" ? c.cards.length > 0
      : part === "items" ? c.items.some((i) => i.id.startsWith("i"))
      : Boolean(c.sets?.hint.length);
    if (!refresh && has(current)) return reply(current);
    if (part !== "lesson" && !current?.cards.length) {
      return NextResponse.json({ success: false, error: "Chưa có phần quy tắc của bài" }, { status: 409 });
    }

    let next: GrammarCourse;
    if (part === "lesson") {
      const lesson = (await generatePart("lesson", ctx, [])) as Pick<GrammarCourse, "sample" | "cards" | "worked"> | null;
      if (!lesson) return NextResponse.json({ success: false, error: "AI không soạn được bài này, thử lại sau" }, { status: 502 });
      // Đổi quy tắc là đổi cả bài: câu luyện cũ gắn với thẻ cũ nên bỏ hết.
      next = { v: 1, sample: lesson.sample, cards: lesson.cards as CourseCard[], worked: lesson.worked as WorkedExample[], items: [] };
    } else if (part === "items") {
      const items = (await generatePart("items", ctx, current!.cards)) as CourseItem[];
      if (!items.length) return NextResponse.json({ success: false, error: "AI không ra được câu luyện, thử lại sau" }, { status: 502 });
      next = { ...current!, items: [...current!.items.filter((i) => !i.id.startsWith("i")), ...items] };
    } else {
      const sets = (await generatePart("sets", ctx, current!.cards)) as { items: CourseItem[]; sets: { hint: string[]; hard: string[] } };
      if (!sets.sets.hint.length) return NextResponse.json({ success: false, error: "AI không ra được bộ luyện, thử lại sau" }, { status: 502 });
      next = { ...current!, items: [...current!.items.filter((i) => i.id.startsWith("i")), ...sets.items], sets: sets.sets };
    }

    const legacy = legacyFields(next);
    await prisma.grammarLesson.upsert({
      where: key,
      create: { userId: user.id, pointId: found.point.id, langCode, ...EMPTY_LESSON, ...legacy, course: JSON.stringify(next) },
      update: {
        course: JSON.stringify(next),
        // Quy tắc hay câu trong bài đổi thì bài đang học dở không còn khớp — bỏ.
        // Thêm hai bộ luyện thì không đụng tới bài hướng dẫn.
        ...(part === "sets" ? {} : { guidedState: null }),
        // Chỉ điền phần bài kiểu cũ khi dòng này chưa có (dòng tạo ra chỉ để ghi tiến độ).
        ...(row?.summary ? {} : legacy),
      },
    });
    return reply(next);
  } catch (error) {
    const message = aiErrorMessage(error);
    const transient = isTransientAiError(error);
    if (!transient) console.error("Grammar course POST error:", error);
    return NextResponse.json({ success: false, error: message, transient }, { status: 200 });
  }
}
