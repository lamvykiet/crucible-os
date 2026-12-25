"use client";

import { useState } from "react";
import { X, Loader2 } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { formatVND } from "@/lib/formatMoney";
import { todayLocalIso } from "@/lib/localDate";
import AmountInput from "@/components/ui/AmountInput";
import CustomDatePicker from "@/components/ui/CustomDatePicker";

// Kiểu dữ liệu giá thành của tab Dự án và hộp thoại kết chuyển chi phí dở dang
// sang giá vốn. Các thẻ hiển thị nằm ở explore/projectCards.tsx.

export interface CogsData {
  wip: Record<string, number>;
  cogs: Record<string, number>;
  revenue: number;
  totalWip: number;
  totalCogs: number;
  totalCost: number;
  grossProfit: number;
  budget: number | null;
  variance: number | null;
  status: "UNDER_BUDGET" | "OVER_BUDGET" | "ON_BUDGET" | "NO_BUDGET";
  reconciled: boolean;
}

export interface LedgerView {
  id: string;
  transactionId: string | null;
  costCategory: string;
  bucket: string;
  entryType: string;
  amount: number;
  kind: string;
  postingDate: string;
  createdAt: string;
  note: string | null;
  runningTotalCost: number;
}

export function CogsTransferModal({
  isOpen,
  projectId,
  wip,
  cogs,
  onClose,
  onDone,
}: {
  isOpen: boolean;
  projectId: string;
  wip: number;
  cogs: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<"pct" | "amount">("pct");
  const [pct, setPct] = useState("100");
  const [amount, setAmount] = useState<number | "">("");
  const [reverse, setReverse] = useState(false);
  const [date, setDate] = useState(todayLocalIso());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const source = reverse ? cogs : wip;
  const preview =
    mode === "pct"
      ? Math.round((source * Math.min(100, Math.max(0, Number(pct) || 0))) / 100)
      : Math.min(Number(amount) || 0, source);

  const submit = async () => {
    setError("");
    if (preview <= 0) {
      setError(t("Nothing to move", "Chưa có gì để kết chuyển"));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/finance/projects/${encodeURIComponent(projectId)}/cogs-transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: reverse ? -preview : preview, date, note }),
      });
      const json = await res.json();
      if (json.success) {
        onDone();
        onClose();
      } else {
        setError(json.error || t("Save failed", "Lưu không thành công"));
      }
    } catch {
      setError(t("Save failed", "Lưu không thành công"));
    } finally {
      setSaving(false);
    }
  };

  const labelClass = "block text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider";
  const inputClass =
    "w-full bg-[var(--color-surface-2)] border border-[var(--color-border)] rounded-xl px-4 py-2.5 min-h-11 text-base md:text-sm focus:outline-none focus:border-[var(--color-accent)] text-[var(--color-text)]";
  const seg = (on: boolean) =>
    `flex-1 min-h-10 rounded-full text-xs font-bold transition-colors ${
      on ? "bg-[var(--color-primary)] text-[var(--color-on-primary)]" : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
    }`;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-end md:items-center justify-center p-0 md:p-4">
      <div className="bg-[var(--color-surface)] rounded-t-3xl md:rounded-3xl w-full max-w-md max-h-[90dvh] shadow-xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <div className="shrink-0 p-5 border-b border-[var(--color-border)] flex items-start justify-between gap-3">
          <div>
            <h2 className="c-h4 text-[var(--color-text)]">{t("Move to cost of goods sold", "Kết chuyển giá vốn")}</h2>
            <p className="text-xs text-[var(--color-text-faint)] mt-1">
              {t(
                "e.g. delivered 20 of 100 pieces → move 20% of WIP",
                "VD: đã giao 20 trên 100 sản phẩm → kết chuyển 20% WIP"
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label={t("Close", "Đóng")}
            className="shrink-0 -mr-2 w-11 h-11 flex items-center justify-center rounded-lg text-[var(--color-text-faint)] hover:text-[var(--color-error)] hover:bg-[var(--color-surface-2)]"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {error && (
            <p className="text-sm text-[var(--color-error)] bg-[var(--color-error-tint)] rounded-xl p-3">{error}</p>
          )}

          <div className="flex gap-1 p-1 rounded-full bg-[var(--color-surface-2)]">
            <button onClick={() => setReverse(false)} className={seg(!reverse)}>
              WIP → {t("COGS", "giá vốn")}
            </button>
            <button onClick={() => setReverse(true)} className={seg(reverse)}>
              {t("Undo: COGS → WIP", "Sửa nhầm: giá vốn → WIP")}
            </button>
          </div>

          <p className="text-sm text-[var(--color-text-muted)]">
            {reverse ? t("Currently in COGS", "Đang ở giá vốn") : t("Currently in WIP", "Đang dở dang")}:{" "}
            <strong className="text-[var(--color-text)] tabular-nums">{formatVND(source)}</strong>
          </p>

          <div className="flex gap-1 p-1 rounded-full bg-[var(--color-surface-2)]">
            <button onClick={() => setMode("pct")} className={seg(mode === "pct")}>
              {t("By %", "Theo %")}
            </button>
            <button onClick={() => setMode("amount")} className={seg(mode === "amount")}>
              {t("By amount", "Theo số tiền")}
            </button>
          </div>

          {mode === "pct" ? (
            <div className="space-y-1.5">
              <label className={labelClass}>{t("Share to move (%)", "Tỷ lệ kết chuyển (%)")}</label>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                value={pct}
                onChange={(e) => setPct(e.target.value)}
                className={inputClass}
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <label className={labelClass}>{t("Amount to move", "Số tiền kết chuyển")}</label>
              <AmountInput
                value={amount}
                onValueChange={(v) => setAmount(v === "" ? "" : Number(v) || 0)}
                aria-label={t("Amount to move", "Số tiền kết chuyển")}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className={labelClass}>{t("Date", "Ngày kết chuyển")}</label>
            <CustomDatePicker value={date} onChange={setDate} aria-label={t("Date", "Ngày kết chuyển")} />
          </div>

          <div className="space-y-1.5">
            <label className={labelClass}>{t("Note", "Ghi chú")}</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("e.g. delivered batch 1", "VD: giao lô 1 cho khách A")}
              className={inputClass}
            />
          </div>

          <p className="text-sm text-[var(--color-text)]">
            {t("Will move", "Sẽ kết chuyển")}{" "}
            <strong className="tabular-nums">{formatVND(preview)}</strong>
            <span className="text-[var(--color-text-faint)]">
              {" "}
              · {t("split across cost groups by their WIP share", "chia cho các nhóm chi phí theo tỷ trọng")}
            </span>
          </p>
        </div>

        <div className="shrink-0 p-5 border-t border-[var(--color-border)] flex items-center gap-3">
          <button onClick={submit} disabled={saving || preview <= 0} className="c-btn c-btn-primary c-btn-pill flex-1 md:flex-none disabled:opacity-50">
            {saving && <Loader2 size={16} className="animate-spin" />}
            {t("Post to ledger", "Ghi vào sổ cái")}
          </button>
          <button onClick={onClose} className="c-btn c-btn-tertiary">
            {t("Cancel", "Hủy")}
          </button>
        </div>
      </div>
    </div>
  );
}
