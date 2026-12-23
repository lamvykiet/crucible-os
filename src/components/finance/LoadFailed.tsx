"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";

/** Tải hỏng KHÁC với "chưa có dữ liệu": một đằng là chưa biết, một đằng là không có. */
export default function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  const { t } = useLanguage();
  return (
    <div role="alert" className="c-glass c-gcard flex flex-col items-center gap-3 text-center">
      <AlertCircle size={26} className="text-[var(--color-error)]" aria-hidden />
      <h3 className="c-h5 text-[var(--color-text)]">{t(`Could not load ${what}`, `Không tải được ${what}`)}</h3>
      <p className="text-sm text-[var(--color-text-muted)]">
        {t("Your data is still there. Check the connection and try again.", "Dữ liệu vẫn còn nguyên. Kiểm tra mạng rồi thử lại.")}
      </p>
      <button type="button" onClick={onRetry} className="c-btn c-btn-secondary min-h-11">
        <RefreshCw size={16} aria-hidden /> {t("Try again", "Thử lại")}
      </button>
    </div>
  );
}
