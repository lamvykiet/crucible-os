"use client";

import { useEffect, useRef, useState } from "react";
import { PauseCircle } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import type { CourseCard, CourseItem, ItemResult } from "@/lib/grammar/course";
import ItemCard from "./ItemCard";
import { TeachCard, Sheet, useCardKicker } from "./ui";

export interface DrillEntry {
  item: CourseItem;
  card?: CourseCard;
  pointId: string;
  pointTitle?: string;
}

export interface DrillResult {
  n: number;
  firstTry: number;
  pct: number;
  /** Kết quả lần đầu của từng câu, theo điểm ngữ pháp (ôn nhiều điểm). */
  byPoint: Record<string, { id: string; ok: boolean }[]>;
  wrong: { entry: DrillEntry; misses: number }[];
  seconds: number;
}

const MAX_REQUEUE = 5;

/**
 * Chạy một bộ câu (bộ có gợi ý, bộ không gợi ý, lượt ôn).
 *
 * Câu không đúng ngay lần đầu được đưa xuống cuối hỏi lại MỘT lần (tối đa 5 câu
 * mỗi bộ) — nhưng điểm chỉ tính lần gặp đầu. Rời giữa chừng thì gửi các câu đã
 * làm (partial) để máy chủ nhớ câu sai, không tính điểm bộ.
 */
export default function DrillSession({
  entries,
  langCode,
  hints,
  onFinish,
  onExit,
  onPartial,
}: {
  entries: DrillEntry[];
  langCode: string;
  hints: boolean;
  onFinish: (r: DrillResult) => void;
  /** Người học bấm rời màn. */
  onExit: () => void;
  /** Màn bị đóng khi bộ chưa xong: các câu đã làm lần đầu, để máy chủ nhớ câu sai. */
  onPartial: (partial: Record<string, { id: string; ok: boolean }[]>) => void;
}) {
  const { t } = useLanguage();
  const kicker = useCardKicker();
  const [queue, setQueue] = useState<{ k: number; idx: number; repeat: boolean }[]>(() => entries.map((_, i) => ({ k: i, idx: i, repeat: false })));
  const [pos, setPos] = useState(0);
  const [first, setFirst] = useState<Record<number, boolean>>({});
  const [misses, setMisses] = useState<Record<number, number>>({});
  const [requeued, setRequeued] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [askLeave, setAskLeave] = useState(false);
  const [started] = useState(() => Date.now());
  const done = useRef(false);

  const cur = queue[pos];
  const entry = cur ? entries[cur.idx] : null;
  const okCount = Object.values(first).filter(Boolean).length;
  const badCount = Object.values(first).filter((v) => !v).length;

  const partial = () => {
    const by: Record<string, { id: string; ok: boolean }[]> = {};
    for (const [i, ok] of Object.entries(first)) {
      const e = entries[Number(i)];
      (by[e.pointId] ??= []).push({ id: e.item.id, ok });
    }
    return by;
  };

  const answered = (r: ItemResult) => {
    if (!cur || !entry) return;
    const ok = r.correct && !r.revealed;
    const nextFirst = cur.repeat ? first : { ...first, [cur.idx]: ok };
    const nextMisses = ok ? misses : { ...misses, [cur.idx]: (misses[cur.idx] ?? 0) + 1 };
    let nextQueue = queue;
    let nextRequeued = requeued;
    if (!ok && !cur.repeat && requeued < MAX_REQUEUE) {
      nextQueue = [...queue, { k: queue.length, idx: cur.idx, repeat: true }];
      nextRequeued = requeued + 1;
    }
    setFirst(nextFirst);
    setMisses(nextMisses);
    setQueue(nextQueue);
    setRequeued(nextRequeued);
    if (pos + 1 >= nextQueue.length) {
      done.current = true;
      const n = entries.length;
      const firstTry = Object.values(nextFirst).filter(Boolean).length;
      const by: Record<string, { id: string; ok: boolean }[]> = {};
      for (const [i, v] of Object.entries(nextFirst)) {
        const e = entries[Number(i)];
        (by[e.pointId] ??= []).push({ id: e.item.id, ok: v });
      }
      onFinish({
        n,
        firstTry,
        pct: n ? Math.round((firstTry / n) * 100) : 0,
        byPoint: by,
        wrong: Object.entries(nextMisses)
          .map(([i, m]) => ({ entry: entries[Number(i)], misses: m }))
          .sort((a, b) => b.misses - a.misses),
        seconds: Math.round((Date.now() - started) / 1000),
      });
    } else {
      setPos(pos + 1);
    }
  };

  // Rời màn khi chưa xong: báo các câu đã làm.
  const leaveRef = useRef(onPartial);
  const partialRef = useRef(partial);
  useEffect(() => {
    leaveRef.current = onPartial;
    partialRef.current = partial;
  });
  useEffect(() => () => {
    if (!done.current) {
      const p = partialRef.current();
      if (Object.keys(p).length) leaveRef.current(p);
    }
  }, []);

  if (!entry || !cur) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button className="c-btn c-btn-secondary c-btn-sm c-btn-icon" onClick={() => (Object.keys(first).length ? setAskLeave(true) : onExit())} aria-label={t("Pause", "Để sau")}>
          <PauseCircle size={16} />
        </button>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="c-stat-label truncate">
              {t(`Question ${pos + 1}/${queue.length}`, `Câu ${pos + 1}/${queue.length}`)}
              {cur.repeat ? ` · ${t("again", "làm lại")}` : ""}
              {entry.pointTitle ? ` · ${entry.pointTitle}` : ""}
            </span>
            <span className="c-stat-label tabular-nums">
              {t(`${okCount} right first time · ${badCount} wrong`, `${okCount} đúng ngay · ${badCount} sai`)}
            </span>
          </div>
          <div className="c-progress"><span style={{ width: `${Math.round((pos / queue.length) * 100)}%` }} /></div>
        </div>
      </div>
      <p className="c-help">{hints ? t("With hints", "Có gợi ý") : t("No hints", "Không gợi ý")}</p>

      <section className="c-card p-6 md:p-8 min-h-[45vh]">
        <ItemCard
          key={`${cur.k}-${entry.item.id}`}
          item={entry.item}
          card={entry.card}
          langCode={langCode}
          hints={hints}
          chips={hints}
          onDone={answered}
          onShowRule={entry.card && hints ? () => setSheet(true) : undefined}
        />
      </section>

      <Sheet open={sheet} onClose={() => setSheet(false)} label={t("Rule in use", "Quy tắc đang áp dụng")}>
        {entry.card && (
          <div className="space-y-4">
            <TeachCard card={entry.card} kicker={kicker(entry.card)} langCode={langCode} />
            <button className="c-btn c-btn-secondary c-btn-sm" onClick={() => setSheet(false)}>{t("Close", "Đóng")}</button>
          </div>
        )}
      </Sheet>

      <Sheet open={askLeave} onClose={() => setAskLeave(false)} label={t("Stop for now?", "Để sau?")}>
        <div className="space-y-4">
          <h2 className="c-h4">{t("Stop for now?", "Để sau?")}</h2>
          <p className="c-help">{t("An unfinished set isn't scored, but the questions you did are remembered.", "Bộ luyện chưa xong sẽ không tính điểm, nhưng các câu đã làm vẫn được nhớ.")}</p>
          <div className="flex gap-2">
            <button className="c-btn c-btn-primary" onClick={() => setAskLeave(false)}>{t("Keep going", "Làm tiếp")}</button>
            <button className="c-btn c-btn-secondary" onClick={onExit}>{t("Stop for now", "Để sau")}</button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
