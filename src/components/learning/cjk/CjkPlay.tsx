"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, Volume2, Lightbulb, Check, X, ArrowRight, RotateCcw, Trophy } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { speak } from "@/lib/speech";
import { plainLatin, plainScript, numberedPinyin, toHiragana, hanChars } from "@/lib/cjk/text";
import Crumbs from "@/components/learning/Crumbs";
import { vocabPaths, readingLabels, hasStrokes, CJK_FONT, langAttr, StrokeChar, meaning, type Word } from "./shared";

type Card = Word & { cardId: string; state: number; reps: number };
type Pool = { w: string; r?: string; p?: string; m: string };
type Kind = "intro" | "toMeaning" | "toWord" | "listen" | "type" | "dictate" | "write" | "flash";
interface Q { card: Card; kind: Kind; options?: string[]; retry?: boolean }

/** Điểm câu gõ theo số gợi ý đã dùng (giống VocaPy): 10 / 8 / 6 / 3. */
const HINT_SCORE = [10, 8, 6, 3];
const SESSION_NEW = 10;
const SESSION_MAX = 20;

/**
 * Phần chơi "Game phản xạ".
 *
 * Kiểu câu hỏi chọn theo mức thuộc của thẻ (bám VocaPy, nhưng mức là số lần ôn FSRS):
 *   từ mới    → thẻ giới thiệu, rồi trắc nghiệm (chữ → nghĩa, nghĩa → chữ, nghe → chữ)
 *   ôn 1 lần  → trắc nghiệm; chữ Hán 1–2 chữ thì xen bài viết theo thứ tự nét
 *   ôn 2 lần  → gõ cách đọc (pinyin / kana) hoặc gõ chữ Hàn từ nghĩa, có 3 nấc gợi ý
 *   ôn 3+ lần → nghe rồi viết lại, không gợi ý
 * Phiên dưới 4 thẻ không đủ phương án nhiễu → thẻ lật tự chấm.
 *
 * Mỗi thẻ chấm ĐÚNG MỘT LẦN, ở lần trả lời đầu (Đúng = Tốt, dùng ≥2 gợi ý = Khó,
 * Sai = Quên) qua `POST /api/learning/flashcards` — cùng đường với ôn thẻ thường,
 * nên lịch ôn, sổ lỗi và chuỗi ngày ăn theo. Câu sai được hỏi lại một lần cuối phiên
 * để sửa, lần đó không chấm nữa.
 */
