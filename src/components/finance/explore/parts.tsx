"use client";

import type { CSSProperties, ReactNode } from "react";

/** Ba mảnh dùng chung cho khối đặc và thẻ: hàng số phụ, đồng hồ nửa vòng, dải vạch. */

export function Trio({ items }: { items: ([string, ReactNode] | null)[] }) {
  return <dl className="fs-trio">{items.filter((x) => x !== null).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

const TICKS = 47;
/** Đồng hồ nửa vòng. `mark` là chấm so sánh, `tone` là màu phần đã đầy. */
export function Gauge({ rate, mark, tone }: { rate: number; mark: number | null; tone?: string }) {
  const at = (f: number) => Math.PI * (1 + Math.min(1, Math.max(0, f)));
  const p = (r: number, a: number) => [(150 + r * Math.cos(a)).toFixed(1), (142 + r * Math.sin(a)).toFixed(1)];
  return (
    <svg viewBox="0 0 300 148" aria-hidden>
      {Array.from({ length: TICKS }, (_, i) => {
        const f = i / (TICKS - 1), lit = rate > 0 && f <= rate;
        const [x1, y1] = p(106, at(f)), [x2, y2] = p(lit ? 134 : 128, at(f));
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={lit ? tone ?? "var(--acc)" : "var(--trk)"} strokeWidth={4.5} strokeLinecap="round" />;
      })}
      {mark !== null && <circle cx={p(93, at(mark))[0]} cy={p(93, at(mark))[1]} r={5} fill="var(--rg-1)" stroke="var(--acc)" strokeWidth={1.5} />}
    </svg>
  );
}

const BARS = 60;
/** Dải vạch: phần đã đạt sáng lên, phần vượt đổi màu, vạch đứng là hôm nay. */
export function Barcode({ part, over, now = null, label, tone }: { part: number; over?: boolean; now?: number | null; label: string; tone?: string }) {
  const past = over && part > 1 ? 1 - Math.min(part - 1, 1) : 2;
  return (
    <div className="fs-code" role="img" aria-label={label} style={tone ? ({ "--lit": tone } as CSSProperties) : undefined}>
      {Array.from({ length: BARS }, (_, i) => {
        const f = (i + 0.5) / BARS;
        return <i key={i} className={f > part ? "" : f > past ? "o" : "l"} />;
      })}
      {now !== null && <u style={{ left: `${now * 100}%` }} />}
    </div>
  );
}
