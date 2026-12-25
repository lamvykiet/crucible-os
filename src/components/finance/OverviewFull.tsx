"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowUpRight, Banknote, CalendarClock, CalendarDays, CreditCard, ListChecks, Receipt, Scale } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useCategories } from "@/lib/useCategories";
import { compactMoney, formatVND } from "@/lib/formatMoney";
import { groupIcon } from "@/lib/groupViz";
import { dm } from "@/lib/vizMoney";
import { en } from "@/lib/plural";
import { CardHead, GlassCard } from "@/components/charts/GlassCard";
import ChartCard from "@/components/charts/ChartCard";
import MetricCard from "@/components/charts/MetricCard";
import SectionHeader from "@/components/charts/SectionHeader";
import NetWorthCard from "./NetWorthCard";

/** Phần `/api/finance/dashboard` mà tab Tổng quan dùng. */
export interface OverviewData {
  month: string;
  monthlyIncome: number;
  /** Trả nợ / thu nhập, %. `null` khi chưa ghi thu nhập. */
  debtServiceRatio: number | null;
  ytdSeries: { name: string; income: number; cashOut: number }[];
  budgetVsActual: { group: string; budget: number; actual: number }[];
  latestMonthWithData: string | null;
  elapsedDays: number;
  daysInMonth: number;
  /** Các ngày trong tháng đã có ít nhất một giao dịch. */
  daysWithData: number[];
  upcoming: { month: string; principal: number; interest: number; payment: number }[];
  unclassified: { type: string; count: number }[];
}
export interface Gaps { missingSubGroup: number; unknownPayment: number; pendingDrafts: number }

interface Draft { id: string; date: string | null; supplier: string | null; categoryGroup: string | null; totalAmount: number | null; createdAt: string }
interface Worth { assets: number; assetCount: number; debt: number; debtCount: number; monthlyPayment: number }
type Band = "good" | "warn" | "bad" | null;

const SECTION = "flex flex-col gap-[var(--block-gap)]";
const mLabel = (k: string) => `${k.slice(5, 7)}/${k.slice(0, 4)}`;

/** Số tiền trong `MetricCard` (thẻ mang `@container`): không xuống dòng, co chữ theo bề ngang thẻ. */
function Fit({ children }: { children: ReactNode }) {
  return <span className="block whitespace-nowrap text-[length:clamp(15px,10.5cqi,1em)]">{children}</span>;
}

/** Bao nhiêu là ổn: con số trần không nói được, nên mỗi tỷ lệ mang ngưỡng của nó. */
const band = (v: number | null, good: number, warn: number, lowerIsBetter: boolean): Band =>
  v === null ? null
  : lowerIsBetter ? (v <= good ? "good" : v <= warn ? "warn" : "bad")
  : v >= good ? "good" : v >= warn ? "warn" : "bad";

/**
 * Phần chỉ có ở chế độ Đầy đủ của Tổng quan: những thứ bảng Phân tích KHÔNG trả lời được.
 * Hoá đơn chờ duyệt · tài sản ròng 12 tháng · tài sản và nợ · bốn tỷ lệ sức khoẻ · còn thiếu gì.
 */
