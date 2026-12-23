"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Hai nút ‹ › 44px, tên kỳ ở giữa. Không có `onNext` = đang ở kỳ mới nhất. */
export default function StepNav({
  title,
  subtitle,
  onPrev,
  onNext,
  prevLabel,
  nextLabel,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  onPrev: () => void;
  onNext?: () => void;
  prevLabel: string;
  nextLabel: string;
}) {
  const btn =
    "flex-none w-11 h-11 flex items-center justify-center rounded-full bg-[var(--fill)] text-[var(--color-text)] hover:bg-[var(--fill2)] transition-colors disabled:opacity-35 disabled:hover:bg-[var(--fill)]";
  return (
    <div className="flex items-center justify-between gap-2">
      <button type="button" onClick={onPrev} aria-label={prevLabel} className={btn}>
        <ChevronLeft size={20} />
      </button>
      <div className="min-w-0 text-center" aria-live="polite">
        <h3 className="c-h5 text-[var(--color-text)] truncate">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs tabular-nums text-[var(--color-text-muted)]">{subtitle}</p>}
      </div>
      <button type="button" onClick={onNext} disabled={!onNext} aria-label={nextLabel} className={btn}>
        <ChevronRight size={20} />
      </button>
    </div>
  );
}
