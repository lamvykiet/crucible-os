"use client";

import { useMemo } from "react";
import { Archive, Banknote, CreditCard, Landmark, Pencil, Wallet, type LucideIcon } from "lucide-react";
import { GlassCard } from "@/components/charts/GlassCard";
import { dmy } from "@/lib/dayNav";
import { en } from "@/lib/plural";
import { cutOf, monthOf, monthsBack, type LedgerRow } from "@/lib/explore";
import { lookStyle, paint, Tile, type Look, type LookOf } from "./look";
import { Barcode, Gauge, Trio } from "./parts";
import Pills from "./Pills";
import { tipOf } from "./tip";
import { capital, type Words } from "./words";

/**
 * Tab Tài khoản. App không nối ngân hàng: số dư = số đầu kỳ người dùng nhập cộng dồn các
 * giao dịch đã gắn vào tài khoản đó. Khoản nào chưa gắn thì phải nói ra, vì số dư còn lệch.
 */
export interface AccountBalance {
  id: string; name: string; kind: string; bank: string | null; last4: string | null; status: string; notes: string | null;
  openingBalance: number; openingDate: string | null; balance: number; creditLimit: number | null; available: number | null;
  utilization: number | null; statementDay: number | null; dueDay: number | null; txCount: number; lastTxDate: string | null;
}
export interface AccountTotals { cash: number; cardDebt: number; net: number; creditLimit: number; creditAvailable: number }

const KIND_ICON: Record<string, LucideIcon> = { bank: Landmark, credit_card: CreditCard, ewallet: Wallet, cash: Banknote };
/** Màu theo tài khoản (như khung Phân tích), ký hiệu theo loại. */
export const accountLook = (a: AccountBalance, look: LookOf): Look => ({ ...look("account", a.id), icon: KIND_ICON[a.kind] ?? Wallet });

export function AccountHero({ totals: s, unlinked, words: w }: { totals: AccountTotals; unlinked: number; words: Words }) {
  const { t, money, full } = w;
  const part = s.cash > 0 ? s.cardDebt / s.cash : s.cardDebt > 0 ? 1 : 0;
  const pc = Math.round(part * 100);
  const title = s.net < 0 ? t("Card debt is more than the cash you have", "Dư nợ thẻ lớn hơn số tiền đang có")
    : s.cardDebt > 0 ? t("Really yours after card debt", "Thực có sau khi trừ nợ thẻ")
    : t("All of it is yours, no card debt", "Tất cả là của bạn, không nợ thẻ");
  return (
    <GlassCard variant="solid" className="fs-hero fs-w5">
      <h2 className="fs-h">{title}</h2>
      <div className="fs-big">{full(s.net).replace(/\s*₫$/, "")}<small> ₫</small></div>
      <p className="fs-sub fs-vs">{unlinked > 0
        ? t(`${en(unlinked, "transaction")} not linked to an account, so not counted here.`, `Còn ${unlinked} giao dịch chưa gắn tài khoản nên chưa tính vào đây.`)
        : t("Every transaction is linked to an account.", "Mọi giao dịch đều đã gắn tài khoản.")}</p>
      <Barcode part={part} label={t(`Card debt equals ${pc}% of your cash`, `Dư nợ thẻ bằng ${pc}% tiền đang có`)} />
      <div className="fs-codel"><span>{t("Card debt equals", "Dư nợ thẻ bằng")} <b>{pc}%</b> {t("of your cash", "tiền đang có")}</span></div>
      <Trio items={[
        [t("Cash and bank", "Tiền mặt, ngân hàng"), money(s.cash)],
        [t("Card debt", "Dư nợ thẻ"), money(s.cardDebt)],
        s.creditLimit > 0 ? [t(`Credit left of ${money(s.creditLimit)}`, `Hạn mức còn, trên ${money(s.creditLimit)}`), money(s.creditAvailable)] : null,
      ]} />
    </GlassCard>
  );
}

const MONTHS = 6;
/** Tiền ra theo tháng và tài khoản; gồm cả trả gốc nợ vì tiền đó cũng rời tài khoản. */
export function useFlow(rows: LedgerRow[], month: string) {
  return useMemo(() => {
    const months = monthsBack(month, MONTHS);
    const by = new Map<string, number[]>();
    for (const r of rows) {
      const i = r.kind === "income" ? -1 : months.indexOf(monthOf(r.date));
      if (i < 0) continue;
      const list = by.get(r.account) ?? months.map(() => 0);
      list[i] += r.amount;
      by.set(r.account, list);
    }
    return { months, by };
  }, [rows, month]);
}
export type Flow = ReturnType<typeof useFlow>;

