"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface State { x: number; y: number; node: ReactNode }
type Show = (s: State | null) => void;

/**
 * Chú thích khi rê chuột hoặc chạm. State nằm trong lớp chú thích, không ở biểu đồ: con
 * trỏ nhích một điểm ảnh thì chỉ chú thích vẽ lại. Treo ra <body> để không bị thẻ cắt.
 */
export function useTip() {
  const show = useRef<Show>(() => {});
  return useMemo(() => {
    const on = (node: ReactNode) => ({
      onPointerMove: (e: PointerEvent) => show.current({ x: e.clientX, y: e.clientY, node }),
      onPointerLeave: () => show.current(null),
      onPointerCancel: () => show.current(null),
    });
    const register = (f: Show) => { show.current = f; };
    return { on, layer: <Layer register={register} /> };
  }, []);
}
export type Tip = ReturnType<typeof useTip>["on"];

function Layer({ register }: { register: (f: Show) => void }) {
  const [s, set] = useState<State | null>(null);
  useEffect(() => register(set), [register]);
  if (!s) return null;
  const half = Math.min(130, window.innerWidth / 2 - 8);
  const x = Math.min(Math.max(s.x, half + 8), window.innerWidth - half - 8);
  const below = s.y < 110;
  return createPortal(
    <div className="fs-tip" style={{ left: x, top: s.y, transform: `translate(-50%, ${below ? "20px" : "calc(-100% - 14px)"})` }} aria-hidden>{s.node}</div>,
    document.body
  );
}

export const tipOf = (title: ReactNode, ...lines: ReactNode[]) => (
  <>
    <b>{title}</b>
    {lines.filter(Boolean).map((l, i) => <span key={i}>{l}</span>)}
  </>
);
