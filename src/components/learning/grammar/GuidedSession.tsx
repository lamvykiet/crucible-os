"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, PauseCircle, BookOpen, RotateCcw } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import {
  guidedSequence, startGuided, resumeGuided, currentStep, afterRead, afterItem, guidedProgress,
  isRuleCard, EXIT_SIZE, EXIT_TRIES_PER_DAY,
  type GrammarCourse, type GuidedState, type Step, type ItemResult,
} from "@/lib/grammar/course";
import { beaconProgress, postProgress, todayVN } from "./api";
import ItemCard from "./ItemCard";
import { TeachCard, WorkedCard, Sheet, DiffLine, useCardKicker } from "./ui";

export interface GuidedSummary {
  exitPct: number | null;
  exitTries: number;
  itemsDone: number;
  firstTry: number;
  passed: string[];
  weak: string[];
}

type Seen =
  | { t: "card"; id: string }
  | { t: "worked"; id: string }
  | { t: "item"; id: string; typed: string; ok: boolean };

const SAVE_EVERY_MS = 15_000;

/**
 * Một bài hướng dẫn: thẻ quy tắc → làm mẫu → chọn → điền → viết, chữa khi sai,
 * kiểm tra cuối 5 câu. Dùng cho trang một điểm và cho từng chương của bài A→Z.
 *
 * Chỗ đang học gửi lên máy chủ thưa thôi (≤ 1 lần/15 giây) và gửi ngay khi rời
 * trang, nên vào lại là tiếp đúng thẻ đang dở.
 */
