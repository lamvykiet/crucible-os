"use client";

import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { blocksOf } from "@/lib/tracks";
import { lookStyle, Mark, type Look } from "./look";
import { tipOf, useTip } from "./tip";
import { useWidth, type Words } from "./words";

export interface Part {
  key: string; name: string; look: Look; value: number;
  /** "9 m³", "12 lần". */
  extra?: string;
  /** "↑ 40k", "Không đổi", "Mới có"; rỗng = không so được. */
  move?: string;
  onOpen: () => void;
}
export interface Hole { key: string; value: number; label: string; short: string; note: string; aria: string; onAdd: () => void }
export interface Column {
  key: string;
  label: string; labelOn: string; labelPhone: string;
  /** Xếp chồng từ dưới lên. */
  parts: Part[];
  holes?: Hole[];
  /** Vạch cùng kỳ năm trước. */
  mark?: number;
  off?: boolean;
  tip: ReactNode;
  aria: string;
}

const HEAD = 34, FOOT = 30, GAP = 4;

/** Chữ trong một mảng, tuỳ mảng rộng hay hẹp. Không bao giờ để chữ bị cắt. */
function Inside({ p, w, h, words: { money, full } }: { p: Part; w: number; h: number; words: Words }) {
  const icon = <Mark look={p.look} />, name = <span className="n">{p.name}</span>;
  const wide = p.name.length * 8.6 + 28;
  if (w >= Math.max(104, wide) && h >= 124) return <span className="in">{icon}<span className="n">{p.name}{p.extra && h >= 150 && <small>{p.extra}</small>}</span><span className="v">{w >= 150 ? full(p.value) : money(p.value)}{p.move && <small>{p.move}</small>}</span></span>;
  if (w >= wide + 124 && h >= 28) return <span className="in row">{h >= 32 && icon}{name}<span className="v">{full(p.value)}</span></span>;
  if (w >= Math.max(86, wide) && h >= 44) return <span className="in two">{name}<span className="v">{money(p.value)}</span></span>;
  if (w >= 44 && h >= 44) return <span className="in sm">{icon}<span className="v">{money(p.value)}</span></span>;
  if (w >= 70 && h >= 24) return <span className="in sm flat">{icon}<span className="v">{money(p.value)}</span></span>;
  return w >= 24 && h >= 24 ? <span className="in sm">{icon}</span> : null;
}

/**
 * Cột nở (duyệt 29/12/2026): mỗi kỳ một cột chồng màu, kỳ đang chọn nở ra thành các
 * mảng có tên và số tiền. Diện tích, chiều cao đều đúng tỷ lệ tiền. Mảng giữ nguyên
 * `key` khi nở nên trình duyệt tự trượt nó từ lớp mỏng thành mảng lớn.
 */
export default function OpenColumns({ data, active, onPick, words: w, label }: { data: Column[]; active: string; onPick: (key: string) => void; words: Words; label: string }) {
  const { money, full } = w;
  const [ref, W] = useWidth<HTMLDivElement>();
  const { on: tip, layer } = useTip();
  const phone = W > 0 && W < 560, N = data.length, gap = phone ? 3 : 7;
  const H = phone ? 420 : 404, base = H - FOOT, room = base - HEAD;
  const want = N === 1 ? W : phone ? W * 0.4 : Math.min(Math.max(W * 0.4, 260), 430);
  const thin = N > 1 ? Math.min(N < 12 ? 120 : 80, (W - want - gap * (N - 1)) / (N - 1)) : 0;
  const open = W - (thin + gap) * (N - 1);
  const sum = (c: Column) => c.parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  const top = Math.max(1, ...data.map((c) => Math.max(sum(c) + (c.holes ?? []).reduce((s, x) => s + x.value, 0), c.mark ?? 0)));

  const xOf = (i: number) => i * (thin + gap) + (i > data.findIndex((c) => c.key === active) && data.some((c) => c.key === active) ? open - thin : 0);
  return (
    <div className="fs-cols" ref={ref} role="group" aria-label={label} style={{ height: H }}>
      {W > 0 && data.map((c, i) => {
        const on = c.key === active, x = xOf(i), cw = on ? open : thin, total = sum(c), h = (total / top) * room;
        const parts = c.parts.filter((p) => p.value > 0), holes = c.holes ?? [];
        const big = on ? [...parts].sort((a, b) => b.value - a.value) : [];
        const blocks = blocksOf(big.map((p) => p.value), cw, h);
        const stackTop = (k: number) => parts.slice(0, k + 1).reduce((s, p) => s + p.value, 0);
        const markY = c.mark ? base - (c.mark / top) * room : null;
        const holeH = holes.map((o) => Math.max(30, (o.value / top) * room));
        const roof = base - h - holeH.reduce((s, v) => s + v, 0);
        // Số tiền nằm sát cột nó nói tới; chỉ nhảy lên trên vạch khi vạch cắt ngang chữ.
        const sumTop = markY !== null && markY < roof + 3 && markY > roof - (on ? 36 : 26) ? markY - 3 : roof;
        return (
          <div key={i} className="contents">
            <button type="button" className="hit" style={{ left: x, width: cw }} disabled={c.off} aria-pressed={on} aria-label={c.aria} onClick={() => onPick(c.key)} {...tip(c.tip)}>
              <span>{on && !phone ? c.labelOn : phone ? c.labelPhone : c.label}</span>
            </button>
            {parts.map((p, k) => {
              const b = on ? blocks[big.indexOf(p)] : null;
              const box = b
                ? { left: x + b.x, top: base - h + b.y, width: b.w - (b.x + b.w < cw - 1 ? GAP : 0), height: b.h - (b.y + b.h < h - 1 ? GAP : 0) }
                : { left: x, top: base - (stackTop(k) / top) * room, width: cw, height: Math.max(2, (p.value / top) * room - 2) };
              return on
                ? <button key={p.key} type="button" className="pc open" style={{ ...lookStyle(p.look), ...box }} onClick={p.onOpen} aria-label={`${p.name}: ${full(p.value)}${p.move ? `, ${p.move}` : ""}`} {...tip(tipOf(p.name, full(p.value), p.extra, p.move))}><Inside p={p} w={box.width} h={box.height} words={w} /></button>
                : <span key={p.key} className="pc" style={{ ...lookStyle(p.look), ...box }} aria-hidden />;
            })}
            {holes.map((o, k) => {
              const y = base - h - holeH.slice(0, k + 1).reduce((s, v) => s + v, 0), oh = holeH[k] - 4;
              return (
                <button key={o.key} type="button" className="hole" style={{ left: x, top: y + 2, width: cw, height: oh }} aria-label={o.aria} onClick={o.onAdd} {...tip(tipOf(o.aria))}>
                  {(on || cw >= 16) && <Plus size={18} aria-hidden />}
                  {on && oh >= 44 && <b>{oh >= 70 ? o.label : o.short}</b>}{on && oh >= 84 && <small>{o.note}</small>}
                </button>
              );
            })}
            {markY !== null && <span className="mark" style={{ left: x + cw * 0.08, width: cw * 0.84, top: markY - 1.5 }} aria-hidden />}
            {total > 0 && (on || (!phone && !holes.length)) && (
              <span className={`sum ${on ? "on" : ""}`} style={{ left: on ? x : x - 12, width: on ? cw : cw + 24, top: sumTop - (on ? 31 : 21) }} aria-hidden>{on ? full(total) : money(total)}</span>
            )}
          </div>
        );
      })}
      {layer}
    </div>
  );
}
