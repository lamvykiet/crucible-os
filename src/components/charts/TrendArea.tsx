"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Đường xu hướng nhiều lần đo của hệ Apple Glass (demo `drawTrend`): đường mực `--acc`
 * mịn có vùng đổ nhạt, lưới ngang mảnh với nhãn ở mép PHẢI, đường mục tiêu nét đứt
 * (màu `--ref`) kèm nhãn, nhãn ngày dưới trục (cột cuối đậm), chấm cuối có quầng.
 * Chạm/rê chuột chọn một lần đo → viên số + ngày nổi lên.
 *
 * Các lần đo cách nhau không đều nhưng cách vẽ là cách đều theo thứ tự lần đo (như
 * demo) — nhãn ngày nói rõ mốc. Chỉ VẼ: tiêu đề, số làm tròn, mục tiêu do nơi gọi tính.
 * Cần ≥ 2 điểm. Đo bề rộng bằng ResizeObserver rồi vẽ SVG đúng pixel (không méo chữ).
 */
export interface TrendProps {
  values: number[];
  dates: string[];
  lo: number;
  hi: number;
  grid: number[];
  goal?: { value: number; label: string };
  unit: string;
  /** Số trong viên chọn điểm. */
  fmt: (v: number) => string;
  /** Số ở mép lưới. */
  tick?: (v: number) => string;
  ariaLabel: string;
}

export default function TrendArea({ values, dates, lo, hi, grid, goal, unit, fmt, tick, ariaLabel }: TrendProps) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = values.length;
  if (n < 2) return null;
  const mob = w > 0 && w < 380;
  const H = mob ? 190 : 230, pr = mob ? 44 : 50, pt0 = 22, pb = 26, pl = 2;
  const X = (i: number) => pl + (i * (w - pl - pr)) / (n - 1);
  const Y = (x: number) => pt0 + (1 - (x - lo) / (hi - lo)) * (H - pt0 - pb);
  const P = values.map((x, i) => [X(i), Y(x)] as const);
  let d = "";
  if (w > 0) {
    d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const p0 = P[i - 1] ?? P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] ?? p2;
      d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
  }
  const pick = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    const i = Math.round((clientX - r.left - pl) / ((w - pl - pr) / (n - 1)));
    setSel(Math.min(n - 1, Math.max(0, i)));
  };
  const L = P[n - 1];
  const tx = sel !== null ? `${fmt(values[sel])} ${unit} · ${dates[sel]}` : "";
  const bw = tx.length * 6.6 + 20;
  const bx = sel !== null ? Math.min(Math.max(P[sel][0] - bw / 2, 0), w - pr + 10 - bw) : 0;

  return (
    <div
      ref={box}
      className="c-trend"
      style={{ height: H }}
      onPointerMove={(e) => { if (w && (e.pointerType === "mouse" || e.buttons)) pick(e.clientX); }}
      onPointerDown={(e) => w && pick(e.clientX)}
      onPointerLeave={() => setSel(null)}
      onPointerUp={(e) => { if (e.pointerType !== "mouse") setSel(null); }}
    >
      {w > 0 && (
        <svg viewBox={`0 0 ${w} ${H}`} width={w} height={H} role="img" aria-label={ariaLabel}>
          <defs>
            <linearGradient id="c-trend-g" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--acc)" stopOpacity=".3" />
              <stop offset="1" stopColor="var(--acc)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {grid.map((g, gi) => (
            <g key={g}>
              <line x1="0" x2={w - pr + 4} y1={Y(g)} y2={Y(g)} stroke="var(--sep)" strokeWidth=".5" />
              <text x={w - pr + 10} y={Y(g) + 4} className="tt">{(tick ?? fmt)(g)}{gi === grid.length - 1 ? ` ${unit}` : ""}</text>
            </g>
          ))}
          {goal && (
            <g>
              <line x1="0" x2={w - pr + 4} y1={Y(goal.value)} y2={Y(goal.value)} stroke="var(--ref)" strokeWidth="1.5" strokeDasharray="4 4" />
              <text x="2" y={Y(goal.value) + (Y(goal.value) > H - pb - 24 ? -7 : 16)} className="tt b" style={{ fill: "var(--ref)" }}>{goal.label}</text>
            </g>
          )}
          <path d={`${d} L${X(n - 1)},${H - pb} L${X(0)},${H - pb}Z`} fill="url(#c-trend-g)" />
          <path d={d} fill="none" stroke="var(--acc)" strokeWidth="2.5" strokeLinecap="round" />
          {dates.map((m, i) =>
            (mob && (n - 1 - i) % 3) || (!mob && n > 10 && (n - 1 - i) % 2) ? null : (
              <text key={i} x={X(i)} y={H - 6} textAnchor="middle" className={`tt ${i === n - 1 ? "b" : ""}`}>{m}</text>
            )
          )}
          {sel === null ? (
            <g>
              <circle cx={L[0]} cy={L[1]} r="10" fill="var(--acc)" opacity=".2" />
              <circle cx={L[0]} cy={L[1]} r="5" fill="var(--acc)" stroke="var(--card)" strokeWidth="2" />
            </g>
          ) : (
            <g>
              <line x1={P[sel][0]} x2={P[sel][0]} y1={pt0 - 6} y2={H - pb} stroke="var(--label3)" strokeWidth="1" />
              <circle cx={P[sel][0]} cy={P[sel][1]} r="5" fill="var(--card)" stroke="var(--acc)" strokeWidth="2.5" />
              <rect x={bx} y={pt0 - 18} width={bw} height="24" rx="12" fill="var(--card2)" />
              <text x={bx + bw / 2} y={pt0 - 2} textAnchor="middle" className="tt b" style={{ fill: "var(--label)" }}>{tx}</text>
            </g>
          )}
        </svg>
      )}
    </div>
  );
}
