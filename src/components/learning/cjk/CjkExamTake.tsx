"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, Volume2, Check, X, Timer, ChevronRight, Undo2 } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { speak } from "@/lib/speech";
import Crumbs from "@/components/learning/Crumbs";
import { itemCorrect, type ExamDef, type ExamItem, type ExamPaper, type gradeExam } from "@/lib/cjk/exams";
import { CJK_FONT, langAttr } from "./shared";
import PinyinInput from "./PinyinInput";
import { imeCodeOf } from "@/lib/cjk/pinyinIme";

type Result = ReturnType<typeof gradeExam>;
interface Attempt {
  id: string; examId: string; mode: "timed" | "practice"; startedAt: string; finishedAt: string | null;
  paper: ExamPaper; answers: Record<string, (string | null)[]>; result: Result | null;
}

const MAX_PLAYS = 2;

/**
 * Làm một đề. Thi thử: từng phần có giờ riêng, hết giờ tự sang phần sau và không quay lại
 * được; mỗi băng nghe phát tối đa 2 lần. Luyện tập: không giờ, nghe bao nhiêu cũng được,
 * đi lại giữa các phần tuỳ ý. Bài làm tự lưu; nộp xong hiện điểm từng phần và xem lại
 * từng câu kèm lời băng + giải thích.
 */
