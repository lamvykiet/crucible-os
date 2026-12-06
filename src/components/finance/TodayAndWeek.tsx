"use client";

import type { ReactNode } from "react";
import { CalendarDays } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import SectionHeader from "@/components/charts/SectionHeader";
import DayTransactionsCard from "./DayTransactionsCard";
import SamePeriodCard from "./SamePeriodCard";
import WeekPanel from "./WeekPanel";

/**
 * Hai khối ĐẦU TIÊN của Tài chính › Tổng quan và Chi tiêu (chủ dự án 06–07/12/2026):
 *  1. Ngày: danh sách khoản (trái) + so với cùng ngày tháng trước theo nhóm (phải).
 *  2. Tuần: `WeekPanel` (gọn) — thẻ theo nhóm trong đó so với cùng kỳ tháng trước.
 * Trả về fragment để hai khối là con trực tiếp của khối `space-y-*` của trang.
 *
 * `date`: hôm nay khi xem tháng này; tháng cũ thì ngày cuối có ghi sổ. Khối tuần
 * luôn là tuần đang chạy (WeekPanel tự lấy hôm nay).
 */
export default function TodayAndWeek({
  date,
  isCurrent,
  refreshKey,
  onAdd,
  weekActions,
  empty,
}: {
  date: string | null;
  isCurrent: boolean;
  refreshKey: number;
  onAdd: () => void;
  weekActions?: ReactNode;
  /** Hiện thay hàng ngày khi tháng không có giao dịch nào. */
  empty?: ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <>
      {date ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <DayTransactionsCard
            date={date}
            refreshKey={refreshKey}
            title={isCurrent ? t("Today", "Hôm nay") : undefined}
            onAddTransaction={onAdd}
          />
          <SamePeriodCard kind="day" from={date} to={date} refreshKey={refreshKey} />
        </div>
      ) : (
        empty ?? null
      )}

      <section className="flex flex-col gap-[var(--block-gap)]">
        <SectionHeader icon={<CalendarDays size={20} />} title={t("This week", "Tuần này")} actions={weekActions} />
        <WeekPanel refreshKey={refreshKey} compact />
      </section>
    </>
  );
}
