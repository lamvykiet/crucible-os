"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Landmark, Layers, Receipt } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useQuickActions } from "@/components/QuickActions";
import { useWorkQueue } from "@/lib/useWorkQueue";
import { formatVND } from "@/lib/formatMoney";

/**
 * Chuông thông báo (máy tính: ở thanh công cụ; điện thoại: ở thanh trên). Danh sách
 * là các việc đang chờ THẬT — cùng nguồn với thẻ ngữ cảnh (`useWorkQueue`): hoá đơn
 * chờ duyệt, thẻ ôn đến hạn, nợ ≤ 3 ngày / quá hạn. Chấm đỏ chỉ khi có ít nhất một
 * việc; không có gì thì nói "chưa có thông báo". Popover kính ĐẶC (đè lên nội dung).
 */
export default function BellMenu() {
  const { t } = useLanguage();
  const router = useRouter();
  const { open: openOverlay } = useQuickActions();
  const { pending, cards, debt } = useWorkQueue();
  const [on, setOn] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const count = (pending > 0 ? 1 : 0) + (cards > 0 ? 1 : 0) + (debt ? 1 : 0);

  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOn(false);
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOn(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [on]);

  const go = (fn: () => void) => () => {
    setOn(false);
    fn();
  };

  return (
    <div ref={ref} className="c-bellwrap">
      <button
        type="button"
        className="c-gbtn c-gl"
        onClick={() => setOn((v) => !v)}
        aria-label={t("Notifications", "Thông báo")}
        aria-expanded={on}
        aria-haspopup="dialog"
        title={t("Notifications", "Thông báo")}
      >
        <Bell aria-hidden />
        {count > 0 && <span className="c-dot" aria-hidden />}
      </button>
      {on && (
        <div className="c-bell" role="dialog" aria-label={t("Notifications", "Thông báo")}>
          <p className="c-bell-head">{t("Notifications", "Thông báo")}</p>
          {count === 0 && <p className="c-bell-empty">{t("No new notifications.", "Chưa có thông báo mới.")}</p>}
          {pending > 0 && (
            <button type="button" className="c-bell-row" style={{ "--cc": "var(--ctx-bill)" } as React.CSSProperties} onClick={go(() => openOverlay("review"))}>
              <span className="c-bell-ic"><Receipt aria-hidden /></span>
              <span>
                {t(`${pending} receipts to review`, `${pending} hoá đơn chờ duyệt`)}
                <small>{t("Scanned, not in the ledger yet", "Đã quét, chưa ghi sổ")}</small>
              </span>
            </button>
          )}
          {cards > 0 && (
            <button type="button" className="c-bell-row" style={{ "--cc": "var(--ctx-cards)" } as React.CSSProperties} onClick={go(() => router.push("/learning/flashcards"))}>
              <span className="c-bell-ic"><Layers aria-hidden /></span>
              <span>
                {t(`${cards} cards due`, `${cards} thẻ đến hạn ôn`)}
                <small>{t("Start a review session", "Bắt đầu phiên ôn")}</small>
              </span>
            </button>
          )}
          {debt && (
            <button type="button" className="c-bell-row" style={{ "--cc": "var(--ctx-debt)" } as React.CSSProperties} onClick={go(() => router.push("/finance?tab=debts"))}>
              <span className="c-bell-ic"><Landmark aria-hidden /></span>
              <span>
                {debt.name}
                <small>
                  {debt.days < 0
                    ? t(`Overdue ${-debt.days} days`, `Quá hạn ${-debt.days} ngày`)
                    : debt.days === 0
                      ? t("Due today", "Đến hạn hôm nay")
                      : t(`${debt.days} days left`, `Còn ${debt.days} ngày`)}
                  {" · "}
                  {formatVND(debt.amount)}
                </small>
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