export function FlowCard({ flow, month, today, words: w, look }: { flow: Flow; month: string; today: string; words: Words; look: LookOf }) {
  const { t, money, full, keyName } = w;
  const { months, by } = flow;
  const keys = [...by].sort((a, b) => b[1].reduce((x, y) => x + y, 0) - a[1].reduce((x, y) => x + y, 0)).map(([k]) => k);
  const now = months.length - 1;
  const top = keys.reduce<string | null>((a, k) => (by.get(k)![now] > (a === null ? 0 : by.get(a)![now]) ? k : a), null);
  const sum = (i: number) => keys.reduce((a, k) => a + Math.max(0, by.get(k)![i]), 0);
  const name = (k: string) => keyName("out", "account", k);
  const title = top !== null ? t(`${name(top)} paid the most in ${w.month(month)}: ${money(by.get(top)![now])}`, `${capital(w.month(month))} chi nhiều nhất qua ${name(top)}: ${money(by.get(top)![now])}`)
    : t(`No money out yet in ${w.month(month)}`, `${capital(w.month(month))} chưa có khoản tiền ra nào`);
  return (
    <GlassCard className="fs-w7">
      <h2 className="fs-h">{title}</h2>
      <p className="fs-sub">{t("Money out each month, by the account that paid. Loan principal included.", "Tiền ra mỗi tháng, chia theo tài khoản trả. Tính cả trả gốc nợ.")}</p>
      <p className="fs-keys">{keys.map((k) => <span key={k}><i style={{ background: paint(look("account", k)) }} />{name(k)}</span>)}</p>
      <Pills
        height={190} label={title}
        data={months.map((m, i) => {
          const cut = cutOf(m, today);
          return {
            key: m, value: sum(i), label: sum(i) > 0 ? money(sum(i)) : "", on: i === now, part: cut !== null,
            x: <>{w.monthShort(m)}{cut !== null && <small>{t(`to day ${cut}`, `đến ${cut}`)}</small>}</>,
            layers: keys.map((k) => ({ value: Math.max(0, by.get(k)![i]), color: paint(look("account", k)) })),
            tip: tipOf(w.monthYear(m), full(sum(i)), ...keys.map((k) => by.get(k)![i] !== 0 && `${name(k)}: ${full(by.get(k)![i])}`)),
            aria: `${w.monthYear(m)}: ${full(sum(i))}`,
          };
        })}
      />
    </GlassCard>
  );
}

interface CardProps { account: AccountBalance; look: Look; words: Words; className: string; onEdit: () => void; onClose: () => void }

function Head({ account: a, look, words: { t }, onEdit, onClose }: Omit<CardProps, "className">) {
  return (
    <div className="fs-top" style={lookStyle(look)}>
      <Tile look={look} />
      <div>
        <h3 title={a.name}>{a.name}</h3>
        <p>{[a.bank, a.last4 && `•••• ${a.last4}`].filter(Boolean).join(" ") || (a.kind === "cash" ? t("Cash", "Tiền mặt") : t("No bank set", "Chưa ghi ngân hàng"))}</p>
      </div>
      <span className="act">
        <button type="button" onClick={onEdit} aria-label={t(`Edit ${a.name}`, `Sửa ${a.name}`)}><Pencil size={16} /></button>
        <button type="button" onClick={onClose} aria-label={t(`Close ${a.name}`, `Đóng ${a.name}`)} title={t("Close account", "Đóng tài khoản")}><Archive size={16} /></button>
      </span>
    </div>
  );
}

function lastSeen(a: AccountBalance, { t }: Words) {
  return a.txCount > 0 ? t(`${en(a.txCount, "transaction")}, latest ${a.lastTxDate ? dmy(a.lastTxDate) : ""}`, `${a.txCount} giao dịch, gần nhất ${a.lastTxDate ? dmy(a.lastTxDate) : ""}`)
    : a.openingDate ? t(`Opening balance as of ${dmy(a.openingDate)}, nothing recorded since`, `Số đầu kỳ ngày ${dmy(a.openingDate)}, chưa ghi giao dịch nào sau đó`)
    : t("No transactions recorded yet", "Chưa ghi giao dịch nào");
}

