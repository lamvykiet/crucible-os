"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { sendDebt } from "@/lib/debtApi";
import { refreshWorkQueue } from "@/lib/useWorkQueue";
import { thisMonthLocalIso, todayLocalIso } from "@/lib/localDate";
import PageIntro from "@/components/PageIntro";
import { PageActions } from "@/components/Scene";
import CustomMonthPicker from "@/components/ui/CustomMonthPicker";
import { GlassCard } from "@/components/charts/GlassCard";
import DebtModal from "./DebtModal";
import DebtSettleModal from "./DebtSettleModal";
import DebtScheduleModal from "./DebtScheduleModal";
import LoadFailed from "./LoadFailed";
import PeriodComparison from "./PeriodComparison";
import { DebtHero, DebtRoad, DueCard, InterestByYear, LoanCard, NextPayments, PaidOnTime, type DebtAnalysis, type DueItem, type LoanBasics } from "./explore/debtCards";
import More from "./explore/More";
import { useWords } from "./explore/words";

const NO_ACCOUNTS: Record<string, string> = {};

interface DebtsData {
  totalOutstanding: number;
  monthlyPayment: number;
  principalPaid: number;
  active: number;
  settled: number;
  dueThisMonth: DueItem[];
  debtsList: LoanBasics[];
  hasData: boolean;
}

const EMPTY: DebtsData = {
  totalOutstanding: 0,
  monthlyPayment: 0,
  principalPaid: 0,
  active: 0,
  settled: 0,
  dueThisMonth: [],
  debtsList: [],
  hasData: false,
};

/** Phân tích đọc từ lịch trả nợ. `null` = đang tải, "err" = hỏng. */
function useAnalysis(refreshKey: number) {
  const [res, setRes] = useState<DebtAnalysis | "err" | null>(null);
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/finance/debts/analysis", { signal: c.signal })
      .then((r) => r.json())
      .then((j) => setRes(j?.success ? (j.data as DebtAnalysis) : "err"))
      .catch(() => { if (!c.signal.aborted) setRes("err"); });
    return () => c.abort();
  }, [refreshKey]);
  return res;
}

/**
 * Nợ: ngày hết nợ và phần gốc đã trả, đường dư nợ về 0, kỳ đến hạn của tháng, 12 tháng
 * tới, lãi từng năm, có trả đúng lịch không, rồi từng khoản kèm nút ghi trả và lịch.
 */
