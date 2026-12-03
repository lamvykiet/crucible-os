"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, AlertCircle, BookOpen, Check, Lock, PlayCircle, RotateCcw, ArrowRight, Award } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { nextPoint, HINT_SET_SIZE, HARD_SET_SIZE, RUNG_HARD_PCT } from "@/lib/grammar/course";
import { loadCourse, postProgress, type CourseEnvelope } from "./api";
import { grammarPaths, useGrammarHub, rungOfPoint } from "./useGrammarHub";
import { RungMeter, useLevelName, useRungName } from "./ui";

/**
 * Trang một điểm ngữ pháp — thang 3 bậc, bài hướng dẫn, hai bộ luyện, ôn tập.
 *
 * Bộ luyện khoá tới khi xong bài hướng dẫn (hoặc tự đánh dấu "Đã biết"); bộ
 * không gợi ý mở sau khi làm bộ có gợi ý một lần, điểm bao nhiêu cũng được.
 * "Học ngữ pháp tiếp theo" hiện khi đã làm cả hai bộ — không bắt phải đạt.
 */
export default function GrammarPoint({ languageId, langCode, pointId }: { languageId: string; langCode: string; pointId: string }) {
  const { t } = useLanguage();
  const levelName = useLevelName();
  const rungName = useRungName();
  const paths = grammarPaths(languageId);
  const [env, setEnv] = useState<CourseEnvelope | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const hub = useGrammarHub(langCode, languageId, reload);

  useEffect(() => {
    const controller = new AbortController();
    loadCourse(langCode, pointId, controller.signal)
      .then((e) => {
        setEnv(e);
        setError(null);
      })
      .catch((e) => e.name !== "AbortError" && setError(e.message));
    return () => controller.abort();
  }, [langCode, pointId, reload]);

  if (error) {
    return (
      <div className="c-alert c-alert-error">
        <AlertCircle size={18} className="icon" />
        <p>{error}</p>
      </div>
    );
  }
  if (!env) {
    return <div className="flex items-center gap-2 c-help"><Loader2 size={16} className="animate-spin" /> {t("Loading…", "Đang tải…")}</div>;
  }

  const p = env.progress;
  const known = p.known;
  const rung = p.rung;
  const G = p.guidedDone || known;
  const course = env.course;
  const sample = course?.sample || hub.data?.samples[pointId] || "";
  const pending = false;
  const eligible = (p.hintBest !== null && (p.hardBest !== null || pending)) || known;
  const next = hub.data ? nextPoint(hub.data.order, pointId, (id) => (id === pointId ? 2 : rungOfPoint(hub.data, id))) : null;
  const nextTitle = next ? hub.points.get(next)?.title : null;
  const poolSize = course?.items.length ?? 0;

  // Nút chính ở đầu trang.
  const cta = !G || p.inProgress
    ? { label: p.inProgress ? t("Continue the lesson", "Tiếp tục học") : t("Start learning", "Bắt đầu học"), href: paths.learn(pointId, "guided") }
    : eligible && next
      ? { label: t("Next grammar point", "Học ngữ pháp tiếp theo"), href: paths.point(next) }
      : p.hintBest === null
        ? { label: t(`Practise ${HINT_SET_SIZE} questions`, `Luyện ${HINT_SET_SIZE} câu`), href: paths.learn(pointId, "hint") }
        : { label: t(`Practise ${HARD_SET_SIZE} questions`, `Luyện ${HARD_SET_SIZE} câu`), href: paths.learn(pointId, "hard") };

  const toggleKnown = async () => {
    setBusy(true);
    await postProgress(langCode, pointId, { type: "known", on: !known });
    setBusy(false);
    setReload((n) => n + 1);
  };

  const days = p.lastReviewAt ? Math.floor((now - Date.parse(p.lastReviewAt)) / 86_400_000) : null;
  const step2Pct = p.hintBest !== null && (p.hintBest >= 80 || (p.hardBest ?? 0) < 80) ? { pct: p.hintBest, full: false } : p.hardBest !== null ? { pct: p.hardBest, full: true } : null;

  const steps = [
    {
      n: 1,
      name: rungName(1),
      state: rung >= 1 ? "done" : "next",
      text: known ? t("Known from before", "Đã biết từ trước") : p.guidedDone ? t(`Final check ${p.guidedPct ?? 0}%`, `Kiểm tra cuối ${p.guidedPct ?? 0}%`) : t("Finish the guided lesson", "Học xong bài hướng dẫn"),
    },
    {
      n: 2,
      name: rungName(2),
      state: rung >= 2 ? "done" : rung === 1 ? "next" : "todo",
      text: rung >= 2 && step2Pct
        ? step2Pct.full ? t(`Full check ${step2Pct.pct}%`, `Kiểm tra đầy đủ ${step2Pct.pct}%`) : t(`Short check ${step2Pct.pct}%`, `Kiểm tra ngắn ${step2Pct.pct}%`)
        : t(`Pass the short check (${HINT_SET_SIZE} questions, with hints)`, `Hoàn thành bài kiểm tra ngắn (${HINT_SET_SIZE} câu, có gợi ý)`),
    },
    {
      n: 3,
      name: rungName(3),
      state: rung >= 3 ? "done" : rung === 2 ? "next" : "todo",
      text: rung >= 3
        ? t("Mastered", "Đã thuần thục")
        : p.hardBest === null
          ? t(`Pass the full check (${HARD_SET_SIZE} questions, no hints)`, `Hoàn thành bài kiểm tra đầy đủ (${HARD_SET_SIZE} câu, không gợi ý)`)
          : t(`${HARD_SET_SIZE} questions without hints: reach ${RUNG_HARD_PCT}% (now ${p.hardBest}%)`, `Bộ ${HARD_SET_SIZE} câu không gợi ý: đạt ${RUNG_HARD_PCT}% (hiện ${p.hardBest}%)`),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Đầu trang */}
      <section className="c-card p-6 md:p-8 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="c-chip c-chip-outline">{env.point.level}{levelName(env.point.level) ? ` · ${levelName(env.point.level)}` : ""}</span>
          <span className="inline-flex items-center gap-2 c-help">
            <RungMeter rung={rung} open={p.inProgress && rung === 0} />
            {rungName(rung, known)} · {t(`level ${rung}/3`, `bậc ${rung}/3`)}
          </span>
          {p.needsRelearn && <span className="c-chip c-chip-warning">{t("Relearn", "Nên học lại")}</span>}
        </div>
        <h1 className="c-h2">{env.point.title}</h1>
        {sample && <p className="text-lg text-[var(--color-text-muted)]">{sample}</p>}
        <p className="c-help">{env.point.familyTitle} · {env.point.groupTitle}</p>
        <div className="flex flex-wrap gap-2">
          <Link href={cta.href} className="c-btn c-btn-primary"><PlayCircle size={16} /> {cta.label}</Link>
          <Link href={paths.topic(env.point.groupId, pointId)} className="c-btn c-btn-secondary"><BookOpen size={16} /> {t("Read the notes", "Đọc tài liệu")}</Link>
        </div>
      </section>

      {/* Thang 3 bậc */}
      <section className="c-card p-6 space-y-3">
        <p className="c-card-kicker">{t("Progress", "Tiến độ")}</p>
        <ol className="grid gap-2 sm:grid-cols-3">
          {steps.map((s) => (
            <li key={s.n} className={`rounded-xl p-4 space-y-1 ${s.state === "next" ? "bg-[var(--color-surface-2)]" : ""}`} style={s.state === "done" ? undefined : undefined}>
              <p className="flex items-center gap-1.5 font-semibold">
                {s.state === "done" ? <Check size={16} className="text-[var(--color-success)]" /> : <span className="c-stat-label tabular-nums">{s.n}</span>}
                {s.name}
              </p>
              <p className="c-help">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Bài hướng dẫn */}
      <section className="c-card p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="c-card-kicker">{t("Guided lesson", "Bài hướng dẫn")}</p>
            <p className="c-help">
              {p.inProgress
                ? p.inExit ? t("Final check left", "Còn kiểm tra cuối bài") : t("In progress", "Đang học")
                : p.guidedDone ? t(`Done · ${p.guidedPct ?? 0}%`, `Đã xong · ${p.guidedPct ?? 0}%`)
                : known ? t("Known from before", "Đã biết từ trước")
                : t("Not started", "Chưa học")}
            </p>
          </div>
          <Link
            href={paths.learn(pointId, "guided", p.guidedDone && !p.inProgress)}
            className={`c-btn ${p.guidedDone && !p.inProgress ? "c-btn-secondary" : "c-btn-primary"}`}
          >
            {p.inProgress ? t("Continue", "Tiếp tục học") : p.guidedDone ? t("Study again", "Học lại") : t("Start", "Bắt đầu học")}
          </Link>
        </div>
        <p className="c-help">{t("Rules with worked examples, a few questions after each rule, then a 5-question final check (4/5 to pass).", "Quy tắc kèm làm mẫu, vài câu sau mỗi quy tắc, rồi kiểm tra cuối 5 câu (đúng 4/5 là qua).")}</p>
      </section>

      {/* Luyện tập */}
      <section className="c-card p-6 space-y-3">
        <div>
          <p className="c-card-kicker">{t("Practice", "Luyện tập")}</p>
          {poolSize > 0 && <p className="c-help">{t(`${poolSize} questions in the bank · ${p.weakCount} often missed`, `Kho ${poolSize} câu · ${p.weakCount} câu hay sai`)}</p>}
        </div>
        {!G ? (
          <button className="c-btn c-btn-secondary" disabled><Lock size={15} /> {t("Finish the guided lesson first", "Cần hoàn thành bài hướng dẫn")}</button>
        ) : (
          <div className="grid gap-2 sm:grid-cols-3">
            <Link href={paths.learn(pointId, "hint")} className={`c-card p-4 space-y-1 ${!eligible && p.hintBest === null ? "ring-2 ring-[var(--acc)]" : ""}`}>
              <p className="font-semibold">{t(`Practise ${HINT_SET_SIZE} questions`, `Luyện ${HINT_SET_SIZE} câu`)}</p>
              <p className="c-help">{t("With hints", "Có gợi ý")}{p.hintBest !== null ? t(` · best ${p.hintBest}%`, ` · tốt nhất ${p.hintBest}%`) : ""}</p>
              <p className="c-help">{p.hintBest === null ? t("Start", "Bắt đầu") : t("Practise again", "Luyện lại")}</p>
            </Link>
            {p.hintBest === null && p.hardBest === null && !known ? (
              <div className="c-card p-4 space-y-1 opacity-60">
                <p className="font-semibold flex items-center gap-1.5"><Lock size={14} /> {t(`${HARD_SET_SIZE} questions`, `${HARD_SET_SIZE} câu`)}</p>
                <p className="c-help">{t("Locked — do the set with hints once", "Chưa mở khoá — làm bộ có gợi ý một lần")}</p>
              </div>
            ) : (
              <Link href={paths.learn(pointId, "hard")} className={`c-card p-4 space-y-1 ${!eligible ? "ring-2 ring-[var(--acc)]" : ""}`}>
                <p className="font-semibold">{t(`Practise ${HARD_SET_SIZE} questions`, `Luyện ${HARD_SET_SIZE} câu`)}</p>
                <p className="c-help">{t("No hints", "Không gợi ý")}{p.hardBest !== null ? t(` · best ${p.hardBest}%`, ` · tốt nhất ${p.hardBest}%`) : ""}</p>
                <p className="c-help">{p.hardBest === null ? t("Start", "Bắt đầu") : t("Practise again", "Luyện lại")}</p>
              </Link>
            )}
            {eligible && next && (
              <Link href={paths.point(next)} className="c-card p-4 space-y-1 ring-2 ring-[var(--acc)]">
                <p className="font-semibold flex items-center gap-1.5">{t("Next grammar point", "Học ngữ pháp tiếp theo")} <ArrowRight size={14} /></p>
                <p className="c-help">{nextTitle}</p>
              </Link>
            )}
          </div>
        )}
      </section>

      {/* Ôn tập */}
      {rung >= 1 && (
        <section className="c-card p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="c-card-kicker">{t("Forgetting a little? Review now!", "Đã hơi quên? Ôn tập ngay!")}</p>
              <p className="c-help">
                {days === null
                  ? t("Not reviewed yet", "Chưa ôn lần nào")
                  : t(`Last review ${days === 0 ? "today" : `${days} days ago`} · ${p.lastReviewPct ?? 0}%`, `Ôn lần cuối ${days === 0 ? "hôm nay" : `${days} ngày trước`} · ${p.lastReviewPct ?? 0}%`)}
              </p>
            </div>
            <Link href={paths.learn(pointId, "review")} className="c-btn c-btn-secondary">
              <RotateCcw size={15} /> {t(`Review ${HINT_SET_SIZE} questions, no hints`, `Ôn lại ${HINT_SET_SIZE} câu không gợi ý`)}
            </Link>
          </div>
        </section>
      )}

      {/* Đã biết từ trước */}
      <section className="flex flex-wrap items-center gap-3">
        <button onClick={toggleKnown} disabled={busy} className="c-btn c-btn-tertiary c-btn-sm">
          <Award size={14} /> {known ? t("Unmark “already known”", "Bỏ đánh dấu “đã biết”") : t("I already know this", "Tôi đã biết điểm này")}
        </button>
        <span className="c-help">{t("Marking it known counts it as mastered and unlocks the practice sets.", "Đánh dấu đã biết thì điểm này tính là thuần thục và mở luôn bộ luyện.")}</span>
      </section>
    </div>
  );
}
