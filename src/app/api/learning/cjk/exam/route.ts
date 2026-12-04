import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { aiErrorMessage, isTransientAiError } from "@/lib/aiRetry";
import { compose } from "@/lib/cjk/examCompose";
import { isCjk } from "@/lib/cjk/codes";
import { examsFor, examById, gradeExam, type ExamPaper } from "@/lib/cjk/exams";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Luyện đề HSK / TOCFL / JLPT / TOPIK (rút gọn, AI soạn — xem `src/lib/cjk/exams.ts`).
 *
 * Lưu trong bảng `MockExam` sẵn có: `sections` là JSON `{ kind: "cjk-exam", examId, mode,
 * paper, answers, result }` — không cần bảng mới. Trang thi thử IELTS đã ẩn ở bốn thứ
 * tiếng này nên hai loại không lẫn vào nhau.
 *
 *   GET  ?lang                      danh sách đề của thứ tiếng + lịch sử làm bài
 *   GET  ?lang&attempt=<id>         một lượt làm (đáp án/giải thích chỉ gửi khi đã nộp)
 *   POST {lang, examId, mode}       soạn đề mới và mở lượt làm
 *   PUT  {attempt, answers, submit} lưu bài làm; `submit` thì chấm và khoá
 */

interface Stored {
  kind: "cjk-exam";
  examId: string;
  mode: "timed" | "practice";
  paper: ExamPaper;
  answers: Record<string, (string | null)[]>;
  result?: ReturnType<typeof gradeExam>;
}

async function languageOf(userId: string, id: string | null | undefined) {
  if (!id) return null;
  const lang = await prisma.language.findFirst({ where: { id, userId } });
  return lang && isCjk(lang.code) ? lang : null;
}

const parse = (s: string): Stored | null => {
  try {
    const j = JSON.parse(s);
    return j?.kind === "cjk-exam" ? j : null;
  } catch {
    return null;
  }
};

/** Bỏ đáp án, giải thích khỏi đề khi chưa nộp. Lời băng nghe vẫn gửi (để máy đọc) nhưng giao diện không hiện. */
function publicPaper(st: Stored) {
  if (st.result) return st.paper;
  return {
    sections: st.paper.sections.map((s) => ({
      ...s,
      items: s.items.map((it) => ({ ...it, answer: "", explanation: "" })),
    })),
  };
}

export async function GET(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;
  const url = new URL(req.url);
  const lang = await languageOf(user.id, url.searchParams.get("lang"));
  if (!lang) return NextResponse.json({ error: "Không tìm thấy thứ tiếng" }, { status: 404 });

  const attemptId = url.searchParams.get("attempt");
  if (attemptId) {
    const row = await prisma.mockExam.findFirst({ where: { id: attemptId, userId: user.id, languageId: lang.id } });
    const st = row && parse(row.sections);
    if (!row || !st) return NextResponse.json({ error: "Không tìm thấy bài làm" }, { status: 404 });
    return NextResponse.json({
      attempt: {
        id: row.id,
        examId: st.examId,
        mode: st.mode,
        startedAt: row.startedAt,
        finishedAt: row.finishedAt,
        paper: publicPaper(st),
        answers: st.answers,
        result: st.result ?? null,
      },
      exam: examById(st.examId),
      language: { id: lang.id, code: lang.code, name: lang.name },
    });
  }

  const rows = await prisma.mockExam.findMany({
    where: { userId: user.id, languageId: lang.id },
    orderBy: { startedAt: "desc" },
    take: 30,
  });
  const history = rows
    .map((r) => ({ r, st: parse(r.sections) }))
    .filter((x) => x.st)
    .map(({ r, st }) => ({
      id: r.id,
      examId: st!.examId,
      mode: st!.mode,
      startedAt: r.startedAt,
      finishedAt: r.finishedAt,
      score: st!.result?.score ?? null,
      max: st!.result?.max ?? null,
      passed: st!.result?.passed ?? null,
    }));
  return NextResponse.json({
    language: { id: lang.id, code: lang.code, name: lang.name },
    exams: examsFor(lang.code),
    history,
  });
}

export async function POST(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;
  const body = await req.json().catch(() => ({}));
  const lang = await languageOf(user.id, body.lang);
  if (!lang) return NextResponse.json({ error: "Không tìm thấy thứ tiếng" }, { status: 404 });
  const def = examById(String(body.examId ?? ""));
  if (!def || def.code !== lang.code) return NextResponse.json({ error: "Không có đề này" }, { status: 404 });
  const mode = body.mode === "practice" ? "practice" : "timed";
  try {
    const paper = await compose(def);
    const st: Stored = { kind: "cjk-exam", examId: def.id, mode, paper, answers: {} };
    const row = await prisma.mockExam.create({ data: { userId: user.id, languageId: lang.id, sections: JSON.stringify(st) } });
    return NextResponse.json({ id: row.id });
  } catch (error) {
    console.error("cjk exam compose:", error);
    const transient = isTransientAiError(error);
    return NextResponse.json({ error: aiErrorMessage(error), transient }, { status: transient ? 503 : 500 });
  }
}

export async function PUT(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;
  const body = await req.json().catch(() => ({}));
  const row = await prisma.mockExam.findFirst({ where: { id: String(body.attempt ?? ""), userId: user.id } });
  const st = row && parse(row.sections);
  if (!row || !st) return NextResponse.json({ error: "Không tìm thấy bài làm" }, { status: 404 });
  if (st.result) return NextResponse.json({ error: "Bài đã nộp" }, { status: 409 });
  const answers: Stored["answers"] = {};
  for (const s of st.paper.sections) {
    const a = body.answers?.[s.id];
    answers[s.id] = s.items.map((_, i) => (Array.isArray(a) && typeof a[i] === "string" ? String(a[i]).slice(0, 300) : null));
  }
  st.answers = answers;
  if (body.submit) {
    const def = examById(st.examId);
    if (!def) return NextResponse.json({ error: "Không có đề này" }, { status: 404 });
    st.result = gradeExam(def, st.paper, answers);
  }
  await prisma.mockExam.update({
    where: { id: row.id },
    data: { sections: JSON.stringify(st), ...(st.result ? { finishedAt: new Date() } : {}) },
  });
  return NextResponse.json({ ok: true, result: st.result ?? null, paper: st.result ? st.paper : undefined });
}
