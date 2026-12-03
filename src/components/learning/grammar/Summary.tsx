"use client";

import Link from "next/link";
import { useLanguage } from "@/lib/LanguageContext";
import type { DrillEntry } from "./DrillSession";

export interface SummaryAction {
  label: string;
  href?: string;
  onClick?: () => void;
  primary?: boolean;
}

/**
 * Màn kết quả sau bài hướng dẫn / bộ luyện / lượt ôn: lời khen hoặc lời nhắc,
 * số liệu, câu bậc (đã nắm / thuần thục / bước tiếp theo), câu làm sai, nút đi tiếp.
 */
export default function Summary({
  title,
  good,
  stats,
  notes,
  wrong,
  rows,
  actions,
}: {
  title: string;
  good: boolean;
  stats: { label: string; value: string }[];
  notes: string[];
  wrong?: { entry: DrillEntry; misses: number }[];
  rows?: { title: string; pct: number; verdict: string }[];
  actions: SummaryAction[];
}) {
  const { t } = useLanguage();
  return (
    <section className="c-card p-6 md:p-8 space-y-6">
      <div className="space-y-1">
        <p className="c-card-kicker">{title}</p>
        <h2 className="c-h2">{good ? t("Well done!", "Làm tốt lắm!") : t("Done — keep practising!", "Xong rồi, luyện thêm nhé!")}</h2>
      </div>

      <div className="flex flex-wrap gap-6">
        {stats.map((s) => (
          <div key={s.label}>
            <p className="c-stat-label">{s.label}</p>
            <p className="c-metric-value tabular-nums">{s.value}</p>
          </div>
        ))}
      </div>

      {notes.filter(Boolean).map((n) => (
        <p key={n} className="leading-relaxed">{n}</p>
      ))}

      {rows && rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.title} className="flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 bg-[var(--color-surface-2)]">
              <span className="font-medium">{r.title}</span>
              <span className="c-help tabular-nums">{r.pct}% · {r.verdict}</span>
            </li>
          ))}
        </ul>
      )}

      {wrong && wrong.length > 0 && (
        <div className="space-y-2">
          <p className="c-stat-label">{t(`${wrong.length} questions missed`, `${wrong.length} câu làm sai`)}</p>
          <ul className="space-y-1.5">
            {wrong.map((w) => (
              <li key={w.entry.pointId + w.entry.item.id} className="flex items-start justify-between gap-3">
                <span>{w.entry.item.target}</span>
                <span className="c-help flex-none">{t(`missed ${w.misses}×`, `sai ${w.misses} lần`)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {actions.map((a) =>
          a.href ? (
            <Link key={a.label} href={a.href} className={`c-btn ${a.primary ? "c-btn-primary" : "c-btn-secondary"}`}>{a.label}</Link>
          ) : (
            <button key={a.label} onClick={a.onClick} className={`c-btn ${a.primary ? "c-btn-primary" : "c-btn-secondary"}`}>{a.label}</button>
          )
        )}
      </div>
    </section>
  );
}
