"use client";

import { useMemo, type ReactNode } from "react";
import { GlassCard } from "@/components/charts/GlassCard";
import { cutOf, dimKey, incomeSource, monthFigures, monthOf, type LedgerRow } from "@/lib/explore";
import { OTHER_LOOK, paint, type LookOf } from "./look";
import { tipOf, useTip, type Tip } from "./tip";
import { capital, shortName, useWidth, type Words } from "./words";

interface Bank { key: string; name: string; full: string; value: number; color: string }
interface Placed extends Bank { top: number; h: number; mid: number; text: number }

const BANK = 10;
const SMALL_SHARE = 0.03;

/** Nhãn không đè nhau: đẩy xuống cho đủ `gap`, rồi kéo ngược lên nếu tràn đáy. */
function spread(list: Placed[], gap: number, bottom: number): Placed[] {
  const down = list.reduce<Placed[]>((acc, b) => [...acc, { ...b, text: Math.max(b.mid, (acc.at(-1)?.text ?? -1e9) + gap) }], []);
  return down.reduceRight<Placed[]>((acc, b) => [{ ...b, text: Math.min(b.text, (acc[0]?.text ?? bottom + gap) - gap) }, ...acc], []);
}

/**
 * Dòng tiền của tháng: tiền từ đâu vào (trái), đi đâu (phải). Bề dày = số tiền. Chi quá
 * thu thì phần thiếu là một nguồn "Tiền có sẵn" màu đỏ rượu, để hai bên luôn cân nhau.
 */
export default function River({ rows, month, today, words: w, lookIn, lookOut, actions }: {
  rows: LedgerRow[]; month: string; today: string; words: Words; lookIn: LookOf; lookOut: LookOf; actions?: ReactNode;
}) {
  const { t, money, keyName } = w;
  const [ref, W] = useWidth<HTMLDivElement>();
  const { on: tip, layer } = useTip();
  const cut = cutOf(month, today);

  const { f, sources, uses, groups } = useMemo(() => {
    const f = monthFigures(rows, month);
    // Trả gốc cùng màu với nhóm nợ, nhạt hơn: cùng một món nợ, nhưng không phải chi tiêu.
    const loan = rows.find((r) => r.kind === "principal")?.group ?? "";
    const ins = new Map<string, number>(), outs = new Map<string, number>();
    for (const r of rows) {
      if (monthOf(r.date) !== month) continue;
      if (r.kind === "income") ins.set(incomeSource(r), (ins.get(incomeSource(r)) ?? 0) + r.amount);
      else if (r.kind !== "principal") outs.set(dimKey("group", r), (outs.get(dimKey("group", r)) ?? 0) + r.amount);
    }
    const bank = (side: "in" | "out") => ([key, value]: [string, number]): Bank => {
      const full = keyName(side, side === "in" ? "source" : "group", key);
      return { key, full, name: shortName(full), value, color: paint(side === "in" ? lookIn("source", key) : lookOut("group", key)) };
    };
    const desc = (m: Map<string, number>) => [...m].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const groups = desc(outs).map(bank("out"));
    // Nhóm hoàn nhiều hơn chi là tiền VÀO.
    const back = [...outs.values()].reduce((a, v) => a + Math.max(0, -v), 0);
    const sources = desc(ins).map(bank("in"));
    if (back > 0) sources.push({ key: "refund", name: t("Refunds", "Hoàn tiền"), full: t("Refunds above spending", "Hoàn nhiều hơn chi"), value: back, color: "var(--rg-6)" });
    if (f.left < 0) sources.push({ key: "savings", name: t("Savings", "Có sẵn"), full: t("Money you already had", "Tiền có sẵn từ trước"), value: -f.left, color: "var(--bad)" });
    const all = sources.reduce((a, s) => a + s.value, 0);
    const tiny = groups.filter((g) => g.value < all * SMALL_SHARE);
    const uses = groups.filter((g) => tiny.length < 2 || !tiny.includes(g));
    if (tiny.length > 1) uses.push({ key: "~", name: t(`${tiny.length} small`, `${tiny.length} nhóm nhỏ`), full: tiny.map((g) => g.name).join(", "), value: tiny.reduce((a, g) => a + g.value, 0), color: paint(OTHER_LOOK) });
    if (f.left > 0) uses.unshift({ key: "left", name: t("Kept", "Giữ lại"), full: t("Kept", "Giữ lại"), value: f.left, color: "var(--acc)" });
    if (f.principal > 0) uses.push({ key: "principal", name: t("Principal", "Trả gốc"), full: t("Loan principal", "Trả gốc nợ"), value: f.principal, color: paint({ ...lookOut("group", loan), shade: 54 }) });
    return { f, sources, uses, groups };
  }, [rows, month, lookIn, lookOut]); // eslint-disable-line react-hooks/exhaustive-deps

  const top = groups[0];
  const title = !top ? t("Where the money went", "Tiền đi về đâu")
    : f.income > 0 && top.value <= f.income
      ? t(`Of every 100 that came in, ${Math.round((top.value / f.income) * 100)} went to ${top.name}`, `Cứ 100 đồng vào thì ${Math.round((top.value / f.income) * 100)} đồng đi vào ${top.name}`)
      : t(`${top.name} is the largest outflow, ${money(top.value)}`, `${top.name} là khoản chi lớn nhất, ${money(top.value)}`);

  return (
    <GlassCard className="fs-w7">
      <h2 className="fs-h">{title}</h2>
      {cut !== null && <p className="fs-sub">{t(`Up to day ${cut}`, `Tính tới ngày ${cut}`)}</p>}
      <div className="fs-river" ref={ref}>
        {W > 0 && sources.length > 0 && uses.length > 0 && <Flow W={W} sources={sources} uses={uses} tip={tip} words={w} month={month} />}
      </div>
      {actions && <div className="fs-foot">{actions}</div>}
      {layer}
    </GlassCard>
  );
}

