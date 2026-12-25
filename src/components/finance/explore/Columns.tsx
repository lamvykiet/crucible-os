"use client";

import { useState } from "react";
import { useWidth, type Words } from "./words";

const TOP = 28;
const BOTTOM = 24;

/**
 * Cột một loại số, chỉ xem. Số ghi trên cột khi còn đủ chỗ cho MỌI cột, chật thì chỉ
 * cột cao nhất mang số; các cột khác xem bằng rê chuột, chạm, hoặc bảng số bên dưới.
 */
export default function Columns({ rows, flow, peak, height = 200, words, label }: {
  rows: { key: string; name: string; /** Nhãn trục; bỏ trống = không in. */ x?: string; value: number; /** Kỳ chưa trọn: vẽ viền đứt. */ open?: boolean }[];
  flow: "in" | "out";
  /** Cột mang màu đậm, −1 = không cột nào. */
  peak: number;
  height?: number;
  words: Words;
  label: string;
}) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const { money, full } = words;
  const max = Math.max(1, ...rows.map((r) => r.value));
  const slot = W / Math.max(1, rows.length);
  const w = Math.max(3, Math.min(56, slot - (slot > 20 ? 8 : 3)));
  const roomy = slot >= 48;
  const color = `var(--flow-${flow})`;
  const mid = (i: number) => slot * (i + 0.5);
  return (
    <div ref={ref} className="fx-chart" style={{ height }} onMouseLeave={() => setHover(null)}>
      {W > 0 && (
        <svg viewBox={`0 0 ${W} ${height}`} width={W} height={height} role="img" aria-label={label}>
          <line x1={0} x2={W} y1={height - BOTTOM} y2={height - BOTTOM} stroke="var(--sep)" />
          {rows.map((r, i) => {
            const h = r.value > 0 ? Math.max(2, (r.value / max) * (height - TOP - BOTTOM)) : 0;
            const y = height - BOTTOM - h;
            const cr = Math.min(4, h, w / 2);
            const x = mid(i) - w / 2;
            const on = i === peak;
            return (
              <g key={r.key}>
                {h > 0 && (
                  <path
                    d={`M${x},${y + h}V${y + cr}q0,${-cr} ${cr},${-cr}h${w - 2 * cr}q${cr},0 ${cr},${cr}V${y + h}z`}
                    fill={color} fillOpacity={r.open ? 0.25 : on ? 1 : 0.45}
                    stroke={r.open ? color : "none"} strokeWidth={1.5} strokeDasharray={r.open ? "4 3" : undefined}
                  />
                )}
                {r.x && <text x={mid(i)} y={height - 6} textAnchor="middle" className={on ? "s" : ""}>{r.x}</text>}
                {r.value > 0 && (roomy || on) && (
                  <text className={on ? "s" : ""} x={Math.min(Math.max(mid(i), 24), W - 24)} y={y - 8} textAnchor="middle">{money(r.value)}</text>
                )}
                <rect x={slot * i} y={0} width={slot} height={height} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && rows[hover] && (
        <div className="fx-tip" style={{ left: Math.min(Math.max(mid(hover), 80), Math.max(80, W - 80)) }} aria-hidden>
          <b>{rows[hover].name}</b><span>{full(rows[hover].value)}</span>
        </div>
      )}
    </div>
  );
}
