// Xếp các hình tròn sát nhau quanh hình lớn nhất. Thuần hình học, không React.

export interface Placed { x: number; y: number; r: number }

/** `stretch` < 1 trải theo chiều dọc, > 1 trải theo chiều ngang. */
export function pack(radii: number[], stretch = 1): Placed[] {
  const placed: Placed[] = [];
  for (const r of radii) {
    if (!placed.length) { placed.push({ x: 0, y: 0, r }); continue; }
    let best: { x: number; y: number; score: number } | null = null;
    const consider = (x: number, y: number) => {
      const score = x * x + (y * stretch) ** 2;
      if (best && score >= best.score) return;
      if (placed.every((q) => Math.hypot(q.x - x, q.y - y) >= q.r + r - 0.01)) best = { x, y, score };
    };
    for (const a of placed) {
      const ra = a.r + r;
      for (let k = 0; k < 72; k++) consider(a.x + ra * Math.cos((k * Math.PI) / 36), a.y + ra * Math.sin((k * Math.PI) / 36));
      // Hai chỗ chạm cùng lúc cả `a` và `b`.
      for (const b of placed) {
        const rb = b.r + r, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (a === b || !d || d > ra + rb) continue;
        const along = (ra * ra - rb * rb + d * d) / (2 * d);
        const off = Math.sqrt(Math.max(0, ra * ra - along * along));
        for (const s of [1, -1]) consider(a.x + (along * dx - s * off * dy) / d, a.y + (along * dy + s * off * dx) / d);
      }
    }
    placed.push({ ...best!, r });
  }
  return placed;
}

/** Bán kính ∝ √giá trị (DIỆN TÍCH tỷ lệ với tiền), phóng cho vừa khung w × h. */
export function bubbles(values: number[], w: number, h: number): Placed[] {
  if (!values.length || w <= 0 || h <= 0) return [];
  const raw = values.map((v) => Math.sqrt(Math.max(v, 0)));
  const top = Math.max(...raw) || 1;
  const gap = top * 0.035;
  const fits = [0.5, 0.7, 0.85, 1, 1.15, 1.4].map((stretch) => {
    const p = pack(raw.map((r) => r + gap), stretch);
    const x0 = Math.min(...p.map((q) => q.x - q.r)), x1 = Math.max(...p.map((q) => q.x + q.r));
    const y0 = Math.min(...p.map((q) => q.y - q.r)), y1 = Math.max(...p.map((q) => q.y + q.r));
    return { p, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, k: Math.min((w - 4) / (x1 - x0), (h - 4) / (y1 - y0), (Math.min(w, h) * 0.42) / top) };
  });
  const f = fits.reduce((a, b) => (b.k > a.k ? b : a));
  return f.p.map((q, i) => ({ x: w / 2 + (q.x - f.cx) * f.k, y: h / 2 + (q.y - f.cy) * f.k, r: raw[i] * f.k }));
}