export default function DebtsTab() {
  const { t } = useLanguage();
  const [selectedMonth, setSelectedMonth] = useState(() => thisMonthLocalIso());
  const [refreshKey, setRefreshKey] = useState(0);
  const [scheduleFor, setScheduleFor] = useState<{ id: string; name: string; filter: "all" | "projected" } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [data, setData] = useState<DebtsData>(EMPTY);
  
  const [failed, setFailed] = useState(false);
  // "new" = thêm, một khoản = sửa.
  const [form, setForm] = useState<LoanBasics | "new" | null>(null);
  const [settling, setSettling] = useState<LoanBasics | null>(null);
  const [actionError, setActionError] = useState<{ id: string; text: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setIsLoading(true);
      try {
        const monthParam = selectedMonth || thisMonthLocalIso();
        const res = await fetch(`/api/finance/debts?month=${monthParam}`, { signal: controller.signal });
        const result = await res.json().catch(() => null);
        if (res.ok && result?.success) {
          setData({ ...EMPTY, ...result.data });
          setFailed(false);
        } else {
          setData(EMPTY);
          setFailed(true);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setData(EMPTY);
          setFailed(true);
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [selectedMonth, refreshKey]);

  const { dueThisMonth, debtsList, hasData } = data;
  const words = useWords(NO_ACCOUNTS);
  const res = useAnalysis(refreshKey);
  const analysis = res && res !== "err" && res.hasData ? res : null;
  const reload = () => {
    setActionError(null);
    setRefreshKey((k) => k + 1);
    refreshWorkQueue();
  };

  const act = async (d: LoanBasics, method: "PUT" | "DELETE", body: Record<string, unknown>) => {
    const failedWith = await sendDebt(method, { id: d.id, ...body }, t);
    if (failedWith) setActionError({ id: d.id, text: failedWith });
    else reload();
  };
  const remove = (d: LoanBasics) => {
    if (!window.confirm(t(
      `Delete "${d.name}"${d.locked ? " and its payment schedule" : ""}? This cannot be undone. Payments already in the ledger stay. If you have paid the loan off, choose "Mark as settled" instead to keep its history.`,
      `Xoá "${d.name}"${d.locked ? " và lịch trả nợ của nó" : ""}? Không hoàn tác được. Các khoản đã trả vẫn nằm trong sổ. Nếu bạn đã trả hết nợ, hãy chọn "Đánh dấu đã tất toán" để giữ lại lịch sử.`,
    ))) return;
    void act(d, "DELETE", {});
  };
  const reopen = (d: LoanBasics) => {
    if (!window.confirm(t(
      `Reopen "${d.name}"? Its balance counts as debt again and the settlement date is cleared.`,
      `Mở lại "${d.name}"? Dư nợ được tính lại vào tổng nợ và ngày tất toán bị bỏ.`,
    ))) return;
    void act(d, "PUT", { action: "reopen" });
  };
  const hasDue = dueThisMonth.length > 0;

  return (
    <div className="space-y-6">
      <PageIntro title={t("Debts & Loans", "Nợ & Khoản vay")} aside={<CustomMonthPicker value={selectedMonth} onChange={setSelectedMonth} />} />
      <PageActions>
        <button type="button" onClick={() => setForm("new")} aria-label={t("Add Debt", "Thêm khoản nợ")} className="c-btn c-btn-primary">
          <Plus size={18} />
          <span className="c-tl">{t("Add Debt", "Thêm khoản nợ")}</span>
        </button>
      </PageActions>

      {form && <DebtModal debt={form === "new" ? null : form} onClose={() => setForm(null)} onSuccess={reload} />}
      {settling && <DebtSettleModal id={settling.id} name={settling.name} onClose={() => setSettling(null)} onDone={reload} />}

      {failed && !isLoading ? (
        <LoadFailed what={t("debts", "khoản nợ")} onRetry={reload} />
      ) : isLoading && !hasData ? (
        <p className="text-sm text-[var(--color-text-faint)]">{t("Loading...", "Đang tải...")}</p>
      ) : !hasData ? (
        <GlassCard>
          <h2 className="fs-h">{t("No debts recorded yet", "Chưa ghi khoản nợ nào")}</h2>
          <p className="fs-sub">{t("Add a loan with its principal, rate and due day to see the payoff date and the interest still to pay.", "Thêm khoản vay kèm gốc, lãi suất và ngày đến hạn để thấy ngày hết nợ và tiền lãi còn phải trả.")}</p>
          <div className="fs-acts"><button type="button" onClick={() => setForm("new")} className="c-btn c-btn-primary"><Plus size={16} /> {t("Add Debt", "Thêm khoản nợ")}</button></div>
        </GlassCard>
      ) : (
        <>
          {res === "err" && <LoadFailed what={t("the debt analysis", "phần phân tích nợ")} onRetry={reload} />}
          <div className="fs-grid">
            {analysis && <DebtHero data={analysis} words={words} />}
            {analysis && <DebtRoad data={analysis} words={words} />}
            <DueCard due={dueThisMonth} month={selectedMonth} today={todayLocalIso()} loans={analysis?.debts ?? []} words={words} className={analysis ? (hasDue ? "fs-w5" : "fs-w12") : "fs-w12"} />
            {analysis && <NextPayments data={analysis} words={words} className={hasDue ? "fs-w7" : "fs-w12"} />}
            {analysis && <InterestByYear data={analysis} words={words} />}
            {analysis && <PaidOnTime data={analysis} words={words} />}
            {debtsList.map((d) => (
              <LoanCard key={d.id} loan={d} more={analysis?.debts.find((x) => x.id === d.id)} words={words} className={debtsList.length === 1 ? "fs-w12" : "fs-w6"} onEdit={() => setForm(d)} onDelete={() => remove(d)} error={actionError?.id === d.id ? actionError.text : null}>
                {d.status === "active" && <button type="button" onClick={() => setScheduleFor({ id: d.id, name: d.name, filter: "projected" })} className="c-btn c-btn-primary c-btn-sm min-h-11">{t("Record Payment", "Ghi nhận thanh toán")}</button>}
                <button type="button" onClick={() => setScheduleFor({ id: d.id, name: d.name, filter: "all" })} className="c-btn c-btn-secondary c-btn-sm min-h-11">{t("Schedule", "Lịch trả nợ")}</button>
                {d.status === "active"
                  ? <button type="button" onClick={() => setSettling(d)} className="c-btn c-btn-secondary c-btn-sm min-h-11">{t("Mark as settled", "Đánh dấu đã tất toán")}</button>
                  : <button type="button" onClick={() => reopen(d)} className="c-btn c-btn-secondary c-btn-sm min-h-11">{t("Reopen", "Mở lại")}</button>}
              </LoanCard>
            ))}
          </div>
          <More title={t("Against earlier periods", "So với các kỳ trước")} note={t("Debt payments and cash out by week, month and year", "Tiền trả nợ và tiền ra theo tuần, tháng, năm")}>
            <PeriodComparison metrics={["debtService", "debtPrincipal", "cashOut"]} refreshKey={refreshKey} />
          </More>
        </>
      )}

      <DebtScheduleModal
        debtId={scheduleFor?.id ?? null}
        debtName={scheduleFor?.name}
        initialFilter={scheduleFor?.filter ?? "all"}
        onClose={() => setScheduleFor(null)}
        onChanged={reload}
      />
    </div>
  );
}
