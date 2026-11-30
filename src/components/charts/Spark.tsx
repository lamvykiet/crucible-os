"use client";

/**
 * Đường nhỏ một chuỗi (tài sản ròng 12 tháng, demo `drawSpark`): đường cong mịn
 * màu nhấn `--acc`, vùng đổ nhạt phía dưới, chấm cuối có quầng. Không trục, không
 * lưới, không số — số nằm ở dòng chữ cạnh nó. Co theo khung cha (`.c-spark`):
 * SVG kéo giãn với nét `non-scaling-stroke`, chấm cuối là phần tử HTML đặt theo %.
 *
 * Cần ≥ 2 điểm hữu hạn; ít hơn thì không vẽ gì (nơi gọi nói "chưa có chuỗi").
 */
export default function Spark({ values, ariaLabel }: { values: number[]; ariaLabel: string }) {
  const v = values.filter((x) => Number.isFinite(x));
  if (v.length < 2) return null;
  const W = 1000, H = 100, pr = 12, pt = 10, pb = 6;
  let lo = Math.min(...v), hi = Math.max(...v);
  if (hi === lo) { hi += 1; lo -= 1; }
  const span = hi - lo;
  lo -= span * 0.08; hi += span * 0.08;
  const n = v.length;
  const X = (i: number) => pr + (i * (W - 2 * pr)) / (n - 1);
  const Y = (x: number) => pt + (1 - (x - lo) / (hi - lo)) * (H - pt - pb);
  const P = v.map((x, i) => [X(i), Y(x)] as const);
  let d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = P[i - 1] ?? P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  const last = P[n - 1];
  return (
    <div className="c-spark" role="img" aria-label={ariaLabel}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="c-spark-g" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--acc)" stopOpacity=".28" />
            <stop offset="1" stopColor="var(--acc)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${d} L${last[0]},${H} L${P[0][0]},${H}Z`} fill="url(#c-spark-g)" />
        <path d={d} fill="none" stroke="var(--acc)" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <i className="dot" style={{ left: `${(last[0] / W) * 100}%`, top: `${(last[1] / H) * 100}%` }} />
    </div>
  );
}