function Flow({ W, sources, uses, tip, words: w, month }: { W: number; sources: Bank[]; uses: Bank[]; tip: Tip; words: Words; month: string }) {
  const { t, money, full } = w;
  const small = W < 440;
  const H = small ? 340 : 360;
  const total = sources.reduce((a, s) => a + s.value, 0);
  const gap = small ? 14 : 10;
  const k = (H - gap * (Math.max(sources.length, uses.length) - 1)) / total;
  const xl = small ? 88 : 112, xr = W - (small ? 90 : 168), xm = (xl + xr) / 2;
  const trunk = (H - total * k) / 2;
  const place = (list: Bank[]): Placed[] => {
    const start = (H - (total * k + gap * (list.length - 1))) / 2;
    return list.reduce<Placed[]>((acc, b) => {
      const last = acc.at(-1);
      const top = last ? last.top + last.h + gap : start;
      return [...acc, { ...b, top, h: b.value * k, mid: top + (b.value * k) / 2, text: 0 }];
    }, []);
  };
  const L = spread(place(sources), 38, H - 16);
  const R = spread(place(uses), small ? 36 : 24, H - (small ? 16 : 8));
  // Mỗi nhánh nối vào đúng khúc của mình trên thân sông.
  const joint = (list: Placed[], i: number) => trunk + list.slice(0, i).reduce((a, b) => a + b.h, 0);
  const ribbon = (x1: number, a: number, x2: number, b: number, h: number) => {
    const q = (x2 - x1) / 2;
    return `M${x1} ${a}C${x1 + q} ${a} ${x2 - q} ${b} ${x2} ${b}V${b + h}C${x2 - q} ${b + h} ${x1 + q} ${a + h} ${x1} ${a + h}Z`;
  };
  const share = (v: number) => `${Math.round((v / total) * 100)}%`;
  const max = small ? 12 : 20;
  const cutName = (s: string) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
  return (
    <svg height={H} role="img" aria-label={`${capital(w.month(month))}. ${t("In", "Vào")}: ${sources.map((s) => `${s.full} ${money(s.value)}`).join(", ")}. ${t("Out", "Ra")}: ${uses.map((s) => `${s.full} ${money(s.value)}`).join(", ")}`}>
      <defs>
        {L.map((s, i) => <linearGradient key={s.key} id={`fs-l${i}`}><stop offset="0" stopColor={s.color} stopOpacity={0.9} /><stop offset="1" stopColor="var(--acc)" stopOpacity={0.55} /></linearGradient>)}
        {R.map((s, i) => <linearGradient key={s.key} id={`fs-r${i}`}><stop offset="0" stopColor="var(--acc)" stopOpacity={0.55} /><stop offset="1" stopColor={s.color} stopOpacity={0.9} /></linearGradient>)}
      </defs>
      {L.map((s, i) => (
        <g key={s.key} {...tip(tipOf(s.full, full(s.value), t(`${share(s.value)} of money in`, `${share(s.value)} tiền vào`)))}>
          <path className="fs-rib" d={ribbon(xl + BANK, s.top, xm - 7, joint(L, i), s.h)} fill={`url(#fs-l${i})`} />
          <rect x={xl} y={s.top} width={BANK} height={Math.max(s.h, 4)} rx={Math.min(5, s.h / 2 + 1)} fill={s.color} />
          <text x={xl - 9} y={s.text - 3} textAnchor="end">{cutName(s.name)}</text>
          <text className="s" x={xl - 9} y={s.text + 14} textAnchor="end">{money(s.value)}</text>
        </g>
      ))}
      {R.map((s, i) => (
        <g key={s.key} {...tip(tipOf(s.full, full(s.value), t(`${share(s.value)} of money in`, `${share(s.value)} tiền vào`)))}>
          <path className="fs-rib" d={ribbon(xm + 7, joint(R, i), xr - BANK, s.top, s.h)} fill={`url(#fs-r${i})`} />
          <rect x={xr - BANK} y={s.top} width={BANK} height={Math.max(s.h, 4)} rx={Math.min(5, s.h / 2 + 1)} fill={s.color} />
          <text x={xr + 9} y={small ? s.text - 3 : s.text + 5}>{cutName(s.name)}</text>
          {small ? <text className="s" x={xr + 9} y={s.text + 13}>{money(s.value)}</text> : <text className="s" x={W} y={s.text + 5} textAnchor="end">{money(s.value)}</text>}
        </g>
      ))}
      <rect x={xm - 7} y={trunk} width={14} height={total * k} rx={7} fill="var(--acc)" />
    </svg>
  );
}
