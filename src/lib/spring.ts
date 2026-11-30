/**
 * Bộ máy lò xo của hệ Apple Glass — chép từ `thiet-ke/apple-glass/demo.html`
 * (mục "ĐỘNG CƠ LÒ XO"). Mọi chuyển động có tương tác (sheet, tab bar, công tắc,
 * chỉ báo trượt, tooltip, biểu đồ vẽ vào) đi qua đây thay vì CSS `transition`
 * cố định, vì lò xo NGẮT ĐƯỢC giữa chừng: đổi đích khi đang chạy thì giữ nguyên
 * (x, v), nên không giật.
 *
 * Một vòng `requestAnimationFrame` DUY NHẤT cho mọi lò xo; nó tự ngủ khi hết lò
 * xo đang chạy. Mỗi lò xo là dao động tắt dần: `z` = hệ số tắt (1 = vừa tắt,
 * < 1 = nảy), `r` = chu kỳ tự nhiên theo giây (nhỏ = nhanh).
 *
 * Bảng `SPR` theo TÊN — chọn theo vai trò, đừng tự đặt số:
 *   ui     chỉ báo trượt, chạm nút, thẻ nhún        (ζ 1,    0,38 s)
 *   move   di chuyển vị trí (tooltip, kéo thả)      (ζ 1,    0,40 s)
 *   open   mở/thu (sidebar, nhóm tab, toast)        (ζ 1,    0,42 s)
 *   sheet  sheet/bảng lệnh kéo lên (nảy nhẹ)        (ζ 0,80, 0,30 s)
 *   pop    popover/menu hiện ra (nảy nhẹ)           (ζ 0,85, 0,40 s)
 *   tog    công tắc, núm trượt                      (ζ 0,80, 0,32 s)
 *   press  phồng/xẹp khi nhấn                       (ζ 1,    0,26 s)
 *   fade   độ mờ (an toàn cả khi reduced-motion)    (ζ 1,    0,20 s)
 *   chart  biểu đồ vẽ vào một lần (k: 0 → 1)        (ζ 1,    0,70 s)
 *
 * REDUCED MOTION: khi người dùng bật "Giảm chuyển động", `to()` nhảy THẲNG tới
 * đích (không lò xo) — chỉ lò xo gọi với `{ keep: true }` mới chạy, dành cho
 * ĐỘ MỜ (`fade`). Quy tắc: thứ gì di chuyển/co giãn thì không keep; thứ gì chỉ
 * đổi opacity thì keep.
 *
 * ---------------------------------------------------------------------------
 * Ví dụ 1 — chỉ báo trượt dưới tab (imperative, không render lại React):
 *
 *   const X = new Spring(0, SPR.ui, (x) => { ind.style.transform = `translate3d(${x}px,0,0)`; }, 0.05);
 *   X.to(tab.offsetLeft);                 // đổi tab giữa chừng vẫn mượt
 *
 * Ví dụ 2 — trong component (hook dọn lò xo khi unmount, callback luôn mới nhất):
 *
 *   const ref = useRef<HTMLDivElement>(null);
 *   const sp = useSpring((y) => { if (ref.current) ref.current.style.transform = `translate3d(0,${y}px,0)`; }, "sheet", 600);
 *   const open = () => sp.to(0);          // sheet bay lên
 *   const close = () => sp.to(600);       // và xuống
 *
 * Ví dụ 3 — thả ngón tay có quán tính + kéo quá biên:
 *
 *   onPointerUp: sp.to(clampSnap(sp.x + project(velocityPxPerS)), { v: velocityPxPerS });
 *   onPointerMove: sp.jump(rubber(overshootPx, viewportHeight));
 *
 * Ví dụ 4 — CSS thuần cho thứ không cần ngắt giữa chừng: dùng `var(--sp-ui)` /
 * `var(--sp-pop)` (đường cong `linear()` đã sinh sẵn trong globals.css):
 *
 *   transition: transform var(--sp-ui-d) var(--sp-ui);
 * ------------------------------------------------------------------------ */
import { useEffect, useState } from "react";

export interface SpringConfig {
  /** Hệ số tắt dần ζ: 1 = tắt vừa (không nảy), < 1 = nảy. */
  z: number;
  /** Chu kỳ tự nhiên (giây). Càng nhỏ càng nhanh. */
  r: number;
}

