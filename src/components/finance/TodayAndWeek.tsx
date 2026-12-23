"use client";

import { useState, type ReactNode } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { todayLocalIso } from "@/lib/localDate";
import { addDays, dm, dmy, mondayOf, stepDay } from "@/lib/dayNav";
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
 * `date`: hôm nay khi xem tháng này; tháng cũ thì ngày cuối có ghi sổ. Hai khối có
 * nút ‹ › đi lùi / tới, không vượt quá hôm nay.
 */
const ROUND =
  "w-11 h-11 flex items-center justify-center rounded-full bg-[var(--fill)] text-[var(--color-text)] hover:bg-[var(--fill2)] transition-colors disabled:opacity-35 disabled:hover:bg-[var(--fill)]";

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
  /** Nhận ngày đang xem, để form mở đúng ngày đó. */
  onAdd: (date: string) => void;
  weekActions?: ReactNode;
  /** Hiện thay hàng ngày khi tháng không có giao dịch nào. */
  empty?: ReactNode;
}) {
  const { t } = useLanguage();
  const today = todayLocalIso();

  // Ngày và tuần đang xem. `null` = theo mốc của trang. Đổi tháng ở đầu trang thì
  // mốc đổi, và lựa chọn cũ phải bỏ theo.
  const [day, setDay] = useState<string | null>(null);
  const [week, setWeek] = useState<string | null>(null);
  const [anchor, setAnchor] = useState(date);
  if (date !== anchor) {
    setAnchor(date);
    setDay(null);
    setWeek(null);
  }

  // Tháng cũ thì khối tuần mở ở tuần của ngày cuối có ghi sổ, không nhảy về tuần
  // đang chạy: người dùng đang xem tháng đó.
  const shownDay = day ?? date;
  const monday = mondayOf(week ?? (isCurrent || !date ? today : date));
  const thisMonday = mondayOf(today);
  const stepWeek = (n: number) => setWeek(addDays(monday, n * 7));

  return (
    <>
      {shownDay ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <DayTransactionsCard
            date={shownDay}
            refreshKey={refreshKey}
            onStep={(n) => setDay(stepDay(shownDay, n, today))}
            onAddTransaction={() => onAdd(shownDay)}
          />
          <SamePeriodCard kind="day" from={shownDay} to={shownDay} refreshKey={refreshKey} />
        </div>
      ) : (
        empty ?? null
      )}

      <section className="flex flex-col gap-[var(--block-gap)]">
        <SectionHeader
          icon={<CalendarDays size={20} />}
          title={monday === thisMonday ? t("This week", "Tuần này") : t("Week", "Tuần")}
          subtitle={`${dm(monday)} – ${dmy(addDays(monday, 6))}`}
          actions={
            <>
              <button type="button" onClick={() => stepWeek(-1)} aria-label={t("Previous week", "Tuần trước")} className={ROUND}>
                <ChevronLeft size={20} />
              </button>
              <button type="button" onClick={() => stepWeek(1)} disabled={monday >= thisMonday} aria-label={t("Next week", "Tuần sau")} className={ROUND}>
                <ChevronRight size={20} />
              </button>
              {weekActions}
            </>
          }
        />
        <WeekPanel refreshKey={refreshKey} week={monday === thisMonday ? undefined : monday} compact />
      </section>
    </>
  );
}
