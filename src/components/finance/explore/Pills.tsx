"use client";

import type { ReactNode } from "react";
import { useTip } from "./tip";
import { useWidth } from "./words";

/**
 * Cột gạch chéo có số trong viên tròn (duyệt 25/12/2026): MỘT cột đặc là cột đang nói
 * tới, vạch đỏ rượu là mức trung bình. Cột hẹp hơn 36px thì chỉ cột đặc có số, còn lại
 * xem khi rê hoặc chạm.
 */
export interface Pill {
  key: string;
  value: number;
  /** Số trong viên; rỗng thì không vẽ viên. */
  label: string;
  x?: ReactNode;
  on?: boolean;
  /** Kỳ chưa trọn. */
  part?: boolean;
  /** Chia cột thành lớp màu, từ dưới lên. Tổng các lớp = `value`. */
  layers?: { value: number; color: string }[];
  /** Vạch mốc riêng của cột (số phải trả theo lịch). */
  mark?: number;
  tip: ReactNode;
  aria: string;
}

const PAD_TOP = 34;
const HALF = 34;

export default function Pills({ data, average, height = 210, onPick, label }: {
  data: Pill[];
  average?: { value: number; label: string };
  height?: number;
  onPick?: (key: string) => void;
  label: string;
}) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const { on: tip, layer } = useTip();
  const max = Math.max(1, average?.value ?? 0, ...data.map((d) => Math.max(d.value, d.mark ?? 0))) * 1.02;
  const gap = data.length > 20 ? 3 : data.length > 7 ? 5 : 6;
  const col = W > 0 ? (W - gap * (data.length - 1)) / data.length : 0;
  const roomy = col >= 36;
  return (
    <>
      {average && <p className="fs-avg"><i aria-hidden />{average.label}</p>}
      <div className="fs-pills" ref={ref} role={onPick ? "group" : "img"} aria-label={label} style={{ gap, paddingTop: PAD_TOP }}>
        {average && <div className="ref" style={{ top: PAD_TOP + height - (average.value / max) * height }} aria-hidden />}
        {W > 0 && data.map((d, i) => {
          const h = Math.max((Math.max(0, d.value) / max) * height, d.value > 0 ? 14 : 5);
          const mid = i * (col + gap) + col / 2;
          const body = (
            <>
              <span className="p" style={{ height }}>
                <span className={`b ${d.layers ? "ly" : ""}`} style={{ height: h, borderRadius: Math.min(15, col / 2) }}>
                  {d.layers?.filter((l) => l.value > 0).map((l, k) => <i key={k} style={{ flexGrow: l.value, background: l.color }} />)}
                </span>
                {d.mark !== undefined && d.mark > 0 && <span className="m" style={{ bottom: (d.mark / max) * height }} />}
                {d.label && (roomy || d.on) && (
                  <span className="v" style={roomy ? { bottom: h - 14 } : { bottom: h - 14, left: "50%", right: "auto", minWidth: 56, transform: `translateX(calc(-50% + ${Math.min(Math.max(mid, HALF), W - HALF) - mid}px))` }}>{d.label}</span>
                )}
              </span>
              <span className="x">{d.x}</span>
            </>
          );
          const cls = `c ${d.on ? "on" : ""} ${d.part ? "part" : ""}`;
          return onPick
            ? <button key={d.key} type="button" className={cls} aria-pressed={!!d.on} aria-label={d.aria} onClick={() => onPick(d.key)} {...tip(d.tip)}>{body}</button>
            : <div key={d.key} className={cls} {...tip(d.tip)}>{body}</div>;
        })}
      </div>
      {layer}
    </>
  );
}