export default function OverviewFull({ data, month, isCurrentMonth, refreshKey, gaps, blankDays, daysToCheck, onNavigate, onReview, onIncomplete }: {
  data: OverviewData;
  month: string;
  isCurrentMonth: boolean;
  refreshKey: number;
  gaps: Gaps;
  blankDays: number[];
  daysToCheck: number;
  onNavigate?: (tab: string) => void;
  onReview: () => void;
  onIncomplete: () => void;
}) {
  const { t, language } = useLanguage();
  const { label } = useCategories();
  const money = (n: number) => compactMoney(n, language === "vi");

  const [drafts, setDrafts] = useState<Draft[]>([]);
  useEffect(() => {
    const c = new AbortController();
    // Hỏng thì ẩn thẻ này; số bản nháp vẫn được báo ở "Việc cần xem".
    fetch("/api/finance/transaction/drafts", { signal: c.signal })
      .then((r) => r.json())
      .then((j) => { if (j?.success) setDrafts(j.drafts ?? []); })
      .catch(() => {});
    return () => c.abort();
  }, [refreshKey]);

  // Lấy thẳng từ hai API của tab Tài sản và tab Nợ, không tính lại khấu hao và dư nợ ở đây.
  const [worth, setWorth] = useState<Worth | "err" | null>(null);
  useEffect(() => {
    const c = new AbortController();
    Promise.all([
      fetch("/api/finance/assets", { signal: c.signal }).then((r) => r.json()),
      fetch(`/api/finance/debts?month=${month}`, { signal: c.signal }).then((r) => r.json()),
    ])
      .then(([a, d]) => setWorth(a?.success && d?.success
        ? {
            assets: a.data?.totals?.worth || 0, assetCount: a.data?.totals?.count || 0,
            debt: d.data?.totalOutstanding || 0, debtCount: d.data?.active || 0, monthlyPayment: d.data?.monthlyPayment || 0,
          }
        : "err"))
      .catch(() => { if (!c.signal.aborted) setWorth("err"); });
    return () => c.abort();
  }, [month, refreshKey]);
  const w = worth && worth !== "err" ? worth : null;
  const noWorth = worth === "err" ? t("could not read assets and debts", "chưa đọc được tài sản và nợ") : t("loading…", "đang tải…");

  // Tháng đang chạy bị loại khỏi mọi tỷ lệ: chi tiêu chưa ghi đủ thì ra kết luận đẹp giả.
  const done = (isCurrentMonth ? data.ytdSeries.slice(0, -1) : data.ytdSeries).filter((m) => m.income > 0 || m.cashOut > 0);
  const income = done.reduce((a, m) => a + m.income, 0);
  const out = done.reduce((a, m) => a + m.cashOut, 0);
  const avgIncome = done.length ? income / done.length : 0;
  const saved = income > 0 ? Math.round(((income - out) / income) * 100) : null;
  const over = done.filter((m) => m.cashOut > m.income).length;
  // Theo LỊCH trả nợ, không theo số đã ghi: tháng chưa kịp ghi sẽ ra 0% xanh giả.
  const dti = w && avgIncome > 0 ? Math.round((w.monthlyPayment / avgIncome) * 100) : null;
  const leverage = w && w.assets > 0 ? Math.round((w.debt / w.assets) * 100) : null;
  const noIncome = t("no income in the last 12 months", "12 tháng qua chưa ghi thu nhập");

  // Ngưỡng theo thông lệ cho vay tiêu dùng.
  const health: { key: string; label: string; hint: string; display: string; band: Band; note: string }[] = [
    {
      key: "dti", label: t("Debt payments vs income", "Trả nợ trên thu nhập"), hint: t("safe under 36%", "an toàn dưới 36%"),
      display: dti === null ? "—" : `${dti}%`, band: band(dti, 36, 50, true),
      note: !w ? noWorth : avgIncome === 0 ? noIncome
        : t(`${formatVND(w.monthlyPayment)} due each month against ${formatVND(Math.round(avgIncome))} average income`, `phải trả ${formatVND(w.monthlyPayment)}/tháng trên thu nhập bình quân ${formatVND(Math.round(avgIncome))}`),
    },
    {
      key: "savings", label: t("Savings rate, 12 months", "Tỷ lệ tiết kiệm 12 tháng"), hint: t("healthy above 20%", "khoẻ khi trên 20%"),
      display: saved === null ? "—" : `${saved}%`, band: band(saved, 20, 10, false),
      note: saved === null ? noIncome
        : saved < 0 ? t(`cash out exceeded income by ${formatVND(out - income)}`, `tiền ra vượt thu nhập ${formatVND(out - income)}`)
        : t("income kept after all cash out", "phần thu nhập giữ lại sau mọi khoản tiền ra"),
    },
    {
      key: "leverage", label: t("Debt vs assets", "Dư nợ trên tài sản"), hint: t("safe under 50%", "an toàn dưới 50%"),
      display: leverage === null ? "—" : `${leverage}%`, band: band(leverage, 50, 80, true),
      note: !w ? noWorth : leverage === null ? t("no assets recorded yet", "chưa ghi tài sản nào")
        : t(`${formatVND(w.debt)} owed against ${formatVND(w.assets)} owned`, `nợ ${formatVND(w.debt)} trên tài sản ${formatVND(w.assets)}`),
    },
    {
      key: "over", label: t("Months spending beat income", "Số tháng chi vượt thu"), hint: t("finished months only", "chỉ tính tháng đã trọn"),
      display: done.length ? `${over}/${done.length}` : "—", band: done.length ? band(Math.round((over / done.length) * 100), 25, 50, true) : null,
      note: done.length ? t("cash out above income, including principal", "tiền ra vượt thu nhập, đã tính cả trả gốc") : t("not enough history yet", "chưa đủ dữ liệu"),
    },
  ];
  const rated = health.filter((r) => r.band !== null);
  const good = rated.filter((r) => r.band === "good").length;
  const bandWord = { good: t("on target", "đạt"), warn: t("watch", "cần chú ý"), bad: t("off target", "chưa đạt") };
  const bandColor = { good: "text-[var(--color-success)]", warn: "text-[var(--color-text)]", bad: "text-[var(--color-error)]" };

  // Có ngân sách mà quá nửa tháng vẫn bằng 0: gần như luôn là thiếu ghi, không phải không tiêu.
  const silent = daysToCheck / (data.daysInMonth || 31) > 0.5 ? data.budgetVsActual.filter((b) => b.budget > 0 && b.actual === 0) : [];
  const gapTotal = gaps.missingSubGroup + gaps.unknownPayment + gaps.pendingDrafts;
  const toFill = gapTotal > 0 || silent.length > 0 || data.unclassified.length > 0;
  const cards = 1 + (data.upcoming.length > 0 ? 1 : 0) + (toFill ? 1 : 0);
  const draftBlank = drafts.filter((d) => !d.totalAmount).length;

  const nav = (tab: string, name: string) => (
    <button type="button" onClick={() => onNavigate?.(tab)} className="c-btn c-btn-secondary c-btn-sm min-h-11 md:min-h-9">
      {name} <ArrowUpRight size={14} aria-hidden />
    </button>
  );
  const fillRow = "flex items-center justify-between gap-3 px-3 min-h-11 text-[var(--color-text-muted)]";

  return (
    <>
      {drafts.length > 0 && (
        <GlassCard className="fin-pend">
          <CardHead serif title={t(`${en(drafts.length, "receipt")} waiting, not in the ledger yet`, `${drafts.length} hoá đơn chờ duyệt, chưa vào sổ`)} />
          <div className="ov-list">
            {[...drafts].reverse().slice(0, 3).map((d) => {
              const Icon = d.categoryGroup ? groupIcon(d.categoryGroup) : Receipt;
              return (
                <button key={d.id} type="button" className="ov-li" onClick={onReview}>
                  <span className="c-tile lg c-tc5"><Icon aria-hidden /></span>
                  <div className="g">
                    <div className="p">{d.supplier || t("Unknown merchant", "Chưa rõ nơi chi")}</div>
                    <div className="s">{dm(d.date ?? d.createdAt)}{d.categoryGroup ? ` · ${t("suggested", "gợi ý")} ${label(d.categoryGroup)}` : ""}</div>
                  </div>
                  <div className="r">{d.totalAmount ? formatVND(d.totalAmount) : t("No amount", "Chưa có số tiền")}</div>
                </button>
              );
            })}
          </div>
          <div className="fin-psum">
            <span>
              {t("Not counted in this month's spending", "Chưa tính vào chi tháng này")}
              {draftBlank > 0 && ` · ${t(`${draftBlank} without an amount`, `${draftBlank} chưa đọc được số tiền`)}`}
            </span>
            <b>{formatVND(drafts.reduce((a, d) => a + (d.totalAmount ?? 0), 0))}</b>
          </div>
          <button type="button" className="c-btn c-btn-primary fin-wide" onClick={onReview}>
            {drafts.length > 1 ? t(`Review all ${drafts.length} receipts`, `Duyệt cả ${drafts.length} hoá đơn`) : t("Review it", "Duyệt hoá đơn")}
          </button>
        </GlassCard>
      )}

      {/* Nút "Dựng lại từ dữ liệu" của lịch sử tài sản ròng nằm trong thẻ này. */}
      <NetWorthCard refreshKey={refreshKey} />

      {w && (w.assets > 0 || w.debt > 0) && (
        <section className={SECTION}>
          <SectionHeader
            icon={<Scale size={20} />}
            title={t("Assets & Debt", "Tài sản & Nợ")}
            actions={onNavigate && <>{nav("assets", t("Assets", "Tài sản"))}{nav("debts", t("Debts", "Nợ"))}</>}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard className="@container" icon={<Banknote size={18} />} label={t("Assets today", "Tài sản hôm nay")} value={<Fit>{formatVND(w.assets)}</Fit>} note={`${w.assetCount} ${t("items after depreciation, cash not included", "món, đã trừ khấu hao, chưa gồm tiền ở tài khoản")}`} />
            <MetricCard className="@container" icon={<CreditCard size={18} />} label={t("Loans outstanding", "Dư nợ khoản vay")} value={<Fit>{formatVND(w.debt)}</Fit>} note={`${w.debtCount} ${t("loans still running, card balances not included", "khoản đang trả, chưa gồm nợ thẻ")}`} />
            <MetricCard
              className="@container" icon={<CalendarClock size={18} />} label={t("Repayment / month", "Trả nợ mỗi tháng")} value={<Fit>{formatVND(w.monthlyPayment)}</Fit>}
              note={data.monthlyIncome > 0
                ? t(`${Math.round((w.monthlyPayment / data.monthlyIncome) * 100)}% of this month's income`, `${Math.round((w.monthlyPayment / data.monthlyIncome) * 100)}% thu nhập tháng này`)
                : t("no income recorded this month", "chưa ghi thu nhập tháng này")}
            />
          </div>
        </section>
      )}

      <ChartCard
        title={!rated.length ? t("Financial health", "Sức khoẻ tài chính")
          : good === rated.length ? t(`All ${rated.length} ratios are within their thresholds`, `Cả ${rated.length} tỷ lệ đều trong ngưỡng`)
          : t(`${good} of ${rated.length} ratios are within their thresholds`, `${good}/${rated.length} tỷ lệ đang trong ngưỡng`)}
        subtitle={t("Financial health · each line carries the threshold a lender would use", "Sức khoẻ tài chính · mỗi dòng kèm ngưỡng mà bên cho vay vẫn dùng để thẩm định")}
      >
        <ul className="grid lg:grid-cols-2 lg:gap-x-10">
          {health.map((r) => (
            <li key={r.key} className="py-3 border-t border-[var(--sep)] flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[var(--color-text)]">{r.label}</p>
                <p className="text-xs text-[var(--color-text-faint)] mt-0.5">{r.note}</p>
              </div>
              <div className="flex-none text-right">
                <div className={`c-metric-value-sm ${r.band ? bandColor[r.band] : "text-[var(--color-text-faint)]"}`}>{r.display}</div>
                <div className="text-xs text-[var(--color-text-faint)] mt-0.5">
                  {r.band && <b className="text-[var(--color-text-muted)]">{bandWord[r.band]} · </b>}{r.hint}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </ChartCard>

      <div className={`grid grid-cols-1 gap-6 items-start ${cards === 3 ? "lg:grid-cols-3" : cards === 2 ? "lg:grid-cols-2" : ""}`}>
        {/* Lỗ hổng khó tự nhận ra nhất: mọi biểu đồ vẫn vẽ đẹp trên phần dữ liệu ít ỏi. */}
        <MetricCard
          size="sm" icon={<CalendarDays size={16} />} label={t("Days not recorded", "Ngày chưa ghi sổ")} tone={blankDays.length === 0 ? "good" : "neutral"}
          value={<>{blankDays.length}<span className="text-base text-[var(--color-text-faint)]">/{daysToCheck}</span></>}
          note={blankDays.length === 0 ? t("Every day so far has at least one record.", "Mọi ngày đã qua đều có ít nhất một khoản.") : t("days with nothing recorded", "ngày không có khoản nào")}
        >
          {blankDays.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {blankDays.map((d) => (
                <span key={d} className="min-w-8 h-8 px-2 flex items-center justify-center rounded-lg bg-[var(--color-surface-2)] text-xs font-bold text-[var(--color-text-muted)] tabular-nums">{d}</span>
              ))}
            </div>
          )}
        </MetricCard>

        {/* Theo lịch trả từng kỳ, không theo `Debt.monthlyPayment`: kỳ thật đổi theo số ngày và dư nợ. */}
        {data.upcoming.length > 0 && (
          <MetricCard
            className="@container" size="sm" icon={<CalendarClock size={16} />} label={t("Debt coming due", "Sắp phải trả nợ")} aside={mLabel(data.upcoming[0].month)}
            value={<Fit>{formatVND(data.upcoming[0].payment)}</Fit>}
            note={<span className="tabular-nums">{t("principal", "gốc")} {money(data.upcoming[0].principal)} + {t("interest", "lãi")} {money(data.upcoming[0].interest)}</span>}
          >
            <ul className="flex flex-col gap-1.5">
              {data.upcoming.slice(0, 6).map((u) => (
                <li key={u.month} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-[var(--color-text-muted)] tabular-nums">{mLabel(u.month)}</span>
                  <span className="font-bold tabular-nums whitespace-nowrap text-[var(--color-text)]">{formatVND(u.payment)}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-[var(--color-text-faint)]">
              {t(`next ${Math.min(6, data.upcoming.length)} months`, `${Math.min(6, data.upcoming.length)} tháng tới`)}:{" "}
              <b className="tabular-nums whitespace-nowrap text-[var(--color-text)]">{formatVND(data.upcoming.slice(0, 6).reduce((s, u) => s + u.payment, 0))}</b>
            </p>
          </MetricCard>
        )}

        {toFill && (
          <MetricCard
            size="sm" icon={<ListChecks size={16} />} label={t("Data to fill in", "Dữ liệu cần bổ sung")}
            value={gapTotal} note={t("items across the whole ledger", "mục, tính trên toàn bộ sổ")}
          >
            <ul className="flex flex-col gap-1.5 text-sm">
              {gaps.missingSubGroup > 0 && (
                <li>
                  <button type="button" onClick={onIncomplete} className="w-full text-left flex items-center justify-between gap-3 rounded-xl px-3 min-h-11 bg-[var(--color-surface-2)] hover:bg-[var(--color-border)] transition-colors text-[var(--color-text)]">
                    <span>{t("missing sub-category", "thiếu danh mục con")}</span>
                    <span className="flex items-center gap-1.5 font-bold tabular-nums">{gaps.missingSubGroup} <ArrowUpRight size={14} className="text-[var(--color-text-faint)]" aria-hidden /></span>
                  </button>
                </li>
              )}
              {gaps.unknownPayment > 0 && (
                <li className={fillRow}><span>{t("payment method unknown", "chưa rõ cách thanh toán")}</span><span className="font-bold tabular-nums">{gaps.unknownPayment}</span></li>
              )}
              {gaps.pendingDrafts > 0 && (
                <li className={fillRow}><span>{t("scanned receipts awaiting review", "hoá đơn quét chờ duyệt")}</span><span className="font-bold tabular-nums">{gaps.pendingDrafts}</span></li>
              )}
            </ul>
            {silent.length > 0 && (
              <p className="text-xs text-[var(--color-text-muted)]">
                {t("Budgeted but nothing spent yet, likely unrecorded: ", "Có ngân sách mà chưa chi đồng nào, nhiều khả năng là chưa ghi: ")}
                <b>{silent.map((b) => label(b.group)).join(", ")}</b>
              </p>
            )}
            {data.unclassified.length > 0 && (
              <p className="text-xs text-[var(--color-text-muted)]">
                {t("Not counted as income or spending this month: ", "Không tính vào thu chi tháng này: ")}
                {data.unclassified.map((u) => `${u.type} (${u.count})`).join(", ")}
              </p>
            )}
          </MetricCard>
        )}
      </div>
    </>
  );
}
