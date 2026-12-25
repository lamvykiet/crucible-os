"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { useCategories } from "@/lib/useCategories";
import { formatVND } from "@/lib/formatMoney";
import { shortMoney } from "@/lib/vizMoney";
import { PROJECT_PREFIX, type Against, type Dim, type Side, type Slice, type Span, type View } from "@/lib/explore";

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS_EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAYS_VI = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];

/** Chữ và số dùng chung cho mọi khối thu chi: một chỗ đặt tên thì mọi thẻ gọi giống nhau. */
export function useWords(accounts: Record<string, string>) {
  const { t, language } = useLanguage();
  const vi = language === "vi";
  const { label } = useCategories();
  const mNo = (m: string) => Number(m.slice(5, 7));

  const money = (n: number) => (Math.abs(n) < 500 ? "0" : shortMoney(n, vi));
  const full = (n: number) => formatVND(Math.round(n)).replace("-", "−");
  /** "tháng 12" · "Dec" */
  const month = (m: string) => (vi ? `tháng ${mNo(m)}` : MONTHS_EN[mNo(m) - 1]);
  /** "T12" · "Dec" */
  const monthShort = (m: string) => (vi ? `T${mNo(m)}` : MONTHS_EN[mNo(m) - 1]);
  /** "12/2026" */
  const monthYear = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;
  const spanText = (ms: string[]) => (ms.length === 1 ? monthYear(ms[0]) : `${monthYear(ms[0])} – ${monthYear(ms[ms.length - 1])}`);
  const times = (n: number) => t(`${n} ${n === 1 ? "time" : "times"}`, `${n} lần`);

  const dim: Record<Dim, string> = {
    group: t("Group", "Nhóm"),
    source: t("Source", "Nguồn"),
    sub: t("Sub-category", "Nhóm phụ"),
    who: t("Where", "Nơi chi"),
    scope: t("Personal / project", "Cá nhân / Dự án"),
    account: t("Account", "Tài khoản"),
    dow: t("Weekday", "Thứ trong tuần"),
    size: t("Entry size", "Cỡ khoản"),
  };
  const dimName = (side: Side, d: Dim) =>
    side === "in" ? { ...dim, sub: t("Type", "Loại thu"), who: t("Who paid", "Ai trả"), scope: t("Project or not", "Trong / ngoài dự án") }[d] : dim[d];

  const keyName = (side: Side, d: Dim, k: string): string => {
    switch (d) {
      case "group": return k.startsWith(PROJECT_PREFIX) ? t(`Project: ${k.slice(PROJECT_PREFIX.length)}`, `Dự án ${k.slice(PROJECT_PREFIX.length)}`) : label(k);
      case "source":
        return k === "salary" ? t("Salary & bonus", "Lương & thưởng") : k === "business" ? t("Business & projects", "Kinh doanh, dự án") : t("Other (interest, gifts)", "Khác (lãi, quà)");
      case "sub": return k ? label(k) : side === "in" ? t("No type set", "Chưa ghi loại") : t("No sub-category", "Chưa ghi nhóm phụ");
      case "who": return k || (side === "in" ? t("Payer not recorded", "Chưa ghi ai trả") : t("Place not recorded", "Chưa ghi nơi chi"));
      case "scope": return k === "project" ? t("Project", "Dự án") : side === "in" ? t("Outside projects", "Ngoài dự án") : t("Personal", "Cá nhân");
      case "account": return k ? accounts[k] ?? t("Unknown account", "Tài khoản đã xoá") : t("No account set", "Chưa ghi tài khoản");
      case "dow": return (vi ? DAYS_VI : DAYS_EN)[Number(k)];
      case "size":
        return [
          t("Under 100k", "Dưới 100k"), "100k – 500k", t("500k – 1m", "500k – 1tr"), t("1m – 5m", "1tr – 5tr"), t("5m and up", "Từ 5tr"),
        ][Number(k)];
    }
  };

  const views: Record<View, string> = {
    ring: t("Ring", "Vòng"), bubble: t("Bubbles", "Bong bóng"), year: t("12 months", "12 tháng"),
    calendar: t("Calendar", "Lịch"), compare: t("Compare", "So sánh"),
  };
  const spans = (oneMonth: string): Record<Span, string> => ({
    "1": oneMonth, "3": t("3 months", "3 tháng"), "6": t("6 months", "6 tháng"), y: t("Year to date", "Từ đầu năm"), "12": t("12 months", "12 tháng"),
  });
  const againsts = (oneMonth: boolean): Record<Against, string> => (oneMonth
    ? { prev: t("last month", "tháng trước"), avg: t("3-month average", "trung bình 3 tháng"), year: t("a year ago", "năm trước") }
    : { prev: t("the period before", "kỳ liền trước"), avg: t("average of 3 periods", "trung bình 3 kỳ"), year: t("a year ago", "năm trước") });

  /** "cùng kỳ tháng 11" · "3 tháng trước đó" · "cùng kỳ năm trước" · "trung bình 3 tháng trước" */
  const versus = (s: Slice) => {
    const n = s.months.length;
    if (s.query.against === "year") return t("the same period last year", "cùng kỳ năm trước");
    if (s.query.against === "avg") return n > 1 ? t("the average of 3 periods", "trung bình 3 kỳ trước") : t("the 3-month average", "trung bình 3 tháng trước");
    if (n > 1) return t(`the ${n} months before`, `${n} tháng trước đó`);
    const last = s.againstMonths[0];
    return s.cutDay !== null ? t(`the same days of ${month(last)}`, `cùng kỳ ${month(last)}`) : month(last);
  };

  const accountName = (id: string) => accounts[id] ?? "";

  return { t, vi, accountName, label, money, full, month, monthShort, monthYear, spanText, times, dimName, keyName, views, spans, againsts, versus };
}
export type Words = ReturnType<typeof useWords>;

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Tên gọn cho chỗ hẹp: "Ăn uống & Nhà hàng" thành "Ăn uống", "Khác (lãi, quà)" thành "Khác". */
export const shortName = (s: string) => s.split(/\s*[&/,(]\s*/)[0].trim() || s;

/** Bề rộng thật của một khối, để vẽ SVG đúng tỷ lệ chữ. 0 = chưa đo. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}
