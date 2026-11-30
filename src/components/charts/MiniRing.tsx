import type { ReactNode } from "react";

/**
 * Vòng tiến độ nhỏ 56px của ô bento (demo `miniRing`): các cung rời đầu bo tròn
 * bắt đầu từ 12 giờ, rãnh `--trk`. `total` là 100% vòng; tổng các cung vượt
 * `total` thì vòng co về tổng các cung. Chỉ VẼ — số do nơi gọi tính. `parts` rỗng
 * hay `total` ≤ 0 thì chỉ còn rãnh (không bịa tiến độ).
 */
export default function MiniRing({
  parts,
  total,
  center,
  ariaLabel,
}: {
  parts: { v: number; color: string }[];
  total: number;
  center?: ReactNode;
  ariaLabel: string;
}) {
  const R = 24, W = 8, G = 4, C = 2 * Math.PI * R;
  const live = parts.filter((p) => Number.isFinite(p.v) && p.v > 0);
  const sum = live.reduce((s, p) => s + p.v, 0);
  const whole = Math.max(total, sum);
  let cum = 0;
  const arcs = whole > 0
    ? live.map((p, i) => {
        const L = (p.v / whole) * C;
        const gap = live.length > 1 ? G : 0;
        const d = Math.max(L - W - gap, 0.1);
        const off = -(cum + (W + gap) / 2);
        cum += L;
        return (
          <circle
            key={i} cx={32} cy={32} r={R} fill="none" stroke={p.color} strokeWidth={W} strokeLinecap="round"
            strokeDasharray={`${d.toFixed(2)} ${C.toFixed(2)}`} strokeDashoffset={off.toFixed(2)} transform="rotate(-90 32 32)"
          />
        );
      })
    : null;
  return (
    <div className="c-mr" role="img" aria-label={ariaLabel}>
      <svg viewBox="0 0 64 64" aria-hidden>
        <circle className="trk" cx={32} cy={32} r={R} fill="none" strokeWidth={W} />
        {arcs}
      </svg>
      {center && <div className="mc">{center}</div>}
    </div>
  );
}
