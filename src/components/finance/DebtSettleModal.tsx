"use client";

import { useState } from "react";
import { Loader2, X } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { todayLocalIso } from "@/lib/localDate";
import CustomDatePicker from "@/components/ui/CustomDatePicker";
import { sendDebt } from "@/lib/debtApi";

/** Hỏi ngày tất toán rồi đóng khoản nợ. Không sinh giao dịch, nên phải nói rõ điều đó. */
export default function DebtSettleModal({ id, name, onClose, onDone }: { id: string; name: string; onClose: () => void; onDone: () => void }) {
  const { t } = useLanguage();
  const [date, setDate] = useState(() => todayLocalIso());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const settle = async () => {
    setError("");
    if (date > todayLocalIso()) return setError(t("The settlement date cannot be in the future", "Ngày tất toán không thể ở tương lai"));
    setBusy(true);
    const failed = await sendDebt("PUT", { id, action: "settle", date }, t);
    setBusy(false);
    if (failed) return setError(failed);
    onDone();
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in">
      <div role="dialog" aria-modal="true" aria-labelledby="debt-settle-title" className="bg-[var(--color-surface)] rounded-3xl w-full max-w-md max-h-[calc(100dvh-2rem)] shadow-xl flex flex-col">
        <div className="shrink-0 p-5 md:p-6 border-b border-[var(--color-border)] flex justify-between items-center gap-3">
          <h2 id="debt-settle-title" className="c-h3 text-[var(--color-text)] min-w-0 break-words">{t(`Settle ${name}`, `Tất toán ${name}`)}</h2>
          <button type="button" onClick={onClose} aria-label={t("Close", "Đóng")} className="shrink-0 -mr-2 w-11 h-11 flex items-center justify-center rounded-lg text-[var(--color-text-faint)] hover:text-[var(--color-error)] hover:bg-[var(--color-surface-2)] transition-colors">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 min-h-0 p-5 md:p-6 space-y-4">
          {error && <div role="alert" className="text-sm text-[var(--color-error)] bg-[var(--color-error-tint)] p-3 rounded-xl">{error}</div>}
          <div className="space-y-2">
            <span className="c-overline block">{t("Settlement date", "Ngày tất toán")}</span>
            <CustomDatePicker value={date} onChange={setDate} aria-label={t("Settlement date", "Ngày tất toán")} />
          </div>
          <p className="text-sm text-[var(--color-text-muted)]">
            {t(
              "From this date the loan counts as zero debt. No transaction is created: if you paid off the balance in one go, add that payment to the ledger yourself. You can reopen the loan later.",
              "Từ ngày này khoản vay không còn tính là nợ. App không tự ghi giao dịch: nếu bạn trả hết một lần, hãy tự thêm khoản trả đó vào sổ. Bạn có thể mở lại khoản nợ sau.",
            )}
          </p>
        </div>
        <div className="shrink-0 p-5 md:p-6 border-t border-[var(--color-border)] flex flex-wrap items-center justify-end gap-3">
          <button type="button" onClick={onClose} disabled={busy} className="c-btn c-btn-tertiary">{t("Cancel", "Huỷ")}</button>
          <button type="button" onClick={settle} disabled={busy} className="c-btn c-btn-primary">
            {busy && <Loader2 size={16} className="animate-spin" />}
            {t("Mark as settled", "Đánh dấu đã tất toán")}
          </button>
        </div>
      </div>
    </div>
  );
}