export const SPR = {
  ui: { z: 1, r: 0.38 },
  move: { z: 1, r: 0.4 },
  open: { z: 1, r: 0.42 },
  sheet: { z: 0.8, r: 0.3 },
  pop: { z: 0.85, r: 0.4 },
  tog: { z: 0.8, r: 0.32 },
  press: { z: 1, r: 0.26 },
  fade: { z: 1, r: 0.2 },
  chart: { z: 1, r: 0.7 },
  /** Tab bar điện thoại: viên trượt + giãn, hơi nảy (demo: `{z:.78,r:.42}`). */
  tab: { z: 0.78, r: 0.42 },
} as const satisfies Record<string, SpringConfig>;

export type SpringName = keyof typeof SPR;

/* ---- Trạng thái toàn cục: reduced-motion + chế độ "đứng im" (chụp ảnh/kiểm thử) ---- */
let reduced = false;
let still = false;
let mqBound = false;

function bindReducedMotion() {
  if (mqBound || typeof window === "undefined" || typeof window.matchMedia !== "function") return;
  mqBound = true;
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  reduced = mq.matches;
  mq.addEventListener?.("change", (e) => {
    reduced = e.matches;
  });
}

/** Người dùng có đang bật "Giảm chuyển động" không. An toàn khi render ở server (false). */
export function prefersReducedMotion(): boolean {
  bindReducedMotion();
  return reduced;
}

/** Tắt hết chuyển động (mọi `to()` nhảy tới đích). Để chụp ảnh kiểm thử, giống `?still=1` của demo. */
export function setSpringStill(on: boolean) {
  still = on;
}

/* ---- Vòng rAF duy nhất ---- */
const live = new Set<Spring>();
let rafId = 0;
let lastT = 0;

function tick(t: number) {
  const dt = Math.min((t - lastT) / 1000, 1 / 30);
  lastT = t;
  for (const s of [...live]) s.step(dt);
  rafId = live.size ? requestAnimationFrame(tick) : 0;
}

export interface ToOptions {
  /** Ghi đè `z`/`r` cho lượt này (vd chỉnh chu kỳ cho độ rộng). */
  z?: number;
  r?: number;
  /** Vận tốc ban đầu (đơn vị/giây) — lấy từ cử chỉ thả tay. */
  v?: number;
  /** Chạy cả khi reduced-motion. CHỈ cho độ mờ. */
  keep?: boolean;
  /** Gọi một lần khi lắng xuống đích. */
  done?: () => void;
}

/**
 * Một lò xo một chiều. `cb` được gọi mỗi khung với giá trị hiện tại; ghi thẳng
 * vào `style` của phần tử (đừng `setState` mỗi khung cho thứ lớn).
 * `eps` là ngưỡng lắng: 0,02 cho thang 0–1, 0,05–0,5 cho pixel.
 */
export class Spring {
  x: number;
  v = 0;
  t: number;
  private cfg: SpringConfig;
  private cur: SpringConfig;
  private cb: (x: number) => void;
  private eps: number;
  private done: (() => void) | null = null;

  constructor(x: number, cfg: SpringConfig, cb: (x: number) => void, eps = 0.02) {
    this.x = x;
    this.t = x;
    this.cfg = cfg;
    this.cur = cfg;
    this.cb = cb;
    this.eps = eps;
  }

  /** Thay callback (hook dùng để luôn trỏ vào closure mới nhất). */
  setCallback(cb: (x: number) => void) {
    this.cb = cb;
  }

  /** Nhảy tới giá trị, dừng hẳn. */
  jump(x: number) {
    live.delete(this);
    this.x = this.t = x;
    this.v = 0;
    this.done = null;
    this.cb(x);
  }

  /** Bắt lò xo đứng tại chỗ (đặt ngón tay lên một sheet đang bay). */
  grab() {
    live.delete(this);
    this.v = 0;
    this.t = this.x;
    this.done = null;
  }

  /** Dừng và gỡ khỏi vòng rAF (unmount). Không gọi `cb`. */
  stop() {
    live.delete(this);
    this.done = null;
  }