export function CashCard({ flow, ...p }: CardProps & { flow: number[] | undefined }) {
  const { account: a, look, words: w, className } = p;
  const { t, money, full } = w;
  const max = Math.max(1, ...(flow ?? []));
  return (
    <GlassCard className={`${className} fs-item`}>
      <Head {...p} />
      <div className={`fs-fig ${a.balance < 0 ? "bad" : ""}`}>{full(a.balance).replace(/\s*₫$/, "")}<small> ₫</small></div>
      <p className="fs-sub">{lastSeen(a, w)}</p>
      {a.balance < 0 && <p className="fs-sub" style={{ color: "var(--bad-t)", fontWeight: 600 }}>{t("Below zero: an opening balance or a top-up is probably missing.", "Đang âm: có thể thiếu số đầu kỳ hoặc một lần nạp tiền.")}</p>}
      {flow?.some((v) => v > 0) && (
        <div className="fs-mini" style={lookStyle(look)}>
          <div role="img" aria-label={flow.map(money).join(", ")}>{flow.map((v, i) => <i key={i} style={{ height: `${Math.max(8, (Math.max(0, v) / max) * 100)}%` }} />)}</div>
          <p className="fs-sub">{t(`Money out over ${flow.length} months, ${money(flow[flow.length - 1])} this month`, `Tiền ra ${flow.length} tháng, tháng này ${money(flow[flow.length - 1])}`)}</p>
        </div>
      )}
    </GlassCard>
  );
}

/** Mốc các bên chấm điểm tín dụng bắt đầu để ý. */
const WATCH = 0.3;
const HIGH = 0.8;
export function CreditCardCard(p: CardProps) {
  const { account: a, words: w, className } = p;
  const { t, money, full } = w;
  const used = (a.utilization ?? 0) / 100;
  const tone = used > HIGH ? "var(--bad)" : used > WATCH ? "var(--rg-1)" : "var(--acc)";
  return (
    <GlassCard className={`${className} fs-item`}>
      <Head {...p} />
      {a.creditLimit ? (
        <>
          <div className="fs-gauge" role="img" aria-label={t(`${a.utilization}% of the limit used`, `Đã dùng ${a.utilization}% hạn mức`)}>
            <Gauge rate={used} mark={WATCH} tone={tone} />
            <div><b>{a.utilization}<small>%</small></b><p className="fs-sub">{t(`of the ${money(a.creditLimit)} limit used`, `đã dùng, trên ${money(a.creditLimit)}`)}</p></div>
          </div>
          <div className="fs-gaugeby"><p><i aria-hidden />{used > HIGH ? <b style={{ color: "var(--bad-t)" }}>{t("Very close to the limit", "Sắp chạm trần hạn mức")}</b> : used > WATCH ? <b style={{ color: "var(--ink)" }}>{t("Above the 30% mark", "Đã vượt mốc 30%")}</b> : t("Under the 30% mark", "Dưới mốc 30%")}</p></div>
        </>
      ) : <p className="fs-sub fs-noplan">{t("No credit limit set. Add one to see how much is used.", "Chưa đặt hạn mức. Thêm hạn mức để thấy đã dùng bao nhiêu.")}</p>}
      <Trio items={[
        [t("Owed", "Dư nợ"), full(a.balance)],
        a.available !== null ? [t("Available", "Khả dụng"), full(a.available)] : null,
        a.statementDay ? [t("Statement", "Chốt sao kê"), t(`Day ${a.statementDay}`, `Ngày ${a.statementDay}`)] : null,
        a.dueDay ? [t("Due", "Đến hạn"), t(`Day ${a.dueDay}`, `Ngày ${a.dueDay}`)] : null,
      ]} />
      <p className="fs-sub fs-gap">{lastSeen(a, w)}</p>
    </GlassCard>
  );
}

export function ClosedAccounts({ accounts, words: w, look }: { accounts: AccountBalance[]; words: Words; look: LookOf }) {
  if (!accounts.length) return null;
  return (
    <GlassCard className="fs-w12">
      <h2 className="fs-h">{w.t("Closed accounts", "Tài khoản đã đóng")}</h2>
      <ul className="fs-rows">
        {accounts.map((a) => {
          const l = accountLook(a, look);
          return <li key={a.id}><div className="fs-row tx" style={lookStyle(l)}><Tile look={l} /><span className="a"><b>{a.name}</b><span>{lastSeen(a, w)}</span></span><span className="z"><b>{w.full(a.balance)}</b></span></div></li>;
        })}
      </ul>
    </GlassCard>
  );
}
