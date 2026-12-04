import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { aiErrorMessage, isTransientAiError } from "@/lib/aiRetry";
import { isCjk } from "@/lib/cjk/codes";
import { syllabusFor, findPoint } from "@/lib/grammarSyllabus";
import { composeGrammarItems } from "@/lib/cjk/grammarCompose";
import {
  GRAMMAR_SKILL,
  setRanges,
  gradeItem,
  answerText,
  toPublic,
  pieceJoiner,
  type StoredGrammar,
  type Response,
} from "@/lib/cjk/grammarSets";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Bộ luyện ngữ pháp Trung/Đài/Nhật/Hàn (kiểu VocaPy) — xem `src/lib/cjk/grammarSets.ts`.
 *
 *   GET   ?lang                       khung ngữ pháp + tiến độ từng điểm
 *   GET   ?lang&point                 một điểm: các bộ và điểm tốt nhất
 *   GET   ?lang&point&set=<k>         câu của bộ k (không kèm đáp án)
 *   POST  {lang, point}               soạn câu luyện (một lần) nếu chưa có
 *   PATCH {lang, point, index, response}  chấm một câu, trả đáp án + giải thích
 *   PUT   {lang, point, set, responses}   nộp cả bộ: chấm lại ở máy chủ, giữ điểm tốt nhất
 */

async function languageOf(userId: string, id: unknown) {
  if (typeof id !== "string" || !id) return null;
  const lang = await prisma.language.findFirst({ where: { id, userId } });
  return lang && isCjk(lang.code) ? lang : null;
}

const parse = (s: string): StoredGrammar | null => {
  try {
    const j = JSON.parse(s);
    return Array.isArray(j?.items) ? { items: j.items, best: j.best ?? {} } : null;
  } catch {
    return null;
  }
};

const rowFor = (userId: string, languageId: string, pointId: string) =>
  prisma.practiceItem.findFirst({ where: { userId, languageId, skill: GRAMMAR_SKILL, topic: pointId }, orderBy: { createdAt: "asc" } });

function summary(st: StoredGrammar | null) {
  if (!st) return { generated: false, total: 0, sets: [] as { size: number; best: { correct: number; total: number } | null }[] };
  return {
    generated: true,
    total: st.items.length,
    sets: setRanges(st.items.length).map(([a, b], i) => ({ size: b - a, best: st.best[String(i)] ?? null })),
  };
}

export async function GET(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;
  const url = new URL(req.url);
  const lang = await languageOf(user.id, url.searchParams.get("lang"));
  if (!lang) return NextResponse.json({ error: "Không tìm thấy thứ tiếng" }, { status: 404 });
  const language = { id: lang.id, code: lang.code, name: lang.name };
  const pointId = url.searchParams.get("point");

  if (!pointId) {
    const syllabus = syllabusFor(lang.code);
    if (!syllabus) return NextResponse.json({ error: "Chưa có khung ngữ pháp" }, { status: 404 });
    const rows = await prisma.practiceItem.findMany({
      where: { userId: user.id, languageId: lang.id, skill: GRAMMAR_SKILL },
      select: { topic: true, content: true },
    });
    const progress: Record<string, { sets: number; done: number; correct: number; total: number }> = {};
    for (const r of rows) {
      const st = r.topic ? parse(r.content) : null;
      if (!st || !r.topic) continue;
      const sets = setRanges(st.items.length).length;
      const best = Object.values(st.best);
      progress[r.topic] = {
        sets,
        done: best.length,
        correct: best.reduce((n, b) => n + b.correct, 0),
        total: best.reduce((n, b) => n + b.total, 0),
      };
    }
    return NextResponse.json({
      language,
      scale: syllabus.scale,
      levels: syllabus.levels,
      families: syllabus.families,
      progress,
    });
  }

  const found = findPoint(lang.code, pointId);
  if (!found) return NextResponse.json({ error: "Không tìm thấy điểm ngữ pháp" }, { status: 404 });
  const row = await rowFor(user.id, lang.id, found.point.id);
  const st = row ? parse(row.content) : null;

  const setParam = url.searchParams.get("set");
  if (setParam !== null) {
    if (!st) return NextResponse.json({ error: "Chưa có câu luyện" }, { status: 409 });
    const range = setRanges(st.items.length)[Number(setParam)];
    if (!range) return NextResponse.json({ error: "Không có bộ này" }, { status: 404 });
    return NextResponse.json({
      language,
      point: found.point,
      set: Number(setParam),
      sets: setRanges(st.items.length).length,
      offset: range[0],
      items: st.items.slice(range[0], range[1]).map(toPublic),
    });
  }

  return NextResponse.json({ language, point: found.point, group: found.group.title, family: found.family.title, ...summary(st) });
}

