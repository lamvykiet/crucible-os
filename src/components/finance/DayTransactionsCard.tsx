"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AlertCircle, Plus, RefreshCw } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useCategories } from "@/lib/useCategories";
import { PAYMENT_METHOD_EN, PAYMENT_METHOD_LABELS } from "@/lib/invoice";
import { formatVND } from "@/lib/formatMoney";
import { en } from "@/lib/plural";
import { todayLocalIso } from "@/lib/localDate";
import { dm, dmy, weekdayDate } from "@/lib/dayNav";
import StepNav from "./StepNav";
import TxLine from "./TxLine";

// Chi tiết giao dịch của MỘT ngày.
//
// Dashboard trước đây chỉ có "Chi tiêu ngày: 40.000 ₫" — một con số tổng, không
// cho biết đó là những khoản nào, nên không có cách nào tự kiểm hôm nay đã ghi
// đủ chưa. Thẻ này liệt kê từng khoản, và đánh dấu chỗ còn trống.
//
// Dùng ở hai nơi: thẻ "Hôm nay" trên Dashboard, và khi bấm vào một cột trong
// biểu đồ "Xu hướng chi theo ngày" ở tab Chi tiêu.

interface DayTransaction {
  id: string;
  supplier: string;
  type: string;
  categoryGroup: string;
  subGroup: string;
  totalAmount: number;
  paymentMethod: string;
  account: string;
  source: string;
  notes: string;
  itemCount: number;
  missing: { subGroup: boolean; paymentMethod: boolean; items: boolean };
}

interface DayData {
  date: string;
  transactions: DayTransaction[];
  count: number;
  income: number;
  /** Đã trừ hoàn tiền. */
  expense: number;
  /** Trả gốc nợ trong ngày. */
  principal: number;
  incompleteCount: number;
}

interface Props {
  /** YYYY-MM-DD */
  date: string;
  /** Đổi giá trị này để buộc tải lại sau khi thêm/sửa giao dịch. */
  refreshKey?: number;
  onAddTransaction?: () => void;
  /** Tiêu đề thay thế; mặc định là "Hôm nay" hoặc thứ + ngày. */
  title?: string;
  /** Có thì đầu thẻ thành ‹ ngày ›; nhận −1 / +1. */
  onStep?: (days: number) => void;
  /** Dòng so với cùng kỳ, ngay dưới câu kết luận (chế độ Gọn). */
  compare?: ReactNode;
}