export default function CjkPlay({ languageId, deckId, review }: { languageId: string; deckId: string | null; review: boolean }) {
  const { t } = useLanguage();
  const links = vocabPaths(languageId);
  const [code, setCode] = useState<string | null>(null);
  const [queue, setQueue] = useState<Q[] | null>(null);
  const [pos, setPos] = useState(0);
  const [score, setScore] = useState(0);
  const [results, setResults] = useState<{ card: Card; ok: boolean }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    const c = new AbortController();
    (async () => {
      try {
        const langs = await fetch("/api/learning/languages", { signal: c.signal }).then((r) => r.json());
        const lang = (langs?.languages ?? []).find((l: { id: string }) => l.id === languageId);
        if (!lang) throw new Error("lang");
        const q = review ? "play=review" : `play=deck&deck=${deckId}`;
        const data = await fetch(`/api/learning/cjk?lang=${languageId}&${q}`, { signal: c.signal }).then((r) => (r.ok ? r.json() : Promise.reject(new Error("load"))));
        setCode(lang.code);
        setQueue(buildQueue(data.cards as Card[], data.pool as Pool[], lang.code, review));
        setPos(0);
        setScore(0);
        setResults([]);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError(t("Could not load the cards.", "Không tải được thẻ."));
      }
    })();
    return () => c.abort();
  }, [languageId, deckId, review, round, t]);

  const graded = useRef(new Set<string>());
  useEffect(() => {
    graded.current = new Set();
  }, [round]);

  const answer = useCallback(
    (q: Q, ok: boolean, opts: { hints?: number; mode: string; skipGrade?: boolean }) => {
      if (!q.retry && !opts.skipGrade && !graded.current.has(q.card.cardId)) {
        graded.current.add(q.card.cardId);
        const grade = !ok ? 1 : (opts.hints ?? 0) >= 2 ? 2 : 3;
        fetch("/api/learning/flashcards", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: q.card.cardId, grade, mode: opts.mode, correct: ok }),
          keepalive: true,
        }).catch(() => {});
        setResults((r) => [...r, { card: q.card, ok }]);
        if (ok) setScore((s) => s + (opts.mode === "type" ? HINT_SCORE[Math.min(opts.hints ?? 0, 3)] : 10));
      }
      // Sai lần đầu → hỏi lại một lần ở cuối phiên (không chấm).
      if (!ok && !q.retry) setQueue((qs) => (qs ? [...qs, { ...q, retry: true }] : qs));
    },
    []
  );

  if (error) return <p className="c-alert c-alert-error">{error}</p>;
  if (!queue || !code) return <div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div>;

  const crumbs = (
    <Crumbs items={[{ label: t("Vocabulary", "Từ vựng"), href: links.home }, { label: review ? t("Review", "Ôn tập") : t("Practice", "Luyện bộ từ") }]} />
  );

  if (!queue.length) {
    return (
      <div className="space-y-6">
        {crumbs}
        <div className="c-card p-8 text-center space-y-3">
          <h1 className="c-h3">{review ? t("Nothing to review now", "Chưa có từ nào cần ôn") : t("This set has no cards yet", "Bộ này chưa có thẻ")}</h1>
          <Link href={links.home} className="c-btn c-btn-secondary">{t("Back to word sets", "Về bộ từ vựng")}</Link>
        </div>
      </div>
    );
  }

  if (pos >= queue.length) {
    const right = results.filter((r) => r.ok).length;
    const wrong = results.filter((r) => !r.ok);
    return (
      <div className="space-y-6">
        {crumbs}
        <div className="c-card p-8 space-y-5 text-center">
          <Trophy size={40} className="mx-auto text-[var(--acc)]" />
          <h1 className="c-h2">{t("Session complete", "Xong phiên luyện")}</h1>
          <div className="flex justify-center gap-8">
            <div><p className="c-stat-label">{t("Score", "Điểm")}</p><p className="c-metric-value">{score}</p></div>
            <div><p className="c-stat-label">{t("Correct", "Đúng")}</p><p className="c-metric-value">{right}/{results.length}</p></div>
          </div>
          {wrong.length > 0 && (
            <div className="text-left space-y-2">
              <p className="c-card-kicker">{t("Words to watch", "Từ cần chú ý")}</p>
              <ul className="grid sm:grid-cols-2 gap-2">
                {wrong.map(({ card }) => (
                  <li key={card.cardId} className="rounded-xl bg-[var(--color-surface-2)] px-3 py-2">
                    <span lang={langAttr(code)} style={CJK_FONT} className="text-lg font-medium mr-2">{card.w}</span>
                    <span className="c-help">{[card.r, card.p].filter(Boolean).join(" · ")}</span>
                    <p className="text-sm">{meaning(card)}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            <button className="c-btn c-btn-primary" onClick={() => setRound((r) => r + 1)}><RotateCcw size={16} /> {t("Play again", "Chơi lượt nữa")}</button>
            <Link href={links.home} className="c-btn c-btn-secondary">{t("Word sets", "Bộ từ vựng")}</Link>
          </div>
        </div>
      </div>
    );
  }

  const q = queue[pos];
  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {crumbs}
      <div className="flex items-center gap-3">
        <div className="c-progress flex-1"><span style={{ width: `${Math.round((pos / queue.length) * 100)}%` }} /></div>
        <span className="c-help tabular-nums">{pos + 1}/{queue.length}</span>
        <span className="c-chip c-chip-outline tabular-nums">{score} đ</span>
      </div>
      <Question key={`${pos}-${q.card.cardId}-${q.kind}`} q={q} code={code} onAnswer={answer} onNext={() => setPos((p) => p + 1)} />
    </div>
  );
}

/** Dựng hàng câu hỏi cho phiên. */
function buildQueue(cards: Card[], pool: Pool[], code: string, review: boolean): Q[] {
  const fresh = cards.filter((c) => c.reps === 0).slice(0, review ? 0 : SESSION_NEW);
  const due = cards.filter((c) => c.reps > 0);
  const picked = [...fresh, ...due].slice(0, SESSION_MAX);
  if (!picked.length) return [];
  const distract: Pool[] = [...pool, ...cards.map((c) => ({ w: c.w, r: c.r, p: c.p, m: meaning(c) }))].filter((x) => x.m);
  const canChoose = new Set(distract.map((d) => d.w)).size >= 4;
  const strokes = hasStrokes(code);
  const qs: Q[] = [];
  const later: Q[] = [];
  picked.forEach((card, i) => {
    if (!canChoose) {
      qs.push({ card, kind: "flash" });
      return;
    }
    const nHan = hanChars(card.w).length;
    let kind: Kind;
    if (card.reps === 0) {
      qs.push({ card, kind: "intro" });
      kind = i % 3 === 2 ? "listen" : "toMeaning";
      later.push(withOptions({ card, kind: i % 2 ? "toWord" : kind }, distract));
      return;
    }
    if (card.reps === 1) kind = strokes && nHan >= 1 && nHan <= 2 && i % 3 === 0 ? "write" : i % 2 ? "toWord" : "listen";
    else if (card.reps === 2) kind = "type";
    else kind = "dictate";
    qs.push(withOptions({ card, kind }, distract));
  });
  // Từ mới: giới thiệu hết rồi mới hỏi, để có khoảng cách giữa lúc xem và lúc nhớ lại.
  return [...qs, ...shuffle(later)];
}

function withOptions(q: Q, pool: Pool[]): Q {
  if (q.kind !== "toMeaning" && q.kind !== "toWord" && q.kind !== "listen") return q;
  const field = q.kind === "toMeaning" ? "m" : "w";
  const right = q.kind === "toMeaning" ? meaning(q.card) : q.card.w;
  const others = shuffle(pool.filter((p) => p.w !== q.card.w && p[field] !== right)).map((p) => p[field] as string);
  const opts = shuffle([right, ...[...new Set(others)].slice(0, 3)]);
  return { ...q, options: opts };
}

function shuffle<T>(a: T[]) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Câu trả lời gõ có khớp không — chấp nhận nhiều dạng tuỳ thứ tiếng. */
function typedMatches(input: string, card: Card, code: string, target: "reading" | "word"): boolean {
  const v = input.trim();
  if (!v) return false;
  const forms = [card.w, card.a].filter(Boolean) as string[];
  if (forms.some((f) => plainScript(f) === plainScript(v))) return true;
  if (code === "ko") return target === "word" ? false : !!card.p && plainLatin(card.p) === plainLatin(v);
  if (code === "ja") {
    const readings = (card.r ?? card.w).split(/[;；,、]/).map((s) => s.trim());
    if (readings.some((r) => toHiragana(plainScript(r)) === toHiragana(plainScript(v)))) return true;
    return !!card.p && plainLatin(card.p) === plainLatin(v);
  }
  const pinyin = code === "cmn" ? card.r : card.p;
  if (code === "cmn-TW" && card.r && plainScript(card.r).replace(/[ˊˇˋ˙]/g, "") === plainScript(v).replace(/[ˊˇˋ˙]/g, "")) return true;
  if (!pinyin) return false;
  // Gõ kèm số thanh thì so cả thanh; không thì bỏ thanh.
  if (/[1-5]/.test(v)) return numberedPinyin(pinyin).replace(/5/g, "") === v.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/5/g, "").replace(/v/g, "u");
  return plainLatin(pinyin) === plainLatin(v);
}

function Question({
  q, code, onAnswer, onNext,
}: {
  q: Q; code: string;
  onAnswer: (q: Q, ok: boolean, o: { hints?: number; mode: string; skipGrade?: boolean }) => void;
  onNext: () => void;
}) {
  const { t } = useLanguage();
  const { card, kind } = q;
  const labels = readingLabels(code);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [hints, setHints] = useState(0);
  const [done, setDone] = useState<null | boolean>(null);
  const [flipped, setFlipped] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const writeChars = useMemo(() => hanChars(card.w).slice(0, 2), [card.w]);
  const [writeIdx, setWriteIdx] = useState(0);
  const [writeMiss, setWriteMiss] = useState(0);

  const say = useCallback(() => speak(card.w, code, 1), [card.w, code]);
  useEffect(() => {
    if (kind === "listen" || kind === "dictate" || kind === "intro") {
      const id = setTimeout(say, 250);
      return () => clearTimeout(id);
    }
  }, [kind, say]);
  useEffect(() => {
    if (kind === "type" || kind === "dictate") inputRef.current?.focus();
  }, [kind]);
  useEffect(() => {
    if (done !== null) nextRef.current?.focus();
  }, [done]);

  const finish = (ok: boolean, mode: string, h = 0) => {
    setDone(ok);
    onAnswer(q, ok, { hints: h, mode });
    if (ok) setTimeout(say, 200);
  };

  const choose = (o: string) => {
    if (done !== null) return;
    setPicked(o);
    const right = kind === "toMeaning" ? meaning(card) : card.w;
    finish(o === right, "choice");
  };

  // Phím số chọn phương án, Enter = tiếp.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (done !== null && e.key === "Enter" && el.tagName !== "BUTTON") {
        e.preventDefault();
        onNext();
      } else if (done === null && q.options && el.tagName !== "INPUT" && /^[1-4]$/.test(e.key)) {
        const o = q.options[Number(e.key) - 1];
        if (o) choose(o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const typeTarget: "reading" | "word" = kind === "dictate" || code === "ko" ? "word" : "reading";
  const answerText =
    typeTarget === "word" ? card.w : code === "cmn-TW" ? `${card.p ?? ""}${card.r ? ` / ${card.r}` : ""}` : code === "ja" ? card.r ?? card.w : card.r ?? card.p ?? "";
  const hintText = (() => {
    const base = typeTarget === "word" ? card.w : code === "cmn-TW" ? card.p ?? "" : code === "ja" ? (card.r ?? card.w).split(/[;；]/)[0] : card.r ?? card.p ?? "";
    const chars = [...base];
    const n = hints === 1 ? 1 : hints === 2 ? 2 : Math.ceil(chars.length / 2);
    return chars.map((c, i) => (i < n || c === " " ? c : "＿")).join("");
  })();

  const big = (
    <div className="flex items-center justify-center gap-3">
      <span lang={langAttr(code)} style={CJK_FONT} className="text-6xl font-semibold leading-tight text-center">{card.w}</span>
      <button className="c-btn c-btn-tertiary c-btn-icon" onClick={say} aria-label={t("Listen", "Nghe")}><Volume2 size={20} /></button>
    </div>
  );
  const details = (
    <div className="text-center space-y-1">
      <p className="text-[var(--color-text-muted)]">
        {[card.r, card.p].filter(Boolean).join(" · ")}
        {card.hv && <span className="ml-2 uppercase tracking-wide text-xs">{card.hv}</span>}
      </p>
      <p className="text-lg font-medium">{meaning(card)}</p>
      {card.vi && card.en && <p className="c-help">{card.en}</p>}
    </div>
  );

  const nextBtn = (
    <button ref={nextRef} className="c-btn c-btn-primary" onClick={onNext}>
      {t("Next", "Tiếp")} <ArrowRight size={16} /> <span className="c-kbd">↵</span>
    </button>
  );

  const feedback =
    done !== null && (
      <div className={`c-alert ${done ? "c-alert-success" : "c-alert-error"}`}>
        {done ? <Check size={18} className="icon" /> : <X size={18} className="icon" />}
        <div className="space-y-1 min-w-0">
          <p className="font-semibold">{done ? t("Correct!", "Đúng rồi!") : t("Not quite — the answer:", "Chưa đúng — đáp án:")}</p>
          <p>
            <span lang={langAttr(code)} style={CJK_FONT} className="text-xl font-medium mr-2">{card.w}</span>
            {[card.r, card.p].filter(Boolean).join(" · ")} — {meaning(card)}
          </p>
        </div>
      </div>
    );

  if (kind === "intro") {
    return (
      <div className="c-card p-8 space-y-5">
        <p className="c-card-kicker text-center">{t("New word", "Từ mới")}</p>
        {big}
        {details}
        {card.mw && <p className="c-help text-center">{t("Measure word", "Lượng từ")}: <span style={CJK_FONT}>{card.mw}</span></p>}
        {writeChars.length > 0 && hasStrokes(code) && (
          <div className="flex justify-center gap-3">{writeChars.map((c) => <StrokeChar key={c} char={c} size={110} />)}</div>
        )}
        <div className="flex justify-center"><button ref={nextRef} autoFocus className="c-btn c-btn-primary" onClick={onNext}>{t("Got it", "Đã nhớ")} <ArrowRight size={16} /></button></div>
      </div>
    );
  }

  if (kind === "flash") {
    return (
      <div className="c-card p-8 space-y-5">
        {big}
        {flipped ? details : <div className="flex justify-center"><button className="c-btn c-btn-secondary" onClick={() => setFlipped(true)}>{t("Show answer", "Lật thẻ")}</button></div>}
        {flipped && done === null && (
          <div className="flex justify-center gap-2">
            <button className="c-btn c-btn-secondary" onClick={() => finish(false, "flashcard")}>{t("Forgot", "Chưa nhớ")}</button>
            <button className="c-btn c-btn-primary" onClick={() => finish(true, "flashcard")}>{t("Remembered", "Nhớ rồi")}</button>
          </div>
        )}
        {done !== null && <div className="flex justify-center">{nextBtn}</div>}
      </div>
    );
  }

  if (kind === "write") {
    const ch = writeChars[writeIdx];
    return (
      <div className="c-card p-8 space-y-5">
        <p className="c-card-kicker text-center">{t("Write the character", "Viết chữ theo thứ tự nét")}</p>
        <div className="text-center space-y-1">
          <p className="text-lg font-medium">{meaning(card)}</p>
          <p className="text-[var(--color-text-muted)]">{[card.r, card.p].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex justify-center">
          {done === null ? (
            <StrokeChar
              key={ch}
              char={ch}
              size={220}
              quiz
              onQuizDone={(m) => {
                const total = writeMiss + m;
                if (writeIdx + 1 < writeChars.length) {
                  setWriteMiss(total);
                  setWriteIdx((i) => i + 1);
                } else finish(total <= 3 * writeChars.length, "write");
              }}
            />
          ) : (
            <span lang={langAttr(code)} style={CJK_FONT} className="text-7xl">{card.w}</span>
          )}
        </div>
        {done === null && (
          <div className="flex justify-center">
            <button className="c-btn c-btn-tertiary c-btn-sm" onClick={() => finish(false, "write")}>{t("I don't know", "Không nhớ")}</button>
          </div>
        )}
        {feedback}
        {done !== null && <div className="flex justify-center">{nextBtn}</div>}
      </div>
    );
  }

  if (kind === "type" || kind === "dictate") {
    const prompt =
      kind === "dictate"
        ? t("Listen and write the word", "Nghe rồi viết lại từ")
        : code === "ko"
          ? t("Type the Korean word", "Gõ từ tiếng Hàn")
          : code === "ja"
            ? t("Type the reading (kana or romaji)", "Gõ cách đọc (kana hoặc romaji)")
            : t("Type the pinyin (tones optional)", "Gõ pinyin (không cần dấu thanh)");
    const showHint = kind === "type" && hints > 0;
    return (
      <div className="c-card p-8 space-y-5">
        <p className="c-card-kicker text-center">{prompt}</p>
        {kind === "dictate" ? (
          <div className="flex justify-center">
            <button className="c-btn c-btn-secondary c-btn-lg" onClick={say}><Volume2 size={22} /> {t("Play again", "Nghe lại")}</button>
          </div>
        ) : code === "ko" ? (
          <div className="text-center space-y-1">
            <p className="text-2xl font-medium">{meaning(card)}</p>
            {card.hj && <p className="c-help" style={CJK_FONT}>{card.hj}</p>}
          </div>
        ) : (
          <div className="space-y-2">
            {big}
            <p className="text-center text-lg">{meaning(card)}</p>
          </div>
        )}
        {showHint && done === null && (
          <p className="text-center font-mono text-lg tracking-widest" style={CJK_FONT}>{hintText}</p>
        )}
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (done !== null || !typed.trim()) return;
            finish(typedMatches(typed, card, code, typeTarget), kind, hints);
          }}
        >
          <input
            ref={inputRef}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            disabled={done !== null}
            className="c-input w-full text-lg text-center"
            lang={typeTarget === "word" ? langAttr(code) : undefined}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label={t("Your answer", "Câu trả lời")}
            placeholder={typeTarget === "word" ? t("Type the word", "Gõ từ") : labels.r || labels.p}
          />
          {done === null && (
            <div className="flex flex-wrap justify-center gap-2">
              <button type="submit" className="c-btn c-btn-primary" disabled={!typed.trim()}>{t("Check", "Kiểm tra")}</button>
              {kind === "type" && hints < 3 && (
                <button type="button" className="c-btn c-btn-secondary" onClick={() => setHints((h) => h + 1)}>
                  <Lightbulb size={15} /> {t(`Hint ${hints + 1}/3`, `Gợi ý ${hints + 1}/3`)}
                </button>
              )}
              <button type="button" className="c-btn c-btn-tertiary" onClick={() => finish(false, kind, hints)}>{t("Skip", "Bỏ qua")}</button>
            </div>
          )}
        </form>
        {done === false && <p className="c-help text-center">{t("Expected:", "Đáp án:")} <span style={CJK_FONT}>{answerText}</span></p>}
        {feedback}
        {done !== null && <div className="flex justify-center">{nextBtn}</div>}
      </div>
    );
  }

  // Trắc nghiệm
  const right = kind === "toMeaning" ? meaning(card) : card.w;
  return (
    <div className="c-card p-8 space-y-5">
      <p className="c-card-kicker text-center">
        {kind === "toMeaning" ? t("Choose the meaning", "Chọn nghĩa đúng") : kind === "listen" ? t("Listen and choose the word", "Nghe rồi chọn từ") : t("Choose the word", "Chọn từ đúng")}
      </p>
      {kind === "toMeaning" && big}
      {kind === "toWord" && <p className="text-center text-2xl font-medium">{meaning(card)}</p>}
      {kind === "listen" && (
        <div className="flex justify-center">
          <button className="c-btn c-btn-secondary c-btn-lg" onClick={say}><Volume2 size={22} /> {t("Play", "Nghe")}</button>
        </div>
      )}
      <div className={`grid gap-2 ${kind === "toMeaning" ? "grid-cols-1" : "grid-cols-2"}`}>
        {(q.options ?? []).map((o, i) => {
          const isRight = done !== null && o === right;
          const isWrong = done !== null && o === picked && o !== right;
          return (
            <button
              key={o}
              onClick={() => choose(o)}
              disabled={done !== null}
              className={`c-btn ${isRight ? "c-btn-primary" : "c-btn-secondary"} justify-start text-left h-auto py-3 ${isWrong ? "line-through opacity-60" : ""}`}
            >
              <span className="c-kbd">{i + 1}</span>
              <span lang={kind === "toMeaning" ? undefined : langAttr(code)} style={kind === "toMeaning" ? undefined : CJK_FONT} className={kind === "toMeaning" ? "" : "text-2xl"}>{o}</span>
            </button>
          );
        })}
      </div>
      {feedback}
      {done !== null && <div className="flex justify-center">{nextBtn}</div>}
    </div>
  );
}
