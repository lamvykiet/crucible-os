import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { STATE } from "@/lib/fsrs";
import {
  isCjk, loadCjk, wordIndex, setTopic, parseSetTopic, meaningOf, readingOf,
  type CjkCode, type CjkWord,
} from "@/lib/cjk/vocab";
import { pinyinTones } from "@/lib/cjk/text";

export const dynamic = "force-dynamic";

/**
 * Kho từ kiểu VocaPy cho Trung / Đài / Nhật / Hàn.
 *
 *   GET  ?lang=<languageId>                     trang chính: lộ trình + tiến độ + số thẻ tới hạn
 *   GET  ?lang&path=<pathId>                    các bộ của một lộ trình
 *   GET  ?lang&path&set=<n>                     từ của một bộ, kèm trạng thái thẻ nếu đã học
 *   GET  ?lang&play=deck&deck=<deckId>          thẻ của một bộ để học/chơi (cả thẻ mới)
 *   GET  ?lang&play=review                      thẻ tới hạn của cả thứ tiếng
 *   POST {lang, path, set}                      "Học bộ này": tạo Deck + thẻ FSRS (không trùng)
 *
 * Tiến độ KHÔNG có bảng riêng: một bộ đã thêm = một `Deck` có `topic = cjk:<path>:<n>`,
 * mỗi từ = `DictionaryItem` + `Flashcard` như mọi bộ thẻ khác. Nhờ vậy ôn tập, sổ lỗi,
 * lịch sử, chuỗi ngày… dùng lại hết. "Đã thuộc" = thẻ đã sang trạng thái Ôn (FSRS).
 */

async function languageOf(userId: string, id: string | null) {
  if (!id) return null;
  const lang = await prisma.language.findFirst({ where: { id, userId } });
  return lang && isCjk(lang.code) ? lang : null;
}

type CardRow = { id: string; state: number; reps: number; dueDate: Date; dictionaryItem: { term: string; deckId: string | null } | null };

function tally(cards: CardRow[], now: Date) {
  let learned = 0, mastered = 0, due = 0;
  for (const c of cards) {
    if (c.reps > 0) learned++;
    if (c.state === STATE.REVIEW) mastered++;
    if (c.reps > 0 && c.dueDate <= now) due++;
  }
  return { added: cards.length, learned, mastered, due };
}