export default function GuidedSession({
  course,
  langCode,
  pointId,
  saved,
  restart,
  again,
  docHref,
  stagePrefix,
  onFinish,
  onLeave,
}: {
  course: GrammarCourse;
  langCode: string;
  pointId: string;
  saved: GuidedState | null;
  restart: boolean;
  /** Bài này đã xong từ trước — đang học lại. */
  again: boolean;
  docHref: string;
  stagePrefix?: string;
  onFinish: (s: GuidedSummary) => void;
  onLeave: () => void;
}) {
  const { t } = useLanguage();
  const kicker = useCardKicker();
  const seq = useMemo(() => guidedSequence(course), [course]);
  const today = todayVN();

  const [state, setState] = useState<GuidedState>(() => (!restart && resumeGuided(course, saved, today)) || startGuided(course));
  // Thẻ đã đọc trước chỗ dở, để "Bài trước" lùi lại được ngay cả khi vừa vào lại.
  const [history, setHistory] = useState<Seen[]>(() =>
    seq.slice(0, state.pos).flatMap((s): Seen[] => (s.t === "card" || s.t === "worked" ? [{ t: s.t, id: s.id }] : []))
  );
  const [peek, setPeek] = useState<number | null>(null);
  const [workedReady, setWorkedReady] = useState(false);
  const [sheet, setSheet] = useState<string | null>(null);
  const [askLeave, setAskLeave] = useState(false);

  const finished = useRef(false);
  const dirty = useRef(false);
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  const save = useCallback(
    (beacon = false) => {
      if (!dirty.current || finished.current) return;
      dirty.current = false;
      const ev = { type: "guided-step" as const, state: latest.current, restart: again || restart };
      if (beacon) beaconProgress(langCode, pointId, ev);
      else void postProgress(langCode, pointId, ev);
    },
    [langCode, pointId, again, restart]
  );

  // Lưu thưa + lưu khi rời trang / ẩn tab / rời màn.
  useEffect(() => {
    const id = setInterval(() => save(), SAVE_EVERY_MS);
    const hide = () => document.visibilityState === "hidden" && save(true);
    const leave = () => save(true);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", leave);
      save(true);
    };
  }, [save]);

  // Học lại từ đầu: báo máy chủ bỏ chỗ dở cũ ngay.
  useEffect(() => {
    if (restart) {
      dirty.current = true;
      save();
    }
    // chỉ chạy lần đầu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (next: GuidedState) => {
    dirty.current = true;
    setState(next);
    if (next.phase === "done" && !finished.current) {
      finished.current = true;
      onFinish({
        exitPct: next.exitPct, exitTries: next.exitTries, itemsDone: next.itemsDone,
        firstTry: next.firstTry, passed: next.passed, weak: next.weak,
      });
    }
    if (next.phase === "stopped") save();
  };

  const step = currentStep(state, seq);
  const cardById = (id: string) => course.cards.find((c) => c.id === id);
  const ruleCards = course.cards.filter(isRuleCard);
  const rules = course.cards.filter((c) => c.kind === "rule");
  const ruleNo = (id: string) => rules.findIndex((c) => c.id === id) + 1;

  const read = () => {
    if (!step || step.t === "item") return;
    setHistory((h) => [...h, { t: step.t, id: step.id }]);
    update(afterRead(course, state));
  };

  const answered = (st: Extract<Step, { t: "item" }>, r: ItemResult & { typed: string }) => {
    setHistory((h) => [...h, { t: "item", id: st.id, typed: r.typed, ok: r.correct }]);
    update(afterItem(course, state, st, r, today));
  };

  // Enter ở thẻ đọc = Tiếp tục.
  useEffect(() => {
    if (!step || step.t === "item" || peek !== null) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key !== "Enter" || (el && ["INPUT", "TEXTAREA", "BUTTON", "A"].includes(el.tagName))) return;
      if (step.t === "worked" && !workedReady) return;
      e.preventDefault();
      read();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ── Nhãn chặng và dải chặng ───────────────────────────────────────────────
  const curCardId = (() => {
    if (state.phase === "exit") return "exit";
    for (let i = Math.min(state.pos, seq.length - 1); i >= 0; i--) {
      const s = seq[i];
      if (s.t === "card") return s.id;
    }
    return null;
  })();
  const stageLabel = (() => {
    if (state.phase === "exit") {
      const k = state.exit.filter((e) => e.ok !== null).length + 1;
      return t(`Final check ${Math.min(k, EXIT_SIZE)}/${EXIT_SIZE}`, `Kiểm tra cuối ${Math.min(k, EXIT_SIZE)}/${EXIT_SIZE}`);
    }
    const c = curCardId ? cardById(curCardId) : null;
    if (!c) return t("Lesson", "Bài học");
    return kicker(c, c.kind === "rule" ? ruleNo(c.id) : undefined, rules.length);
  })();
  const pct = Math.round(guidedProgress(course, state) * 100);

  const pills = [
    ...course.cards.filter((c) => c.kind !== "recap").map((c) => ({
      id: c.id,
      label: c.kind === "intro" ? t("Definition", "Định nghĩa") : c.kind === "mistake" ? t("Mistake", "Lỗi hay mắc") : t(`Rule ${ruleNo(c.id)}`, `Quy tắc ${ruleNo(c.id)}`),
      done: isRuleCard(c) ? state.passed.includes(c.id) || state.weak.includes(c.id) : seq.findIndex((s) => s.t === "card" && s.id === c.id) < state.pos,
      current: curCardId === c.id,
    })),
    { id: "exit", label: t("Final check", "Kiểm tra cuối"), done: state.exitPassed, current: state.phase === "exit" },
  ];

  // ── Màn dừng (trượt kiểm tra 3 lần trong ngày) ────────────────────────────
  if (state.phase === "stopped") {
    return (
      <section className="c-card p-6 md:p-8 space-y-4">
        <span className="c-chip c-chip-warning">{t("Stopped for today", "Hôm nay dừng ở đây")}</span>
        <h2 className="c-h3">{t("The final check didn't pass after three tries.", "Kiểm tra cuối chưa đạt sau ba lượt.")}</h2>
        <p className="c-help">
          {t("Your progress is kept. Come back tomorrow for a fresh check, or start the lesson over.", "Tiến độ giữ nguyên. Mai vào lại sẽ được kiểm tra lại, hoặc học lại từ đầu.")}
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="c-btn c-btn-primary" onClick={() => { setHistory([]); update(startGuided(course)); }}>
            <RotateCcw size={15} /> {t("Start over", "Làm lại từ đầu")}
          </button>
          <Link href={docHref} className="c-btn c-btn-secondary"><BookOpen size={15} /> {t("Read the notes", "Đọc tài liệu")}</Link>
          <button className="c-btn c-btn-tertiary" onClick={onLeave}>{t("Later", "Để sau")}</button>
        </div>
      </section>
    );
  }

  if (!step) return null;

  // Câu sai ở kiểm tra cuối vừa xong → báo trước khi vào vòng chữa.
  const exitJustFailed = state.phase === "blocks" && state.exitTries > 0 && !state.exitPassed && state.queue.length > 0 && state.queue.every((q) => q.t === "item" && q.role === "remedial") && history.at(-1)?.t === "item";

  const viewing = peek !== null ? history[peek] : null;

  return (
    <div className="space-y-4">
      {/* Đầu màn: lùi, tạm dừng, nhãn chặng, thanh tiến độ */}
      <div className="flex items-center gap-2">
        <button
          className="c-btn c-btn-secondary c-btn-sm c-btn-icon"
          onClick={() => setPeek((p) => (p === null ? (history.length ? history.length - 1 : null) : Math.max(0, p - 1)))}
          disabled={!history.length || peek === 0}
          aria-label={t("Previous", "Bài trước")}
        >
          <ChevronLeft size={16} />
        </button>
        <button className="c-btn c-btn-secondary c-btn-sm c-btn-icon" onClick={() => setAskLeave(true)} aria-label={t("Pause", "Để sau")}>
          <PauseCircle size={16} />
        </button>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="c-stat-label truncate">{stagePrefix ? `${stagePrefix} · ` : ""}{stageLabel}</span>
            <span className="c-stat-label tabular-nums">{pct}%</span>
          </div>
          <div className="c-progress"><span style={{ width: `${pct}%` }} /></div>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto hide-scrollbar" role="list" aria-label={t("Lesson stages", "Các chặng của bài")}>
        {pills.map((p) => (
          <button
            key={p.id}
            role="listitem"
            onClick={() => p.id !== "exit" && (p.done || p.current) && setSheet(p.id)}
            disabled={p.id === "exit" || !(p.done || p.current)}
            className={`c-chip flex-none ${p.current ? "c-chip-solid" : p.done ? "c-chip-success" : "c-chip-outline"}`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <section className="c-card p-6 md:p-8 min-h-[50vh]">
        {viewing ? (
          <div className="space-y-5">
            <span className="c-chip c-chip-outline">{t("Reviewing", "Đang xem lại")}</span>
            {viewing.t === "card" && cardById(viewing.id) && <TeachCard card={cardById(viewing.id)!} kicker={kicker(cardById(viewing.id)!)} langCode={langCode} />}
            {viewing.t === "worked" && (() => {
              const w = course.worked.find((x) => x.id === viewing.id);
              return w ? (
                <div className="space-y-2">
                  <p className="c-card-kicker">{w.instruction}</p>
                  <p>{w.source}</p>
                  <DiffLine from={w.source} to={w.target} />
                </div>
              ) : null;
            })()}
            {viewing.t === "item" && (() => {
              const it = course.items.find((x) => x.id === viewing.id);
              return it ? (
                <div className="space-y-2">
                  <p className="c-card-kicker">{it.instruction}</p>
                  <p>{it.source}</p>
                  <p className="c-help">{viewing.ok ? t("Answered correctly", "Chấm đúng") : t("Answered wrong", "Chấm sai")}</p>
                  {viewing.typed && <DiffLine from={viewing.typed} to={it.target} />}
                </div>
              ) : null;
            })()}
            <div className="flex gap-2">
              <button className="c-btn c-btn-secondary c-btn-sm" onClick={() => setPeek((p) => (p! > 0 ? p! - 1 : 0))} disabled={peek === 0}>
                <ChevronLeft size={14} /> {t("Earlier", "Trước nữa")}
              </button>
              <button className="c-btn c-btn-primary c-btn-sm" onClick={() => setPeek((p) => (p! + 1 < history.length ? p! + 1 : null))}>
                {t("Forward", "Tiến")} <ChevronRight size={14} />
              </button>
            </div>
          </div>
        ) : step.t === "card" ? (
          <div className="space-y-6">
            {(() => {
              const c = cardById(step.id)!;
              return <TeachCard card={c} kicker={kicker(c, c.kind === "rule" ? ruleNo(c.id) : undefined, rules.length)} langCode={langCode} />;
            })()}
            <button className="c-btn c-btn-primary" onClick={read}>
              {t("Continue", "Tiếp tục")} <span className="c-kbd">↵</span>
            </button>
          </div>
        ) : step.t === "worked" ? (
          <div className="space-y-6">
            {(() => {
              const w = course.worked.find((x) => x.id === step.id)!;
              const nextItem = seq.slice(state.pos + 1).find((s) => s.t === "item");
              const instr = nextItem ? course.items.find((i) => i.id === nextItem.id)?.instruction ?? "" : "";
              return <WorkedCard key={w.id} worked={w} ruleTitle={cardById(w.cardId)?.title ?? ""} nextInstruction={instr} onReady={setWorkedReady} />;
            })()}
            <button className="c-btn c-btn-primary" onClick={read}>
              {workedReady ? t("Continue", "Tiếp tục") : t("Skip ahead", "Xem nhanh")} <span className="c-kbd">↵</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {exitJustFailed && (
              <div className="c-alert c-alert-warning">
                <p>
                  {t(
                    `The final check needs at least 4/5. Review the weak rules, then take a new check. ${EXIT_TRIES_PER_DAY - state.exitTries} tries left today.`,
                    `Kiểm tra cuối cần đúng ít nhất 4/5 câu. Ôn lại quy tắc còn yếu rồi làm bài kiểm tra mới. Hôm nay còn ${EXIT_TRIES_PER_DAY - state.exitTries} lần.`
                  )}
                </p>
              </div>
            )}
            {step.role === "exit" && <p className="c-help">{t("Final check · one try, no hints", "Kiểm tra cuối · một lần, không gợi ý")}</p>}
            {(() => {
              const it = course.items.find((i) => i.id === step.id);
              if (!it) return null;
              return (
                <ItemCard
                  key={`${step.id}-${state.itemsDone}`}
                  item={it}
                  card={cardById(it.cardId)}
                  langCode={langCode}
                  hints={step.role !== "exit"}
                  oneShot={step.role === "exit"}
                  onDone={(r) => answered(step, r)}
                  onShowRule={step.role !== "exit" ? () => setSheet(it.cardId) : undefined}
                />
              );
            })()}
          </div>
        )}
      </section>

      <Sheet open={sheet !== null} onClose={() => setSheet(null)} label={t("Review the rule", "Xem lại quy tắc")}>
        {sheet && cardById(sheet) && (
          <div className="space-y-4">
            <TeachCard card={cardById(sheet)!} kicker={kicker(cardById(sheet)!, ruleNo(sheet) || undefined, rules.length)} langCode={langCode} />
            <div className="flex gap-2">
              <Link href={docHref} target="_blank" className="c-btn c-btn-tertiary c-btn-sm"><BookOpen size={14} /> {t("Read more in the notes", "Đọc kỹ trong tài liệu")}</Link>
              <button className="c-btn c-btn-secondary c-btn-sm" onClick={() => setSheet(null)}>{t("Close", "Đóng")}</button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={askLeave} onClose={() => setAskLeave(false)} label={t("Stop for now?", "Để sau?")}>
        <div className="space-y-4">
          <h2 className="c-h4">{t("Stop for now?", "Để sau?")}</h2>
          <p className="c-help">{t("Your place is saved at the current card. Come back and you'll continue right here.", "Tiến độ bài đã được lưu tới thẻ hiện tại. Vào lại sẽ tiếp đúng chỗ.")}</p>
          <div className="flex gap-2">
            <button className="c-btn c-btn-primary" onClick={() => setAskLeave(false)}>{t("Keep going", "Học tiếp")}</button>
            <button className="c-btn c-btn-secondary" onClick={() => { save(); onLeave(); }}>{t("Stop for now", "Để sau")}</button>
          </div>
        </div>
      </Sheet>

      {ruleCards.length === 0 && <p className="c-help">{t("This lesson has no rule cards.", "Bài này chưa có thẻ quy tắc.")}</p>}
    </div>
  );
}
