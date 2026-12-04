"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Check, X, RotateCcw, ArrowRight, Undo2 } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import Crumbs from "@/components/learning/Crumbs";
import type { PublicItem, Response } from "@/lib/cjk/grammarSets";
import { pieceJoiner } from "@/lib/cjk/grammarSets";
import { CJK_FONT, langAttr } from "./shared";
import PinyinInput from "./PinyinInput";
import { imeCodeOf } from "@/lib/cjk/pinyinIme";
import { grammarSetPaths } from "./CjkGrammarHome";

interface SetData {
  language: { id: string; code: string; name: string };
  point: { id: string; title: string; level: string };
  set: number;
  sets: number;
  offset: number;
  items: PublicItem[];
}
interface Feedback { correct: boolean; answer: string; explanation: string; pairs?: string[] }

/**
 * Làm một bộ 10 câu: chọn đáp án (phím 1–4), xếp câu (chạm mảnh theo thứ tự), nối cặp
 * (chạm vế trái rồi vế phải), gõ đáp án. Chấm từng câu ở máy chủ, hiện đáp án + giải thích.
 * Hết bộ thì nộp để giữ điểm tốt nhất; "Làm lại câu sai" chỉ để luyện, không tính điểm.
 * Thoát giữa chừng không lưu (như VocaPy).
 */