export async function GET(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;
  const url = new URL(req.url);
  const lang = await languageOf(user.id, url.searchParams.get("lang"));
  if (!lang) return NextResponse.json({ error: "Không tìm thấy thứ tiếng" }, { status: 404 });
  const code = lang.code as CjkCode;
  const data = await loadCjk(code);
  const now = new Date();
  const play = url.searchParams.get("play");
  const pathId = url.searchParams.get("path");

  if (play) return playQueue(user.id, lang.id, code, play, url.searchParams.get("deck"), now);

  // Bộ thẻ đã thêm từ kho, theo lộ trình.
  const decks = await prisma.deck.findMany({
    where: { userId: user.id, languageId: lang.id, topic: { startsWith: "cjk:" } },
    select: { id: true, topic: true },
  });
  const deckBySet = new Map<string, string>();
  for (const d of decks) if (d.topic) deckBySet.set(d.topic, d.id);
  const cards: CardRow[] = await prisma.flashcard.findMany({
    where: { userId: user.id, dictionaryItem: { is: { deckId: { in: decks.map((d) => d.id) } } } },
    select: { id: true, state: true, reps: true, dueDate: true, dictionaryItem: { select: { term: true, deckId: true } } },
  });
  const cardsByDeck = new Map<string, CardRow[]>();
  for (const c of cards) {
    const k = c.dictionaryItem?.deckId ?? "";
    if (!cardsByDeck.has(k)) cardsByDeck.set(k, []);
    cardsByDeck.get(k)!.push(c);
  }
  const progressOf = (pid: string, i: number) => {
    const deckId = deckBySet.get(setTopic(pid, i)) ?? null;
    return { deckId, ...tally(deckId ? cardsByDeck.get(deckId) ?? [] : [], now) };
  };

  if (!pathId) {
    const paths = data.paths.map((p) => {
      const sets = p.sets.map((_, i) => progressOf(p.id, i));
      return {
        id: p.id, group: p.group, title: p.title, level: p.level,
        setCount: p.sets.length,
        wordCount: p.sets.reduce((n, s) => n + s.length, 0),
        added: sets.filter((s) => s.deckId).length,
        mastered: sets.reduce((n, s) => n + s.mastered, 0),
        learned: sets.reduce((n, s) => n + s.learned, 0),
        sample: p.sets[0]?.slice(0, 3).map((i) => data.words[i].w) ?? [],
      };
    });
    // Toàn bộ thẻ của thứ tiếng (cả bộ tự tạo), để số "tới hạn" khớp với hàng ôn.
    const allCards = await prisma.flashcard.findMany({
      where: { userId: user.id, dictionaryItem: { is: { languageId: lang.id } } },
      select: { id: true, state: true, reps: true, dueDate: true, dictionaryItem: { select: { term: true, deckId: true } } },
    });
    return NextResponse.json({
      language: { id: lang.id, code, name: lang.name, nativeName: lang.nativeName },
      sources: data.sources,
      stats: { ...tally(allCards, now), totalWords: data.words.length },
      paths,
    });
  }

  const path = data.paths.find((p) => p.id === pathId);
  if (!path) return NextResponse.json({ error: "Không có lộ trình này" }, { status: 404 });

  const setParam = url.searchParams.get("set");
  if (setParam === null) {
    return NextResponse.json({
      language: { id: lang.id, code, name: lang.name },
      path: { id: path.id, title: path.title, group: path.group, level: path.level },
      sets: path.sets.map((ids, i) => ({
        index: i,
        size: ids.length,
        preview: ids.slice(0, 5).map((k) => data.words[k].w),
        ...progressOf(path.id, i),
      })),
    });
  }

  const setIndex = Number(setParam);
  const ids = path.sets[setIndex];
  if (!ids) return NextResponse.json({ error: "Không có bộ này" }, { status: 404 });
  const prog = progressOf(path.id, setIndex);
  const stateByTerm = new Map<string, CardRow>();
  for (const c of prog.deckId ? cardsByDeck.get(prog.deckId) ?? [] : []) if (c.dictionaryItem) stateByTerm.set(c.dictionaryItem.term, c);
  return NextResponse.json({
    language: { id: lang.id, code, name: lang.name },
    path: { id: path.id, title: path.title, group: path.group, level: path.level, setCount: path.sets.length },
    set: { index: setIndex, ...prog },
    words: ids.map((k) => {
      const w = data.words[k];
      const c = stateByTerm.get(w.w);
      return { ...w, card: c ? { id: c.id, state: c.state, reps: c.reps, due: c.dueDate } : null };
    }),
  });
}

/**
 * Hàng thẻ cho phần chơi. Mỗi thẻ kèm đủ trường của kho (Hán-Việt, cách đọc phụ…)
 * tra theo chữ, và một "kho nhiễu" gồm các từ khác cùng lộ trình để làm phương án sai
 * — nhiễu lấy cùng cấp thì câu hỏi mới khó đúng mức, không đoán mò được.
 */
