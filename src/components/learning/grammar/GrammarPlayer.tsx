"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, AlertCircle, RotateCcw } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import {
  drillSet, reviewSet, reviewVerdict, nextPoint, HINT_SET_SIZE, RUNG_HINT_PCT,
  type GrammarCourse,
} from "@/lib/grammar/course";
import { loadCourse, buildPart, missingParts, postProgress, type CourseEnvelope, type Part, type ProgressReply } from "./api";
import GuidedSession, { type GuidedSummary } from "./GuidedSession";
import DrillSession, { type DrillEntry, type DrillResult } from "./DrillSession";
import Summary, { type SummaryAction } from "./Summary";
import { grammarPaths, useGrammarHub, rungOfPoint } from "./useGrammarHub";

export type PlayerMode = "guided" | "hint" | "hard" | "review";

/** Câu báo bậc sau khi gửi kết quả — giống "Bạn đã nắm điểm ngữ pháp này." của AIO. */
export function useRungMessage() {
  const { t } = useLanguage();
  return (reply: ProgressReply | null | undefined) => {
    if (!reply) return t("Couldn't save the result — check your connection.", "Chưa lưu được kết quả — kiểm tra kết nối mạng.");
    if (reply.rungAfter >= 3 && reply.rungBefore < 3) return t("You've mastered this grammar point.", "Bạn đã thuần thục điểm ngữ pháp này.");
    if (reply.rungAfter >= 2 && reply.rungBefore < 2) return t("You've got this grammar point.", "Bạn đã nắm điểm ngữ pháp này.");
    if (reply.rungAfter >= 3) return t("Mastered — keep it fresh with a review now and then.", "Đã thuần thục — thỉnh thoảng ôn để giữ.");
    const goal =
      reply.rungAfter === 0
        ? t("finish the guided lesson", "học xong bài hướng dẫn")
        : reply.rungAfter === 1
          ? t(`score ${RUNG_HINT_PCT}% on the ${HINT_SET_SIZE}-question set with hints`, `đạt ${RUNG_HINT_PCT}% bộ ${HINT_SET_SIZE} câu có gợi ý`)
          : t("score 90% on the 20-question set without hints", "đạt 90% bộ 20 câu không gợi ý");
    return t(`Next step: ${goal}.`, `Bước tiếp theo: ${goal}.`);
  };
}

/** Soạn lần lượt các phần còn thiếu của khoá bài; báo đang soạn phần nào. */
export function useEnsureCourse(langCode: string, pointId: string, needSets: boolean) {
  const [env, setEnv] = useState<CourseEnvelope | null>(null);
  const [building, setBuilding] = useState<Part | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let e = await loadCourse(langCode, pointId);
        if (cancelled) return;
        setEnv(e);
        for (const part of missingParts(e.course, needSets)) {
          setBuilding(part);
          const built = await buildPart(langCode, pointId, part);
          if (cancelled) return;
          e = { ...e, course: built.course, progress: built.progress };
          setEnv(e);
        }
        setBuilding(null);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setBuilding(null);
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [langCode, pointId, needSets, attempt]);

  const ready = Boolean(env?.course && missingParts(env.course, needSets).length === 0 && !building);
  return { env, building, error, ready, retry: () => { setError(null); setAttempt((n) => n + 1); } };
}

export function BuildingState({ building, error, onRetry }: { building: Part | null; error: string | null; onRetry: () => void }) {
  const { t } = useLanguage();
  if (error) {
    return (
      <div className="c-card p-6 space-y-3">
        <div className="c-alert c-alert-error">
          <AlertCircle size={18} className="icon" />
          <p>{error}</p>
        </div>
        <button className="c-btn c-btn-secondary" onClick={onRetry}><RotateCcw size={15} /> {t("Try again", "Thử lại")}</button>
      </div>
    );
  }
  const label =
    building === "lesson" ? t("Writing the rules and worked examples…", "Đang soạn quy tắc và ví dụ làm mẫu…")
    : building === "items" ? t("Writing the practice questions…", "Đang soạn câu luyện trong bài…")
    : building === "sets" ? t("Writing the two practice sets…", "Đang soạn hai bộ luyện…")
    : t("Loading…", "Đang tải…");
  return (
    <div className="c-card p-6 flex items-center gap-3">
      <Loader2 size={18} className="animate-spin" />
      <div>
        <p>{label}</p>
        {building && <p className="c-help">{t("The first time takes about 10–30 seconds; after that the lesson opens instantly.", "Lần đầu mất khoảng 10–30 giây; từ lần sau bài mở ngay.")}</p>}
      </div>
    </div>
  );
}