export default function CjkExamTake({ languageId, attemptId }: { languageId: string; attemptId: string }) {
  const { t } = useLanguage();
  const [att, setAtt] = useState<Attempt | null>(null);
  const [exam, setExam] = useState<ExamDef | null>(null);
  const [code, setCode] = useState("cmn");
  const [answers, setAnswers] = useState<Record<string, (string | null)[]>>({});
  const [sec, setSec] = useState(0);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [plays, setPlays] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const c = new AbortController();
    fetch(`/api/learning/cjk/exam?lang=${languageId}&attempt=${attemptId}`, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        setAtt(d.attempt);
        setExam(d.exam);
        setCode(d.language.code);
        setAnswers(d.attempt.answers ?? {});
        if (d.attempt.mode === "timed" && !d.attempt.result) setDeadline(Date.now() + d.attempt.paper.sections[0].minutes * 60_000);
      })
      .catch((e) => e?.name !== "AbortError" && setError(t("Could not load this attempt.", "Không tải được bài làm.")));
    return () => c.abort();
  }, [languageId, attemptId, t]);

  const done = !!att?.result;
  const timed = att?.mode === "timed" && !done;
  const section = att?.paper.sections[sec];

  const save = useCallback(
    async (submit = false, override?: Record<string, (string | null)[]>) => {
      if (!att || att.result) return;
      setSaving("saving");
      try {
        const res = await fetch("/api/learning/cjk/exam", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ attempt: att.id, answers: override ?? answers, submit }),
          keepalive: !submit,
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        setSaving("saved");
        if (submit && json.result) setAtt({ ...att, result: json.result, paper: json.paper ?? att.paper, finishedAt: new Date().toISOString() });
      } catch {
        setSaving("error");
      }
    },
    [att, answers]
  );

  const nextSection = useCallback(() => {
    if (!att) return;
    if (sec + 1 < att.paper.sections.length) {
      setSec(sec + 1);
      setDeadline(Date.now() + att.paper.sections[sec + 1].minutes * 60_000);
      void save();
    } else {
      setSubmitting(true);
      void save(true).finally(() => setSubmitting(false));
    }
  }, [att, sec, save]);

  // Đồng hồ từng phần (thi thử): hết giờ thì tự sang phần sau / tự nộp.
  const nextRef = useRef(nextSection);
  const deadlineRef = useRef(deadline);
  useEffect(() => {
    nextRef.current = nextSection;
    deadlineRef.current = deadline;
  });
  useEffect(() => {
    if (!timed) return;
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (deadlineRef.current && n >= deadlineRef.current) {
        deadlineRef.current = null;
        nextRef.current();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [timed]);
  const left = timed && deadline ? Math.max(0, Math.round((deadline - now) / 1000)) : null;

  // Tự lưu 4 giây sau mỗi lần trả lời.
  const dirty = useRef(false);
  useEffect(() => {
    if (!dirty.current || done) return;
    const id = setTimeout(() => void save(), 4000);
    return () => clearTimeout(id);
  }, [answers, save, done]);

  const setAnswer = (sid: string, i: number, v: string | null) => {
    dirty.current = true;
    setAnswers((a) => {
      const arr = [...(a[sid] ?? [])];
      arr[i] = v;
      return { ...a, [sid]: arr };
    });
  };

  if (error) return <p className="c-alert c-alert-error">{error}</p>;
  if (!att || !exam || !section) return <div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div>;

  const crumbs = (
    <Crumbs items={[{ label: t("Practice tests", "Luyện đề"), href: `/learning/languages/${languageId}/exam` }, { label: exam.title }]} />
  );

  if (done && att.result) {
    const r = att.result;
    return (
      <div className="space-y-6 max-w-3xl mx-auto">
        {crumbs}
        <div className="c-card p-6 space-y-4">
          <p className="c-kicker">{exam.title} · {att.mode === "timed" ? t("Timed", "Thi thử") : t("Practice", "Luyện tập")}</p>
          <h1 className="c-h2">{r.passed ? t("Passed", "Đạt") : t("Not passed yet", "Chưa đạt")} — {r.score}/{r.max}</h1>
          <p className="c-help">
            {t(`Pass mark ${r.pass}. `, `Điểm đạt ${r.pass}. `)}
            {r.belowFloor.length > 0 && t(`Below the section minimum: ${r.belowFloor.join(", ")}. `, `Chưa đạt vì dưới điểm sàn: ${r.belowFloor.join(", ")}. `)}
            {t("Scores are scaled from the share of correct answers; real exams use scaled scoring.", "Điểm tính theo tỉ lệ câu đúng; đề thật dùng điểm quy đổi.")}
          </p>
          <div className="grid sm:grid-cols-3 gap-3">
            {r.sections.map((s) => (
              <div key={s.id} className="rounded-2xl bg-[var(--color-surface-2)] p-4">
                <p className="c-stat-label">{s.title}</p>
                <p className="c-metric-value-sm">{s.score}/{s.max}</p>
                <p className="c-help">{s.correct}/{s.total} {t("correct", "câu đúng")}</p>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Link href={`/learning/languages/${languageId}/exam`} className="c-btn c-btn-primary">{t("Another paper", "Làm đề khác")}</Link>
          </div>
        </div>
        {att.paper.sections.map((s) => (
          <section key={s.id} className="space-y-3">
            <h2 className="c-h3">{s.title}</h2>
            {s.items.map((it, i) => (
              <ReviewItem key={i} n={i + 1} it={it} ans={answers[s.id]?.[i] ?? null} code={code} />
            ))}
          </section>
        ))}
      </div>
    );
  }

  const a = answers[section.id] ?? [];
  const answered = a.filter((x) => x).length;
  const mm = left !== null ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : null;

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      {crumbs}
      <div className="c-card p-4 flex flex-wrap items-center gap-3 sticky top-2 z-10">
        <div className="flex gap-1">
          {att.paper.sections.map((s, i) => (
            <button
              key={s.id}
              disabled={timed}
              onClick={() => setSec(i)}
              className={`c-chip ${i === sec ? "c-chip-solid" : "c-chip-outline"}`}
            >
              {s.title}
            </button>
          ))}
        </div>
        <span className="c-help flex-1">{answered}/{section.items.length} {t("answered", "đã làm")}</span>
        {mm && <span className={`c-chip ${left! < 60 ? "c-chip-error" : "c-chip-outline"} tabular-nums`}><Timer size={12} /> {mm}</span>}
        <span className="c-help">{saving === "saving" ? t("Saving…", "Đang lưu…") : saving === "saved" ? t("Saved", "Đã lưu") : saving === "error" ? t("Save failed, will retry", "Lưu lỗi, sẽ thử lại") : ""}</span>
      </div>

      {section.items.map((it, i) => (
        <TakeItem
          key={`${section.id}-${i}`}
          n={i + 1}
          it={it}
          code={code}
          value={a[i] ?? null}
          onChange={(v) => setAnswer(section.id, i, v)}
          playsLeft={timed ? MAX_PLAYS - (plays[`${section.id}-${i}`] ?? 0) : null}
          onPlay={() => setPlays((p) => ({ ...p, [`${section.id}-${i}`]: (p[`${section.id}-${i}`] ?? 0) + 1 }))}
        />
      ))}

      <div className="flex flex-wrap justify-end gap-2">
        {sec + 1 < att.paper.sections.length ? (
          <button className="c-btn c-btn-primary" onClick={() => (timed && !confirm(t("Move on? You can't come back to this section.", "Sang phần sau? Sẽ không quay lại phần này được.")) ? null : nextSection())}>
            {t("Next section", "Phần tiếp theo")} <ChevronRight size={16} />
          </button>
        ) : (
          <button
            className="c-btn c-btn-primary"
            disabled={submitting}
            onClick={() => {
              const blank = att.paper.sections.reduce((n, s) => n + s.items.filter((_, i) => !(answers[s.id]?.[i])).length, 0);
              if (blank && !confirm(t(`${blank} unanswered questions will score 0. Submit?`, `${blank} câu chưa trả lời sẽ tính 0 điểm. Nộp bài?`))) return;
              nextSection();
            }}
          >
            {submitting ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {t("Submit", "Nộp bài")}
          </button>
        )}
      </div>
    </div>
  );
}

function ListenButton({ script, code, playsLeft, onPlay }: { script: string; code: string; playsLeft: number | null; onPlay: () => void }) {
  const { t } = useLanguage();
  const disabled = playsLeft !== null && playsLeft <= 0;
  return (
    <button
      type="button"
      className="c-btn c-btn-secondary"
      disabled={disabled}
      onClick={() => {
        onPlay();
        // Hội thoại "A：… B：…": bỏ nhãn người nói cho máy đọc tự nhiên hơn.
        speak(script.replace(/(^|\n)\s*[A-Za-z男女甲乙가나]\s*[：:]/g, "$1"), code, 0.9);
      }}
    >
      <Volume2 size={16} /> {t("Play", "Nghe")}{playsLeft !== null ? ` (${Math.max(0, playsLeft)})` : ""}
    </button>
  );
}

function TakeItem({
  n, it, code, value, onChange, playsLeft, onPlay,
}: { n: number; it: ExamItem; code: string; value: string | null; onChange: (v: string | null) => void; playsLeft: number | null; onPlay: () => void }) {
  const { t } = useLanguage();
  const lang = langAttr(code);
  // Xếp câu: các mảnh đã chọn theo thứ tự, ghép lại thành đáp án.
  const [order, setOrder] = useState<number[]>([]);
  const pieces = useMemo(() => it.options.map((o, i) => ({ o, i })), [it.options]);
  const pick = (i: number) => {
    const next = [...order, i];
    setOrder(next);
    onChange(next.map((k) => it.options[k]).join(code === "ko" ? " " : ""));
  };
  return (
    <div className="c-card p-5 space-y-3">
      <div className="flex items-start gap-3">
        <span className="c-chip c-chip-outline shrink-0">{n}</span>
        <div className="space-y-3 flex-1 min-w-0" lang={lang} style={CJK_FONT}>
          {it.script && <ListenButton script={it.script} code={code} playsLeft={playsLeft} onPlay={onPlay} />}
          {it.passage && <p className="rounded-xl bg-[var(--color-surface-2)] p-3 leading-relaxed whitespace-pre-line">{it.passage}</p>}
          <p className="text-lg">{it.prompt}</p>
        </div>
      </div>
      {it.kind === "choice" && (
        <div className="grid gap-2">
          {it.options.map((o, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onChange(o)}
              lang={lang}
              style={CJK_FONT}
              className={`c-btn ${value === o ? "c-btn-primary" : "c-btn-secondary"} justify-start text-left h-auto py-2.5`}
            >
              <span className="c-kbd">{i + 1}</span> {o}
            </button>
          ))}
        </div>
      )}
      {it.kind === "order" && (
        <div className="space-y-2">
          <p className="min-h-[2.75rem] rounded-xl border border-dashed border-[var(--color-border)] px-3 py-2 text-lg" lang={lang} style={CJK_FONT}>
            {value || <span className="c-help">{t("Tap the pieces in order", "Chạm các mảnh theo đúng thứ tự")}</span>}
          </p>
          <div className="flex flex-wrap gap-2">
            {pieces.map(({ o, i }) => (
              <button key={i} type="button" disabled={order.includes(i)} onClick={() => pick(i)} className="c-btn c-btn-secondary c-btn-sm" lang={lang} style={CJK_FONT}>{o}</button>
            ))}
            {order.length > 0 && (
              <button type="button" className="c-btn c-btn-tertiary c-btn-sm" onClick={() => { setOrder([]); onChange(null); }}>
                <Undo2 size={14} /> {t("Reset", "Xếp lại")}
              </button>
            )}
          </div>
        </div>
      )}
      {it.kind === "fill" && imeCodeOf(code) && (
        <PinyinInput
          code={imeCodeOf(code)!}
          className="c-input w-full text-lg"
          lang={lang}
          value={value ?? ""}
          onChange={(v) => onChange(v || null)}
          placeholder={t("Type your answer", "Gõ câu trả lời")}
        />
      )}
      {it.kind === "fill" && !imeCodeOf(code) && (
        <input
          className="c-input w-full text-lg"
          lang={lang}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value || null)}
          autoComplete="off"
          spellCheck={false}
          aria-label={t("Your answer", "Câu trả lời")}
          placeholder={t("Type your answer", "Gõ câu trả lời")}
        />
      )}
    </div>
  );
}

function ReviewItem({ n, it, ans, code }: { n: number; it: ExamItem; ans: string | null; code: string }) {
  const { t } = useLanguage();
  const ok = itemCorrect(it, ans);
  const lang = langAttr(code);
  return (
    <div className="c-card p-5 space-y-2">
      <div className="flex items-start gap-3">
        <span className={`c-chip ${ok ? "c-chip-success" : "c-chip-error"} shrink-0`}>{ok ? <Check size={12} /> : <X size={12} />} {n}</span>
        <div className="space-y-2 min-w-0" lang={lang} style={CJK_FONT}>
          {it.script && (
            <p className="rounded-xl bg-[var(--color-surface-2)] p-3 whitespace-pre-line text-sm">
              <button type="button" className="c-btn c-btn-tertiary c-btn-icon mr-1" onClick={() => speak(it.script!, code, 0.9)} aria-label="Play"><Volume2 size={14} /></button>
              {it.script}
            </p>
          )}
          {it.passage && <p className="rounded-xl bg-[var(--color-surface-2)] p-3 text-sm whitespace-pre-line">{it.passage}</p>}
          <p>{it.prompt}</p>
          <p className="text-sm"><span className="c-help">{t("Your answer:", "Bạn chọn:")}</span> {ans ?? "—"}</p>
          {!ok && <p className="text-sm"><span className="c-help">{t("Answer:", "Đáp án:")}</span> <b>{it.answer}</b></p>}
        </div>
      </div>
      {it.explanation && <p className="c-help pl-12">{it.explanation}</p>}
    </div>
  );
}