async function playQueue(userId: string, languageId: string, code: CjkCode, play: string, deckId: string | null, now: Date) {
  const idx = await wordIndex(code);
  const data = await loadCjk(code);
  const where =
    play === "deck" && deckId
      ? { userId, dictionaryItem: { is: { deckId, languageId } } }
      : { userId, reps: { gt: 0 }, dueDate: { lte: now }, dictionaryItem: { is: { languageId, OR: [{ deck: { is: { status: "active" } } }, { deckId: null }] } } };
  const rows = await prisma.flashcard.findMany({
    where,
    orderBy: [{ dueDate: "asc" }],
    take: play === "deck" ? 60 : 30,
    include: { dictionaryItem: { select: { term: true, definition: true, phonetic: true, deck: { select: { topic: true } } } } },
  });
  const cards = rows.map((c) => {
    const term = c.dictionaryItem?.term ?? c.front;
    const w: CjkWord = idx.get(term) ?? { w: term, vi: c.dictionaryItem?.definition ?? c.back, r: c.dictionaryItem?.phonetic ?? undefined };
    return { cardId: c.id, state: c.state, reps: c.reps, ...w, vi: w.vi ?? (w.en ? undefined : c.back) };
  });
  // Kho nhiễu: từ cùng lộ trình với thẻ đầu tiên, rồi bù bằng từ ngẫu nhiên của kho.
  const topic = parseSetTopic(rows[0]?.dictionaryItem?.deck?.topic);
  const path = topic ? data.paths.find((p) => p.id === topic.pathId) : data.paths[0];
  const poolIds = (path?.sets.flat() ?? []).slice(0, 400);
  const pool = shuffle(poolIds).slice(0, 80).map((k) => {
    const w = data.words[k];
    return { w: w.w, r: w.r, p: w.p, m: meaningOf(w) };
  }).filter((x) => x.m);
  return NextResponse.json({ cards, pool });
}

function shuffle<T>(a: T[]) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export async function POST(req: Request) {
  const { user, response } = await requireUser();
  if (!user) return response;
  const body = await req.json().catch(() => ({}));
  const lang = await languageOf(user.id, String(body.lang ?? ""));
  if (!lang) return NextResponse.json({ error: "Không tìm thấy thứ tiếng" }, { status: 404 });
  const code = lang.code as CjkCode;
  const data = await loadCjk(code);
  const path = data.paths.find((p) => p.id === body.path);
  const setIndex = Number(body.set);
  const ids = path?.sets[setIndex];
  if (!path || !ids) return NextResponse.json({ error: "Không có bộ này" }, { status: 404 });

  const topic = setTopic(path.id, setIndex);
  const existing = await prisma.deck.findFirst({ where: { userId: user.id, languageId: lang.id, topic }, select: { id: true } });
  if (existing) return NextResponse.json({ deckId: existing.id, created: false });

  // Từ đã có thẻ ở bộ khác của cùng thứ tiếng (lộ trình chủ đề trùng lộ trình cấp độ)
  // thì không tạo thẻ thứ hai — ôn một từ hai lần mỗi ngày là phí.
  const words = ids.map((k) => data.words[k]);
  const have = await prisma.dictionaryItem.findMany({
    where: { userId: user.id, languageId: lang.id, term: { in: words.map((w) => w.w) }, flashcard: { isNot: null } },
    select: { term: true },
  });
  const haveSet = new Set(have.map((h) => h.term));
  const fresh = words.filter((w) => !haveSet.has(w.w) && meaningOf(w));

  const order = await prisma.deck.count({ where: { userId: user.id, languageId: lang.id } });
  const deckId = randomUUID();
  const items = fresh.map((w, i) => ({
    id: randomUUID(),
    term: w.w,
    definition: meaningOf(w),
    phonetic: readingOf(code, w) || null,
    tone: code === "cmn" ? pinyinTones(w.r) : code === "cmn-TW" ? pinyinTones(w.p) : null,
    tags: [path.group, path.title].filter(Boolean),
    orderIndex: i,
    deckId,
    languageId: lang.id,
    userId: user.id,
  }));
  await prisma.$transaction([
    prisma.deck.create({
      data: {
        id: deckId,
        name: `${path.title} · Bộ ${setIndex + 1}`,
        description: haveSet.size ? `${haveSet.size} từ đã có ở bộ khác nên không tạo lại.` : null,
        level: path.level || null,
        topic,
        folder: path.group,
        orderIndex: order,
        isPreset: true,
        languageId: lang.id,
        userId: user.id,
      },
    }),
    prisma.dictionaryItem.createMany({ data: items }),
    prisma.flashcard.createMany({
      data: items.map((it) => ({ front: it.term, back: it.definition, itemId: it.id, userId: user.id })),
    }),
  ]);
  return NextResponse.json({ deckId, created: true, added: items.length, skipped: haveSet.size });
}