export default function CjkGrammarPlay({ languageId, pointId, setNumber }: { languageId: string; pointId: string; setNumber: number }) {
  const { t } = useLanguage();
  const paths = grammarSetPaths(languageId);
  const [data, setData] = useState<SetData | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Thứ tự câu đang làm (chỉ số trong bộ). Làm lại câu sai thì chỉ còn các câu sai. */
  const [queue, setQueue] = useState<number[]>([]);
  const [retry, setRetry] = useState(false);
  const [pos, setPos] = useState(0);
  const [responses, setResponses] = useState<(Response | null)[]>([]);
  const [results, setResults] = useState<(boolean | null)[]>([]);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [checking, setChecking] = useState(false);
  const [final, setFinal] = useState<{ correct: number; total: number; improved: boolean; saved: boolean } | null>(null);

  // Trạng thái nhập của câu hiện tại.
  const [order, setOrder] = useState<number[]>([]);
  const [pairs, setPairs] = useState<(string | null)[]>([]);
  const [sel, setSel] = useState(0);
  const [text, setText] = useState("");
  const [pick, setPick] = useState<string | null>(null);

  const setIndex = setNumber - 1;
  const resetInput = (it?: PublicItem) => {
    setOrder([]);
    setPairs(it?.lefts ? it.lefts.map(() => null) : []);
    setSel(0);
    setText("");
    setPick(null);
    setFeedback(null);
  };

  useEffect(() => {
    const c = new AbortController();
    fetch(`/api/learning/cjk/grammar?lang=${languageId}&point=${encodeURIComponent(pointId)}&set=${setIndex}`, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: SetData) => {
        setData(d);
        setQueue(d.items.map((_, i) => i));
        setResponses(d.items.map(() => null));
        setResults(d.items.map(() => null));
        setPairs(d.items[0]?.lefts ? d.items[0].lefts.map(() => null) : []);
      })
      .catch((e) => e?.name !== "AbortError" && setError(t("Set not found — open the grammar point first.", "Không tìm thấy bộ này — hãy mở điểm ngữ pháp trước.")));
    return () => c.abort();
  }, [languageId, pointId, setIndex, t]);

  const idx = queue[pos];
  const item = data && idx !== undefined ? data.items[idx] : undefined;
  const code = data?.language.code ?? "cmn";

  const check = useCallback(
    async (response: Response) => {
      if (!data || idx === undefined || checking || feedback) return;
      setChecking(true);
      setPick(typeof response === "string" ? response : null);
      try {
        const res = await fetch("/api/learning/cjk/grammar", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lang: languageId, point: pointId, index: data.offset + idx, response }),
        });
        const fb = (await res.json()) as Feedback & { error?: string };
        if (!res.ok) throw new Error(fb.error || "error");
        setFeedback(fb);
        if (!retry) {
          setResponses((r) => r.map((x, i) => (i === idx ? response : x)));
          setResults((r) => r.map((x, i) => (i === idx ? fb.correct : x)));
        }
      } catch (e) {
        setError((e as Error).message || t("Could not check.", "Không chấm được."));
      } finally {
        setChecking(false);
      }
    },
    [data, idx, checking, feedback, languageId, pointId, retry, t]
  );

  const finish = useCallback(async () => {
    if (!data) return;
    if (retry) {
      const total = queue.length;
      setFinal({ correct: 0, total, improved: false, saved: false });
      return;
    }
    const correct = results.filter(Boolean).length;
    setFinal({ correct, total: data.items.length, improved: false, saved: false });
    try {
      const res = await fetch("/api/learning/cjk/grammar", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang: languageId, point: pointId, set: setIndex, responses }),
      });
      const json = await res.json();
      if (res.ok) setFinal({ correct: json.correct, total: json.total, improved: json.improved, saved: true });
    } catch {
      /* điểm vẫn hiện; chỉ không lưu được */
    }
  }, [data, retry, queue.length, results, languageId, pointId, setIndex, responses]);

  const next = useCallback(() => {
    if (!data) return;
    if (pos + 1 >= queue.length) {
      void finish();
      return;
    }
    const n = pos + 1;
    setPos(n);
    resetInput(data.items[queue[n]]);
  }, [data, pos, queue, finish]);

  const restart = (wrongOnly: boolean) => {
    if (!data) return;
    const q = wrongOnly ? results.map((r, i) => (r ? -1 : i)).filter((i) => i >= 0) : data.items.map((_, i) => i);
    if (!q.length) return;
    setRetry(wrongOnly);
    if (!wrongOnly) {
      setResponses(data.items.map(() => null));
      setResults(data.items.map(() => null));
    }
    setQueue(q);
    setPos(0);
    setFinal(null);
    resetInput(data.items[q[0]]);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!item || final) return;
      if (feedback) {
        if (e.key === "Enter") {
          e.preventDefault();
          next();
        }
        return;
      }
      if (item.kind === "choice" && /^[1-4]$/.test(e.key) && !(e.target instanceof HTMLInputElement)) {
        const opt = item.options?.[Number(e.key) - 1];
        if (opt) void check(opt);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, feedback, final, next, check]);

  if (!data && !error) return <div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div>;

  const crumbs = (
    <Crumbs
      items={[
        { label: t("Grammar practice", "Luyện ngữ pháp"), href: paths.home },
        { label: data?.point.title ?? "…", href: paths.point(pointId) },
        { label: t(`Set ${setNumber}`, `Bộ ${setNumber}`) },
      ]}
    />
  );

  if (!data) return <div className="space-y-6">{crumbs}<p className="c-alert c-alert-error">{error}</p></div>;

  if (final) {
    const pct = final.total ? Math.round((final.correct / final.total) * 100) : 0;
    const wrong = results.filter((r) => r === false).length;
    const R = 52;
    const C = 2 * Math.PI * R;
    return (
      <div className="space-y-8">
        {crumbs}
        <div className="c-card p-8 flex flex-col items-center text-center gap-4">
          {retry ? (
            <>
              <h1 className="c-h2">{t("Wrong answers reviewed", "Đã làm lại các câu sai")}</h1>
              <p className="c-help">{t("Review rounds don't change your best score.", "Lượt làm lại câu sai không tính vào điểm tốt nhất.")}</p>
            </>
          ) : (
            <>
              <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden>
                <circle cx="66" cy="66" r={R} fill="none" stroke="var(--color-border)" strokeWidth="10" />
                <circle cx="66" cy="66" r={R} fill="none" stroke="var(--viz-accent, #b05a36)" strokeWidth="10" strokeLinecap="round"
                  strokeDasharray={`${(C * pct) / 100} ${C}`} transform="rotate(-90 66 66)" />
                <text x="66" y="74" textAnchor="middle" className="c-h3" fill="currentColor">{final.correct}/{final.total}</text>
              </svg>
              <h1 className="c-h2">
                {pct === 100 ? t("Perfect!", "Trọn vẹn!") : pct >= 70 ? t("Well done!", "Tốt lắm!") : t("Read the lesson again", "Nên đọc lại lý thuyết")}
              </h1>
              <p className="c-help">
                {final.saved
                  ? final.improved
                    ? t("New best score saved.", "Đã lưu điểm tốt nhất mới.")
                    : t("Saved. Your best score stays the same.", "Đã lưu. Điểm tốt nhất giữ nguyên.")
                  : t("Saving…", "Đang lưu…")}
              </p>
            </>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            {setNumber < data.sets && (
              <Link className="c-btn c-btn-primary" href={paths.set(pointId, setNumber + 1)}>
                {t("Next set", "Bộ tiếp theo")} <ArrowRight size={16} />
              </Link>
            )}
            {wrong > 0 && (
              <button className="c-btn c-btn-secondary" onClick={() => restart(true)}>
                <Undo2 size={16} /> {t(`Redo ${wrong} wrong`, `Làm lại ${wrong} câu sai`)}
              </button>
            )}
            <button className="c-btn c-btn-secondary" onClick={() => restart(false)}>
              <RotateCcw size={16} /> {t("Redo the set", "Làm lại cả bộ")}
            </button>
            <Link className="c-btn c-btn-tertiary" href={paths.point(pointId)}>{t("Back to the point", "Về bài học")}</Link>
          </div>
        </div>
      </div>
    );
  }

  if (!item) return null;
  const joiner = pieceJoiner(code);
  const ready =
    item.kind === "reorder" ? order.length === (item.pieces?.length ?? 0)
    : item.kind === "match" ? pairs.length > 0 && pairs.every(Boolean)
    : item.kind === "text" ? !!text.trim()
    : false;
  const submit = () => {
    if (!ready) return;
    if (item.kind === "reorder") void check(order.map((i) => item.pieces![i]));
    else if (item.kind === "match") void check(pairs as string[]);
    else if (item.kind === "text") void check(text.trim());
  };
  const kindLabel = {
    choice: t("Choose the answer", "Chọn đáp án đúng"),
    reorder: t("Put the words in order", "Sắp xếp thành câu đúng"),
    match: t("Match the pairs", "Nối cặp phù hợp"),
    text: t("Type the answer", "Gõ đáp án"),
  }[item.kind];

  return (
    <div className="space-y-6">
      {crumbs}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-2 rounded-full bg-[var(--color-surface-2)] overflow-hidden">
          <div className="h-full bg-[var(--color-text)] transition-[width]" style={{ width: `${(pos / queue.length) * 100}%` }} />
        </div>
        <span className="c-help tabular-nums">{pos + 1}/{queue.length}</span>
      </div>
      {retry && <p className="c-help">{t("Reviewing wrong answers — not scored.", "Đang làm lại câu sai — không tính điểm.")}</p>}

      <div className="c-card p-6 space-y-5">
        <p className="c-overline">{kindLabel}</p>
        <p className="text-xl leading-relaxed" style={CJK_FONT} lang={langAttr(code)}>{item.prompt}</p>

        {item.kind === "choice" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {item.options!.map((o, i) => {
              const picked = feedback && pick === o;
              const isAnswer = feedback && o === feedback.answer;
              return (
                <button
                  key={o}
                  disabled={!!feedback || checking}
                  onClick={() => check(o)}
                  className={`c-card p-4 text-left flex items-center gap-3 border ${
                    isAnswer ? "border-[var(--color-success)]" : picked ? "border-[var(--color-error)]" : "border-transparent"
                  }`}
                  style={CJK_FONT}
                  lang={langAttr(code)}
                >
                  <span className="c-help w-5 flex-none">{i + 1}</span>
                  <span className="flex-1 text-lg">{o}</span>
                  {isAnswer && <Check size={16} className="text-[var(--color-success)]" />}
                </button>
              );
            })}
          </div>
        )}

        {item.kind === "reorder" && (
          <div className="space-y-4" style={CJK_FONT} lang={langAttr(code)}>
            <div className="min-h-14 rounded-2xl border border-dashed border-[var(--color-border)] p-3 flex flex-wrap gap-2">
              {order.length === 0 && <span className="c-help self-center">{t("Tap the pieces in order", "Chạm các mảnh theo thứ tự")}</span>}
              {order.map((pi, k) => (
                <button key={k} disabled={!!feedback} onClick={() => setOrder(order.filter((_, j) => j !== k))} className="c-chip c-chip-solid text-lg">
                  {item.pieces![pi]}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {item.pieces!.map((p, pi) =>
                order.includes(pi) ? null : (
                  <button key={pi} disabled={!!feedback} onClick={() => setOrder([...order, pi])} className="c-chip c-chip-outline text-lg">
                    {p}
                  </button>
                )
              )}
            </div>
            {order.length > 0 && <p className="c-help">{order.map((i) => item.pieces![i]).join(joiner)}</p>}
          </div>
        )}

        {item.kind === "match" && (
          <div className="grid grid-cols-2 gap-3" style={CJK_FONT} lang={langAttr(code)}>
            <div className="space-y-2">
              {item.lefts!.map((l, i) => {
                const ok = feedback?.pairs ? pairs[i] === feedback.pairs[i] : null;
                return (
                  <button
                    key={i}
                    disabled={!!feedback}
                    onClick={() => {
                      setSel(i);
                      if (pairs[i]) setPairs(pairs.map((x, j) => (j === i ? null : x)));
                    }}
                    className={`c-card w-full p-3 text-left border ${
                      ok === true ? "border-[var(--color-success)]" : ok === false ? "border-[var(--color-error)]" : sel === i ? "border-[var(--color-text)]" : "border-transparent"
                    }`}
                  >
                    <span className="block">{l}</span>
                    <span className="c-help block">{pairs[i] ? `→ ${pairs[i]}` : "…"}</span>
                    {ok === false && feedback?.pairs && <span className="c-help block text-[var(--color-success)]">✓ {feedback.pairs[i]}</span>}
                  </button>
                );
              })}
            </div>
            <div className="space-y-2">
              {item.rights!.map((r) => {
                const used = pairs.includes(r);
                return (
                  <button
                    key={r}
                    disabled={!!feedback}
                    onClick={() => {
                      const nextPairs = pairs.map((x) => (x === r ? null : x));
                      nextPairs[sel] = r;
                      setPairs(nextPairs);
                      const empty = nextPairs.findIndex((x) => !x);
                      if (empty >= 0) setSel(empty);
                    }}
                    className={`c-card w-full p-3 text-left ${used ? "opacity-50" : ""}`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {item.kind === "text" && imeCodeOf(code) && (
          <PinyinInput
            code={imeCodeOf(code)!}
            autoFocus
            value={text}
            disabled={!!feedback}
            onChange={setText}
            onEnter={() => !feedback && submit()}
            className="c-input w-full text-lg"
            style={CJK_FONT}
            lang={langAttr(code)}
            placeholder={t("Your answer", "Đáp án của bạn")}
          />
        )}
        {item.kind === "text" && !imeCodeOf(code) && (
          <input
            autoFocus
            value={text}
            disabled={!!feedback}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !feedback) {
                e.preventDefault();
                e.stopPropagation();
                submit();
              }
            }}
            className="c-input w-full text-lg"
            style={CJK_FONT}
            lang={langAttr(code)}
            placeholder={t("Your answer", "Đáp án của bạn")}
          />
        )}

        {!feedback && item.kind !== "choice" && (
          <button className="c-btn c-btn-primary" disabled={!ready || checking} onClick={submit}>
            {checking ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {t("Check", "Kiểm tra")}
          </button>
        )}
        {checking && item.kind === "choice" && <Loader2 size={16} className="animate-spin" />}

        {feedback && (
          <div className="rounded-2xl bg-[var(--color-surface-2)] p-4 space-y-2">
            <p className={`font-medium flex items-center gap-2 ${feedback.correct ? "text-[var(--color-success)]" : "text-[var(--color-error)]"}`}>
              {feedback.correct ? <Check size={16} /> : <X size={16} />}
              {feedback.correct ? t("Correct!", "Chính xác!") : t("Not quite.", "Chưa đúng!")}
            </p>
            {!feedback.correct && (
              <p style={CJK_FONT} lang={langAttr(code)}>
                <span className="c-help">{t("Answer: ", "Đáp án đúng: ")}</span>{feedback.answer}
              </p>
            )}
            {feedback.explanation && <p className="c-card-body">{feedback.explanation}</p>}
            <button className="c-btn c-btn-primary" onClick={next} autoFocus>
              {pos + 1 >= queue.length ? t("See result", "Xem kết quả") : t("Next", "Câu tiếp")} <ArrowRight size={16} />
            </button>
          </div>
        )}
      </div>
      {error && <p className="c-alert c-alert-error">{error}</p>}
    </div>
  );
}
