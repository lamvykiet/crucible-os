"use client";

import { useState } from "react";
import { ArrowDownLeft, CalendarX } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import CustomMonthPicker from "@/components/ui/CustomMonthPicker";
import PageIntro from "@/components/PageIntro";
import { thisMonthLocalIso, todayLocalIso } from "@/lib/localDate";
import { firstMonth, type LedgerRow } from "@/lib/explore";
import { useExplore, useMonthBudget } from "@/lib/useExplore";
import TransactionModal from "./TransactionModal";
import PendingReviewButton from "./PendingReviewButton";
import LoadFailed from "./LoadFailed";
import IncomeCareer from "./IncomeCareer";
import { IncomeHero } from "./explore/heroes";
import { GoalCard, PaydayCard, SixMonths } from "./explore/incomeCards";
import Stage from "./explore/Stage";
import { useLook } from "./explore/look";
import AcrossYears from "./explore/AcrossYears";
import More from "./explore/More";
import { useWords } from "./explore/words";

const NO_ROWS: LedgerRow[] = [];
const NO_ACCOUNTS: Record<string, string> = {};

/**
 * Thu nhập (duyệt 25/12/2026, demo `thiet-ke/finance-2027/`): tổng tháng và mục tiêu ·
 * vòng mục tiêu (chưa đặt thì 6 tháng) · khung Phân tích · lịch tiền về · hai mục thu gọn
 * cần cả lịch sử: nơi đã làm, và nhiều năm.
 */
export default function IncomeTab() {
  const { t } = useLanguage();
  const today = todayLocalIso();
  const [month, setMonth] = useState(() => thisMonthLocalIso());
  const [refreshKey, setRefreshKey] = useState(0);
  const [adding, setAdding] = useState(false);
  const bump = () => setRefreshKey((k) => k + 1);

  const { book, failed } = useExplore(refreshKey);
  const budgets = useMonthBudget("income", month, refreshKey);
  const rows = book?.rows ?? NO_ROWS;
  const accounts = book?.accounts ?? NO_ACCOUNTS;
  const words = useWords(accounts);
  const look = useLook(rows, "in", accounts, words.vi);

  const start = book ? firstMonth(book.rows, "in") : null;
  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageIntro
        title={t("Income", "Thu nhập")}
        aside={
          <>
            <CustomMonthPicker value={month} onChange={setMonth} />
            <PendingReviewButton refreshKey={refreshKey} onProcessed={bump} />
          </>
        }
      />
      <TransactionModal isOpen={adding} onClose={() => setAdding(false)} onSuccess={bump} defaultType="Income" />

      {failed ? (
        <LoadFailed what={t("income", "thu nhập")} onRetry={bump} />
      ) : !book ? (
        <p className="text-sm text-[var(--color-text-faint)]">{t("Loading...", "Đang tải...")}</p>
      ) : !start ? (
        <div className="c-glass c-gcard items-center gap-2 text-center">
          <CalendarX size={24} className="text-[var(--color-text-faint)]" aria-hidden />
          <h3 className="c-h5 text-[var(--color-text)]">{t("No income recorded yet", "Chưa ghi khoản thu nhập nào")}</h3>
          <p className="text-sm text-[var(--color-text-muted)] max-w-xl">
            {t("Record a salary or any other income to see where the money comes from and how it changes over time.", "Ghi một khoản lương hoặc khoản thu bất kỳ để thấy tiền về từ đâu và thay đổi ra sao theo thời gian.")}
          </p>
          <button type="button" onClick={() => setAdding(true)} className="mt-3 c-btn c-btn-primary">
            <ArrowDownLeft size={16} aria-hidden /> {t("Add Income", "Thêm thu nhập")}
          </button>
        </div>
      ) : (
        <>
          <div className="fs-grid">
            <IncomeHero rows={rows} month={month} today={today} words={words} budgets={budgets} />
            {budgets?.length
              ? <GoalCard goals={budgets} words={words} />
              : <SixMonths side="in" rows={rows} month={month} today={today} onMonth={setMonth} words={words} />}
            <Stage side="in" book={book} month={month} today={today} words={words} onMonth={setMonth} />
            <PaydayCard rows={rows} month={month} today={today} words={words} look={look} onMonth={setMonth} />
          </div>
          <More title={t("Workplaces and pay at each", "Nơi làm việc và lương qua từng nơi")} note={t("The whole history, not the selected month", "Toàn bộ lịch sử, không phụ thuộc tháng đang chọn")}>
            <IncomeCareer refreshKey={refreshKey} />
          </More>
          <More title={t("Across the years", "Nhìn qua nhiều năm")} note={t("Total per year, which months usually pay best", "Tổng từng năm, tháng nào thường thu cao")}>
            <AcrossYears side="in" rows={rows} month={month} today={today} words={words} />
          </More>
        </>
      )}
    </div>
  );
}