/** Màn học của MỘT điểm: bài hướng dẫn, bộ có gợi ý, bộ không gợi ý, ôn tập. */
export default function GrammarPlayer({
  languageId,
  langCode,
  pointId,
  mode,
  restart,
}: {
  languageId: string;
  langCode: string;
  pointId: string;
  mode: PlayerMode;
  restart: boolean;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const paths = grammarPaths(languageId);
  const rungMessage = useRungMessage();
  const { env, building, error, ready, retry } = useEnsureCourse(langCode, pointId, mode === "hint" || mode === "hard");
  const hub = useGrammarHub(langCode, languageId);

  const [round, setRound] = useState(0);
  const [seed0] = useState(() => Date.now());
  const [result, setResult] = useState<
    | null
    | { kind: "guided"; s: GuidedSummary; reply: ProgressReply | null }
    | { kind: "drill"; r: DrillResult; reply: ProgressReply | null }
  >(null);

  const course = env?.course ?? null;
  const cardOf = useCallback((c: GrammarCourse, id: string) => c.cards.find((x) => x.id === id), []);
  const entries: DrillEntry[] = useMemo(() => {
    if (!course || mode === "guided") return [];
    const seed = seed0 + round * 7919;
    const items =
      mode === "review" ? reviewSet(course, env?.weakItems ?? [], HINT_SET_SIZE, seed) : drillSet(course, mode, seed);
    return items.map((item) => ({ item, card: cardOf(course, item.cardId), pointId }));
    // round đổi = bộ mới / làm lại
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course, mode, round, pointId, seed0]);

  const next = hub.data ? nextPoint(hub.data.order, pointId, (id) => (id === pointId ? 2 : rungOfPoint(hub.data, id))) : null;
  const nextTitle = next ? hub.points.get(next)?.title : null;
  const docHref = env ? paths.topic(env.point.groupId, pointId) : paths.hub();

  if (!ready || !course || !env) {
    return <BuildingState building={building} error={error} onRetry={retry} />;
  }

  // ── Kết quả ───────────────────────────────────────────────────────────────
  if (result?.kind === "guided") {
    const { s, reply } = result;
    const firstPct = s.itemsDone ? Math.round((s.firstTry / s.itemsDone) * 100) : 0;
    const good = (s.exitPct ?? 0) >= 80 && s.exitTries === 0 && firstPct >= 80;
    return (
      <Summary
        title={t("Guided lesson finished", "Xong bài hướng dẫn")}
        good={good}
        stats={[
          ...(s.exitPct !== null ? [{ label: s.exitTries ? t(`Check (try ${s.exitTries + 1})`, `Kiểm tra lần ${s.exitTries + 1}`) : t("Check", "Kiểm tra"), value: `${s.exitPct}%` }] : []),
          { label: t("Right first time", "Đúng ngay"), value: `${s.firstTry}/${s.itemsDone}` },
        ]}
        notes={[
          s.exitTries > 0
            ? t(`You passed the final check on try ${s.exitTries + 1}. Practise more to make it stick.`, `Bạn đạt kiểm tra cuối ở lần ${s.exitTries + 1}. Luyện thêm để nhớ chắc hơn.`)
            : firstPct < 80
              ? t("You passed the final check, but many questions weren't right first time. Practise more to make it stick.", "Bạn qua kiểm tra cuối, nhưng nhiều câu trong bài chưa đúng ngay. Luyện thêm để nhớ chắc hơn.")
              : "",
          rungMessage(reply),
        ]}
        actions={[
          { label: t(`Practise ${HINT_SET_SIZE} questions`, `Luyện ${HINT_SET_SIZE} câu`), href: paths.learn(pointId, "hint"), primary: true },
          { label: t("Start over", "Học lại từ đầu"), href: paths.learn(pointId, "guided", true) },
          { label: t("Back to the point", "Về điểm ngữ pháp"), href: paths.point(pointId) },
        ]}
      />
    );
  }

  if (result?.kind === "drill") {
    const { r, reply } = result;
    const again = (): SummaryAction => ({ label: t(`Redo ${r.n} questions`, `Làm lại ${r.n} câu`), onClick: () => { setResult(null); setRound((n) => n + 1); } });
    const actions: SummaryAction[] =
      mode === "hint"
        ? [{ label: t("Practise 20 questions without hints", "Luyện 20 câu không gợi ý"), href: paths.learn(pointId, "hard"), primary: true }, again()]
        : mode === "hard"
          ? [
              next
                ? { label: t(`Next grammar point: ${nextTitle ?? ""}`, `Học ngữ pháp tiếp theo: ${nextTitle ?? ""}`), href: paths.point(next), primary: true }
                : { label: t("Back to the list", "Về danh sách"), href: paths.hub(), primary: true },
              again(),
            ]
          : [
              { label: t("Back to the point", "Về điểm ngữ pháp"), href: paths.point(pointId), primary: true },
              { label: t("New set", "Bộ mới"), onClick: () => { setResult(null); setRound((n) => n + 1); } },
            ];
    const verdict = reviewVerdict(r.pct);
    return (
      <Summary
        title={mode === "review" ? t("Review finished", "Xong lượt ôn") : t(`Finished the ${r.n}-question set`, `Xong bộ ${r.n} câu`)}
        good={r.pct >= 80}
        stats={[
          { label: t("Accuracy", "Chính xác"), value: `${r.pct}%` },
          { label: t("Right first time", "Đúng ngay"), value: `${r.firstTry}/${r.n}` },
          { label: t("Time", "Thời gian"), value: `${Math.floor(r.seconds / 60)}:${String(r.seconds % 60).padStart(2, "0")}` },
        ]}
        notes={[
          mode === "review"
            ? verdict === "good" ? t("Still remembered well.", "Vẫn nhớ tốt.") : verdict === "weak" ? t("Practise the weak question types again.", "Nên luyện lại dạng yếu.") : t("Better to redo the guided lesson.", "Nên học lại bài hướng dẫn.")
            : "",
          rungMessage(reply),
        ]}
        wrong={r.wrong}
        actions={actions}
      />
    );
  }

  // ── Đang học ──────────────────────────────────────────────────────────────
  if (mode === "guided") {
    return (
      <GuidedSession
        course={course}
        langCode={langCode}
        pointId={pointId}
        saved={env.guidedState}
        restart={restart}
        again={env.progress.guidedDone}
        docHref={docHref}
        onLeave={() => router.push(paths.point(pointId))}
        onFinish={async (s) => {
          const reply = await postProgress(langCode, pointId, { type: "guided-done", pct: s.exitPct ?? 100 });
          setResult({ kind: "guided", s, reply });
        }}
      />
    );
  }

  if (!entries.length) {
    return (
      <div className="c-card p-6 space-y-3">
        <p>{t("This set has no questions yet.", "Bộ này chưa có câu nào.")}</p>
        <button className="c-btn c-btn-secondary" onClick={() => router.push(paths.point(pointId))}>{t("Back", "Quay lại")}</button>
      </div>
    );
  }

  return (
    <DrillSession
      key={round}
      entries={entries}
      langCode={langCode}
      hints={mode === "hint"}
      onExit={() => router.push(paths.point(pointId))}
      onPartial={(p) => {
        const items = p[pointId] ?? [];
        if (items.length) void postProgress(langCode, pointId, { type: "set-done", set: mode, pct: 0, partial: true, items });
      }}
      onFinish={async (r) => {
        const reply = await postProgress(langCode, pointId, { type: "set-done", set: mode, pct: r.pct, partial: false, items: r.byPoint[pointId] ?? [] });
        setResult({ kind: "drill", r, reply });
      }}
    />
  );
}