export default function DayTransactionsCard({
  date,
  refreshKey = 0,
  onAddTransaction,
  title,
  onStep,
  compare,
}: Props) {
  const { t, language } = useLanguage();
  const { label } = useCategories();
  const [data, setData] = useState<DayData | null>(null);
  // Lưu MÃ lỗi thay vì câu chữ: hàm t() được tạo mới ở mỗi lần render nên không
  // đưa vào deps của effect được, mà dịch lúc render thì luôn đúng ngôn ngữ.
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [isSpinning, setIsSpinning] = useState(false);

  // Nút "tải lại" chỉ tăng biến đếm này; effect bên dưới lo phần fetch. Gọi
  // thẳng một hàm có setState từ trong effect sẽ vi phạm
  // react-hooks/set-state-in-effect, kể cả khi setState nằm sau await.
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let ignore = false;

    (async () => {
      try {
        const res = await fetch(`/api/finance/day?date=${date}`, {
          signal: controller.signal,
        });
        const json = await res.json();
        if (ignore) return;
        if (json.success) {
          // Gắn lại ĐÚNG ngày đã yêu cầu. `isLoading` so sánh `data.date` với
          // prop `date`; nếu tin vào ngày trong payload mà nó lệch một chút thì
          // thẻ kẹt ở "Đang tải..." vĩnh viễn, không báo lỗi gì.
          setData({ ...json.data, date });
          setErrorCode(null);
        } else {
          setErrorCode(json.error || "load");
        }
      } catch (e) {
        if (!ignore && (e as Error).name !== "AbortError") {
          setErrorCode("load");
        }
      } finally {
        if (!ignore) setIsSpinning(false);
      }
    })();

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [date, refreshKey, reloadTick]);

  // Dữ liệu đang hiện thuộc về ngày khác thì coi như chưa có — tránh chớp số
  // liệu của ngày cũ khi người dùng bấm sang ngày mới.
  const isLoading = !errorCode && (!data || data.date !== date);

  const vi = language === "vi";
  const isToday = date === todayLocalIso();
  const dayName = weekdayDate(date, vi);
  const heading = title ?? (isToday ? t("Today", "Hôm nay") : dayName);
  // Tên gọi trong câu: "Hôm nay đã chi…", "Ngày 23/12 đã chi…".
  const subject = isToday ? t("Today", "Hôm nay") : t(dm(date), `Ngày ${dm(date)}`);

  // Câu kết luận, tính từ dữ liệu. Hoàn tiền đã trừ sẵn nên tổng có thể âm.
  let headline = "";
  if (data && !isLoading) {
    const n = data.count;
    headline =
      n === 0
        ? t(`${subject}: nothing recorded`, `${subject} chưa ghi khoản nào`)
        : data.expense > 0
          ? t(`${subject}: spent ${formatVND(data.expense)} across ${en(n, "entry", "entries")}`, `${subject} đã chi ${formatVND(data.expense)} qua ${n} khoản`)
          : data.expense < 0
            ? t(`${subject}: ${formatVND(-data.expense)} came back in refunds`, `${subject} được hoàn ròng ${formatVND(-data.expense)}`)
            : t(`${subject}: no spending, ${en(n, "entry", "entries")}`, `${subject} không chi, có ${n} khoản khác`);
  }

  const tools = (
    <>
      <button
        onClick={() => { setIsSpinning(true); setReloadTick((n) => n + 1); }}
        aria-label={t("Reload", "Tải lại")}
        className="w-11 h-11 flex items-center justify-center rounded-lg text-[var(--color-text-faint)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)] transition-colors"
      >
        <RefreshCw size={16} className={isSpinning || isLoading ? "animate-spin" : ""} />
      </button>
      {onAddTransaction && (
        <button
          onClick={onAddTransaction}
          aria-label={t("Add transaction", "Thêm giao dịch")}
          className="w-11 h-11 flex items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)] transition-colors"
        >
          <Plus size={18} />
        </button>
      )}
    </>
  );

  return (
    <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] min-w-0">
      <div className="px-[var(--card-pad)] pt-4 pb-3">
        {onStep ? (
          <StepNav
            title={heading}
            subtitle={isToday ? dayName : dmy(date)}
            onPrev={() => onStep(-1)}
            onNext={isToday ? undefined : () => onStep(1)}
            prevLabel={t("Previous day", "Ngày trước")}
            nextLabel={t("Next day", "Ngày sau")}
          />
        ) : (
          <h3 className="c-h5 text-[var(--color-text)] truncate">{heading}</h3>
        )}
        {headline && !errorCode && (
          <div className="mt-3 flex items-start justify-between gap-2">
            <p className="c-serif min-w-0">{headline}</p>
            <div className="flex flex-none -mr-2">{tools}</div>
          </div>
        )}
        {compare && !errorCode && <div className="mt-1">{compare}</div>}
        {data && !isLoading && (data.income > 0 || data.principal > 0) && (
          <p className="mt-1 text-xs tabular-nums text-[var(--color-text-muted)]">
            {[
              data.income > 0 && `${t("Income", "Thu")} +${formatVND(data.income)}`,
              data.principal > 0 && `${t("Loan principal", "Trả gốc nợ")} ${formatVND(data.principal)}`,
            ].filter(Boolean).join(" · ")}
          </p>
        )}
      </div>

      {errorCode && (
        <div role="alert" className="px-[var(--card-pad)] pb-5 flex flex-wrap items-center gap-3 text-sm text-[var(--color-error)]">
          {errorCode === "load" ? t("Could not load this day", "Không tải được ngày này") : errorCode}
          <button onClick={() => { setErrorCode(null); setReloadTick((n) => n + 1); }} className="c-btn c-btn-secondary c-btn-sm min-h-11">
            {t("Try again", "Thử lại")}
          </button>
        </div>
      )}

      {!errorCode && isLoading && (
        <div className="px-[var(--card-pad)] py-5 text-sm text-[var(--color-text-faint)]">
          {t("Loading...", "Đang tải...")}
        </div>
      )}

      {!errorCode && !isLoading && data && data.count === 0 && onAddTransaction && (
        <div className="px-[var(--card-pad)] pb-5">
          <button onClick={onAddTransaction} className="c-btn c-btn-primary c-btn-pill">
            <Plus size={16} />
            {t("Add transaction", "Thêm giao dịch")}
          </button>
        </div>
      )}

      {!errorCode && !isLoading && data && data.count > 0 && (
        <ul className="pb-2">
          {data.transactions.map((tx) => {
            const gaps = [
              tx.missing.subGroup && t("no sub-category", "thiếu danh mục con"),
              tx.missing.paymentMethod && !tx.account && t("no payment method", "thiếu cách trả"),
            ].filter(Boolean) as string[];
            const paid =
              tx.account ||
              (tx.missing.paymentMethod ? "" : t(PAYMENT_METHOD_EN[tx.paymentMethod] ?? tx.paymentMethod, PAYMENT_METHOD_LABELS[tx.paymentMethod] ?? tx.paymentMethod));
            return (
              <TxLine
                key={tx.id}
                title={tx.supplier || t("(no name)", "(chưa đặt tên)")}
                type={tx.type}
                amount={tx.totalAmount}
                group={tx.categoryGroup}
                meta={[
                  tx.categoryGroup ? label(tx.categoryGroup) : t("no group", "chưa có nhóm"),
                  tx.subGroup && label(tx.subGroup),
                  paid,
                ].filter(Boolean).join(" · ")}
                footer={
                  gaps.length > 0 && (
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                      <AlertCircle size={13} className="shrink-0 text-[var(--color-warning)]" />
                      {gaps.join(" · ")}
                    </span>
                  )
                }
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}