  /** Đổi đích. Giữ nguyên (x, v) hiện tại nên đổi giữa chừng không giật. */
  to(target: number, o: ToOptions = {}) {
    this.cur = { z: o.z ?? this.cfg.z, r: o.r ?? this.cfg.r };
    this.t = target;
    if (o.v != null) this.v = o.v;
    this.done = o.done ?? null;
    bindReducedMotion();
    if ((reduced && !o.keep) || still || typeof requestAnimationFrame === "undefined") {
      this.x = target;
      this.v = 0;
      live.delete(this);
      this.cb(target);
      const d = this.done;
      this.done = null;
      d?.();
      return;
    }
    if (!live.has(this)) {
      live.add(this);
      if (!rafId) {
        lastT = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }
  }

  /** Một bước tích phân (nửa ẩn, bước con ≤ 4 ms cho ổn định). Chỉ vòng rAF gọi. */
  step(dt: number) {
    const { z, r } = this.cur;
    const w = (2 * Math.PI) / r;
    const k = w * w;
    const c = 2 * z * w;
    const n = Math.max(1, Math.ceil(dt / 0.004));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (-k * (this.x - this.t) - c * this.v) * h;
      this.x += this.v * h;
    }
    if (Math.abs(this.x - this.t) < this.eps && Math.abs(this.v) < this.eps * 10) {
      this.x = this.t;
      this.v = 0;
      live.delete(this);
      this.cb(this.x);
      const d = this.done;
      this.done = null;
      d?.();
      return;
    }
    this.cb(this.x);
  }
}

/** Quán tính: điểm dừng dự kiến nếu thả ngón với vận tốc `v` (đơn vị/giây). Dùng để chọn mốc bám gần nhất. */
export const project = (v: number, d = 0.998) => ((v / 1000) * d) / (1 - d);

/** Kéo quá biên có lực cản (rubber-band kiểu iOS). `over` = quãng vượt, `dim` = kích thước vùng. */
export const rubber = (over: number, dim: number, c = 0.55) => (over * dim * c) / (dim + c * Math.abs(over));

export const clamp = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Sinh đường cong CSS `linear(...)` từ lò xo (dùng cho `transition` thuần CSS).
 * Hai đường `--sp-ui` (ζ 1, 0,30 s) và `--sp-pop` (ζ 0,75, 0,34 s) đã được sinh
 * sẵn và nhúng vào `:root` trong globals.css; gọi hàm này chỉ khi cần lò xo khác.
 * Trả `{ d: thời gian lắng (ms), e: "linear(...)" }`.
 */
export function springEase(z: number, r: number): { d: number; e: string } {
  const w = (2 * Math.PI) / r;
  const k = w * w;
  const c = 2 * z * w;
  const h = 1 / 240;
  let x = 0;
  let v = 0;
  let t = 0;
  let settle = 2;
  const pts: number[] = [0];
  for (let i = 1; i <= 480; i++) {
    v += (-k * (x - 1) - c * v) * h;
    x += v * h;
    t += h;
    if (i % 6 === 0) pts.push(+x.toFixed(4));
    if (Math.abs(x - 1) < 0.002 && Math.abs(v) < 0.02) {
      settle = t;
      break;
    }
  }
  pts.push(1);
  return { d: Math.round(settle * 1000), e: `linear(${pts.join(", ")})` };
}

/* ---- React ---- */

/**
 * Lò xo gắn với vòng đời component. Trả về MỘT đối tượng `Spring` ổn định giữa
 * các lần render; `apply` được gọi mỗi khung (ghi vào `style`/ref, đừng setState).
 * Dọn khi unmount. `name` chọn cấu hình trong `SPR`.
 */
export function useSpring(apply: (x: number) => void, name: SpringName = "ui", initial = 0, eps = 0.02): Spring {
  const [sp] = useState(() => new Spring(initial, SPR[name], () => {}, eps));
  useEffect(() => {
    sp.setCallback(apply);
  });
  useEffect(() => () => sp.stop(), [sp]);
  return sp;
}

/**
 * Giá trị lò xo dưới dạng state — RENDER LẠI MỖI KHUNG, chỉ dùng cho thứ nhỏ
 * (con số đếm, vòng tiến độ). Với thứ lớn dùng `useSpring` + ghi `style` trực tiếp.
 * Đổi `target` thì lò xo đổi đích giữa chừng.
 */
export function useSpringValue(target: number, name: SpringName = "ui", eps = 0.002): number {
  const [value, setValue] = useState(target);
  const [sp] = useState(() => new Spring(target, SPR[name], () => {}, eps));
  useEffect(() => {
    sp.setCallback(setValue);
  }, [sp]);
  useEffect(() => {
    sp.to(target);
  }, [sp, target]);
  useEffect(() => () => sp.stop(), [sp]);
  return value;
}