export async function POST(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;
  const body = await req.json().catch(() => ({}));
  const lang = await languageOf(user.id, body.lang);
  if (!lang) return NextResponse.json({ error: "Không tìm thấy thứ tiếng" }, { status: 404 });
  const found = findPoint(lang.code, String(body.point ?? ""));
  if (!found) return NextResponse.json({ error: "Không tìm thấy điểm ngữ pháp" }, { status: 404 });

  const existing = await rowFor(user.id, lang.id, found.point.id);
  if (existing && parse(existing.content)) return NextResponse.json(summary(parse(existing.content)));

  try {
    const items = await composeGrammarItems(lang.code, found.point, found.syllabus.scale, found.group.title);
    const st: StoredGrammar = { items, best: {} };
    // Bấm hai lần liền: lượt sau thấy bản của lượt trước thì dùng bản đó.
    const again = await rowFor(user.id, lang.id, found.point.id);
    if (again && parse(again.content)) return NextResponse.json(summary(parse(again.content)));
    await prisma.practiceItem.create({
      data: {
        userId: user.id,
        languageId: lang.id,
        skill: GRAMMAR_SKILL,
        level: found.point.level,
        topic: found.point.id,
        content: JSON.stringify(st),
      },
    });
    return NextResponse.json(summary(st));
  } catch (error) {
    const transient = isTransientAiError(error);
    if (!transient) console.error("cjk grammar compose:", error);
    return NextResponse.json({ error: aiErrorMessage(error), transient }, { status: transient ? 503 : 500 });
  }
}

async function loaded(userId: string, body: { lang?: unknown; point?: unknown }) {
  const lang = await languageOf(userId, body.lang);
  if (!lang) return null;
  const found = findPoint(lang.code, String(body.point ?? ""));
  if (!found) return null;
  const row = await rowFor(userId, lang.id, found.point.id);
  const st = row ? parse(row.content) : null;
  return row && st ? { lang, row, st } : null;
}

const asResponse = (r: unknown): Response | null =>
  typeof r === "string" ? r.slice(0, 200) : Array.isArray(r) ? r.slice(0, 12).map((x) => String(x ?? "").slice(0, 80)) : null;

export async function PATCH(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;
  const body = await req.json().catch(() => ({}));
  const ctx = await loaded(user.id, body);
  if (!ctx) return NextResponse.json({ error: "Không tìm thấy câu luyện" }, { status: 404 });
  const item = ctx.st.items[Number(body.index)];
  if (!item) return NextResponse.json({ error: "Câu không tồn tại" }, { status: 400 });
  return NextResponse.json({
    correct: gradeItem(item, asResponse(body.response)),
    answer: answerText(item, pieceJoiner(ctx.lang.code)),
    // Câu nối: trả đáp án từng vế để tô đúng/sai từng cặp.
    ...(item.kind === "match" ? { pairs: item.answer } : {}),
    explanation: item.explanation,
  });
}

export async function PUT(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;
  const body = await req.json().catch(() => ({}));
  const ctx = await loaded(user.id, body);
  if (!ctx) return NextResponse.json({ error: "Không tìm thấy câu luyện" }, { status: 404 });
  const setIndex = Number(body.set);
  const range = setRanges(ctx.st.items.length)[setIndex];
  if (!range || !Array.isArray(body.responses)) return NextResponse.json({ error: "Không có bộ này" }, { status: 400 });

  const items = ctx.st.items.slice(range[0], range[1]);
  const correct = items.filter((it, i) => gradeItem(it, asResponse(body.responses[i]))).length;
  const total = items.length;
  const prev = ctx.st.best[String(setIndex)];
  const improved = !prev || correct > prev.correct;
  if (improved) ctx.st.best[String(setIndex)] = { correct, total };
  await prisma.practiceItem.update({
    where: { id: ctx.row.id },
    data: {
      content: JSON.stringify(ctx.st),
      attempts: { increment: total },
      correctCount: { increment: correct },
      lastDoneAt: new Date(),
    },
  });
  return NextResponse.json({ correct, total, best: ctx.st.best[String(setIndex)], improved, sets: summary(ctx.st).sets });
}
