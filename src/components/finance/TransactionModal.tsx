"use client";

import React, { useState } from "react";
import { X, ChevronDown, Loader2, Plus, Receipt, Trash2 } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { reloadCategories, useCategories } from "@/lib/useCategories";
import SubGroupSelect from "./SubGroupSelect";
import { PAYMENT_METHOD_EN, PAYMENT_METHODS, PAYMENT_METHOD_LABELS, paymentMethodOfAccount } from "@/lib/invoice";
import { invalidateSuppliers, useSuppliers, type SupplierSuggestion } from "@/lib/useSuppliers";
import { topGroups, topSuppliers } from "@/lib/entryDefaults";
import { formatVND } from "@/lib/formatMoney";
import SupplierInput from "./SupplierInput";
import AmountInput, { formatAmount } from "@/components/ui/AmountInput";
import AccountSelect from "./AccountSelect";
import LineItemsEditor from "./LineItemsEditor";
import { useAccounts, type AccountOption } from "@/lib/useAccounts";
import ProjectSplitEditor from "./ProjectSplitEditor";
import type { Split } from "@/lib/projectCost";
import { useProjects } from "@/lib/useProjects";
import { todayLocalIso } from "@/lib/localDate";
import CustomDatePicker from "@/components/ui/CustomDatePicker";

interface LineItem {
  productName: string;
  quantity: number | string;
  unitPrice: number | string;
  totalPrice: number | string;
}

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  defaultType?: "Expense" | "Income" | "Transfer";
  initialData?: any;
  /** Tab Dự án đổi số này sau khi tạo dự án mới, để ô chọn dự án có nó ngay. */
  projectsRefreshKey?: number;
}

// Một khuôn ô nhập và một khuôn nhãn cho mọi hộp thoại Finance. `text-base
// md:text-sm`: dưới 16px thì Safari iPhone phóng to trang khi chạm vào ô.
const inputClass =
  "w-full bg-[var(--color-surface-2)] border border-[var(--color-border)] rounded-xl px-4 py-2.5 min-h-11 text-base md:text-sm text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]";
const labelClass = "c-overline block";

/**
 * Ghi hoặc sửa một giao dịch bằng tay.
 *
 * Thứ tự theo cách người ta nhớ ra khoản chi: bao nhiêu → ở đâu → nhóm nào → ngày,
 * tài khoản. Bốn thứ đó nằm trên cùng; cách trả, dự án, món hàng, ghi chú nằm sau
 * "Thêm chi tiết". Nơi quen thì nhóm và tài khoản điền sẵn theo những lần trước,
 * luôn nhìn thấy và đổi được.
 *
 * Form gắn mới mỗi lần mở, nên không cần effect nào để xoá state cũ.
 */
export default function TransactionModal(props: TransactionModalProps) {
  // Hai danh sách tải sẵn cùng trang, để lúc bấm mở form không phải chờ mạng.
  const accounts = useAccounts();
  const projects = useProjects(props.projectsRefreshKey ?? 0);
  if (!props.isOpen) return null;
  return <TransactionForm {...props} accounts={accounts} projects={projects} />;
}

function TransactionForm({
  onClose, onSuccess, defaultType = "Expense", initialData, accounts, projects,
}: TransactionModalProps & { accounts: AccountOption[]; projects: ReturnType<typeof useProjects> }) {
  const { t } = useLanguage();
  const isEditing = !!initialData?.id;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [formData, setFormData] = useState({
    date: initialData?.date || todayLocalIso(),
    supplier: initialData?.supplier || "",
    type: (initialData?.type || defaultType) as string,
    categoryGroup: initialData?.categoryGroup || "",
    subGroup: initialData?.subGroup || "",
    amount: initialData?.totalAmount?.toString() || initialData?.amount?.toString() || "",
    paymentMethod: initialData?.paymentMethod || "unknown",
    accountId: initialData?.accountId || "",
    toAccountId: initialData?.toAccountId || "",
    projectSplits: (initialData?.projectSplits ?? []) as Split[],
    notes: initialData?.notes || ""
  });

  const [items, setItems] = useState<LineItem[]>(initialData?.items || []);
  const { groupNames, label, isLoading: groupsLoading } = useCategories(formData.type);
  const suppliers = useSuppliers();
  /** Nơi vừa làm form tự điền nhóm / tài khoản — để nói ra, không điền lén. */
  const [filledFrom, setFilledFrom] = useState<string | null>(null);
  /** Giá trị do gợi ý điền. Đổi sang nơi khác thì chỉ những ô này được thay. */
  const [auto, setAuto] = useState<{ group?: string; account?: string }>({});
  // Cách trả suy theo tài khoản cho tới khi người dùng tự chọn.
  const [payTouched, setPayTouched] = useState(isEditing || !!initialData?.paymentMethod);
  // Có sẵn nội dung ở phần chi tiết thì mở ra, đừng để người dùng không biết là có.
  const [showMore, setShowMore] = useState(
    Boolean(initialData?.notes || initialData?.items?.length || initialData?.projectSplits?.length)
  );

  // Ảnh hoá đơn gốc của giao dịch quét. `driveFileId` là chuỗi id ngăn bằng dấu
  // phẩy — một hoá đơn dài có thể chụp làm nhiều tấm.
  //
  // Có ảnh bên cạnh form là cách duy nhất bắt được lỗi OCR sau khi đã duyệt:
  // ngày đọc sai thì con số vẫn đúng, tổng vẫn khớp, không có gì gợn lên để
  // nghi ngờ. Chỉ nhìn lại tờ hoá đơn mới thấy.
  const receiptIds = String(initialData?.driveFileId || "")
    .split(",")
    .map((x: string) => x.trim())
    .filter(Boolean);

  // Chưa tự chọn cách trả thì nó đi theo tài khoản, kể cả tài khoản do ⌘K điền sẵn.
  const paymentMethod =
    !payTouched && formData.accountId
      ? paymentMethodOfAccount(accounts.find((a) => a.id === formData.accountId)?.kind)
      : formData.paymentMethod;

  const patch = (p: Partial<typeof formData>) => setFormData((prev) => ({ ...prev, ...p }));

  // Đổi loại thì nhóm cũ không còn thuộc danh sách nào — xoá đi để không lưu nhầm
  // nhóm thu nhập vào một khoản chi.
  const setType = (type: string) => {
    if (type === formData.type) return;
    // Đích đến chỉ thuộc về chuyển khoản: ô bị ẩn mà giá trị còn thì khoản chi lại
    // cộng tiền cho một tài khoản khác.
    patch({ type, categoryGroup: "", subGroup: "", ...(type === "Transfer" ? {} : { toAccountId: "" }) });
    setFilledFrom(null);
    setAuto((a) => ({ account: a.account }));
  };

  const pickAccount = (accountId: string) => {
    patch({ accountId });
    setAuto((a) => ({ group: a.group }));
  };

  /**
   * Chọn một nơi quen thì điền nhóm và tài khoản hay dùng ở đó.
   *
   * Chỉ điền ô đang TRỐNG hoặc ô do chính gợi ý trước điền: người dùng đã tự chọn thì
   * cái họ chọn mới là đúng. Đổi từ nơi A sang nơi B thì thứ của A phải đi theo A.
   * Chỉ dùng gợi ý đúng loại giao dịch — nhóm thu nhập không được rơi vào khoản chi.
   */
  const applySupplierDefaults = (supplier: SupplierSuggestion) => {
    const preset = supplier.defaultsByType[formData.type];
    const p: Partial<typeof formData> = {};
    const next: typeof auto = {};
    if (!formData.categoryGroup || formData.categoryGroup === auto.group) {
      p.categoryGroup = preset?.categoryGroup || "";
      p.subGroup = preset?.subGroup || "";
      next.group = p.categoryGroup || undefined;
    }
    if (!formData.accountId || formData.accountId === auto.account) {
      p.accountId = accounts.find((a) => a.id === preset?.accountId)?.id || "";
      next.account = p.accountId || undefined;
    }
    patch(p);
    setAuto(next);
    setFilledFrom(next.group || next.account ? supplier.name : null);
  };

  /**
   * Mọi thay đổi ở bảng chi tiết đều đi qua đây, để Số tiền luôn bằng tổng các
   * dòng. Trước đây nhập xong bảng chi tiết vẫn phải tự cộng rồi gõ lại tổng
   * vào ô Số tiền — vừa mất công vừa dễ lệch.
   *
   * Ô Số tiền vẫn gõ tay được (hoá đơn có thuế/phí không nằm trong dòng nào);
   * khi số đã gõ khác tổng các dòng thì form hiện chú thích tổng để đối chiếu,
   * chứ không tự sửa số của người dùng.
   */
  const updateItems = (next: LineItem[]) => {
    setItems(next);
    const total = next.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0);
    if (next.length > 0 && total > 0) {
      setFormData((prev) => ({ ...prev, amount: String(total) }));
    }
  };

  const handleItemChange = (index: number, field: keyof LineItem, value: string) => {
    updateItems(
      items.map((item, i) => {
        if (i !== index) return item;
        const next = { ...item, [field]: value };
        // Sửa SL hoặc Đơn giá thì tính lại Thành tiền — đúng như hai modal hoá
        // đơn quét vẫn làm. Ô Thành tiền vẫn sửa được cho những dòng giá lẻ
        // (khuyến mãi, làm tròn, cân ký), chỉ là không phải nhân tay nữa.
        if (field === "quantity" || field === "unitPrice") {
          const quantity = Number(field === "quantity" ? value : item.quantity) || 0;
          const unitPrice = Number(field === "unitPrice" ? value : item.unitPrice) || 0;
          next.totalPrice = Math.round(quantity * unitPrice);
        }
        return next;
      })
    );
  };

  const handleRemoveItem = (index: number) => updateItems(items.filter((_, i) => i !== index));

  const handleSubmit = async () => {
    setError("");
    if (!formData.amount || isNaN(Number(formData.amount)) || Number(formData.amount) <= 0) {
      setError(t("Please enter a valid amount", "Vui lòng nhập số tiền hợp lệ"));
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/finance/transaction", {
        method: isEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          paymentMethod,
          items: items,
          id: initialData?.id
        })
      });
      const data = await res.json();
      
      if (res.ok && data.success) {
        // Nơi chi vừa gõ giờ đã là dữ liệu thật — bỏ cache để lần mở sau gợi ý nó.
        invalidateSuppliers();
        if (onSuccess) onSuccess();
        onClose();
      } else {
        setError(data.error || t("Something went wrong", "Có lỗi xảy ra"));
      }
    } catch (err) {
      setError(t("Cannot reach the server", "Không thể kết nối đến máy chủ"));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Xoá nằm trong form chứ không trên từng dòng của danh sách: trên điện thoại nút
  // xoá sát nút sửa rất dễ bấm nhầm, mà xoá thì không lấy lại được.
  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/finance/transaction?id=${initialData.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      invalidateSuppliers();
      onSuccess?.();
      onClose();
    } catch {
      setError(t("Could not delete the transaction.", "Không xoá được giao dịch."));
      setConfirmDelete(false);
      setIsSubmitting(false);
    }
  };

  const itemsTotal = items.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0);
  // Chỉ nhắc khi hai con số thật sự lệch nhau — lệch là dấu hiệu hoặc còn
  // thuế/phí chưa vào dòng nào, hoặc gõ nhầm.
  const totalMismatch = itemsTotal > 0 && Number(formData.amount) !== itemsTotal;

  const amount = Number(formData.amount) || 0;
  const isTransfer = formData.type === "Transfer";
  const topG = topGroups(suppliers, formData.type === "Refund" ? "Expense" : formData.type, groupNames);
  // Nhóm đang chọn mà không nằm trong bốn nhóm hay dùng thì vẫn phải thấy được nó.
  const chips = formData.categoryGroup && !topG.includes(formData.categoryGroup) ? [formData.categoryGroup, ...topG.slice(0, 3)] : topG;
  const quickSuppliers = !isEditing && !formData.supplier ? topSuppliers(suppliers, formData.type) : [];
  const filledAccount = accounts.find((a) => a.id === formData.accountId)?.name;

  // Nút lưu tự nói còn thiếu gì, thay vì bấm rồi mới báo lỗi.
  // Danh mục tải hỏng thì không có gì để chọn: vẫn cho lưu (như form cũ), kèm nút tải lại.
  const groupsFailed = !groupsLoading && groupNames.length === 0;
  const needsGroup = !isTransfer && !formData.categoryGroup && !isEditing && !groupsFailed;
  const saveLabel = isSubmitting
    ? t("Saving…", "Đang lưu…")
    : amount <= 0
      ? t("Enter the amount", "Nhập số tiền")
      : needsGroup
        ? t("Pick a category to save", "Chọn nhóm để lưu")
        : `${t("Save", "Lưu")} ${formatVND(amount)}${formData.categoryGroup ? ` · ${label(formData.categoryGroup)}` : ""}`;

  const typeOptions: [string, string][] = [
    ["Expense", t("Expense", "Chi")],
    ["Income", t("Income", "Thu")],
    ["Transfer", t("Transfer", "Chuyển khoản")],
  ];
  // Sửa một khoản hoàn tiền hay điều chỉnh: loại của nó phải hiện ra và giữ nguyên.
  // Lấy theo loại LÚC MỞ, không theo loại đang chọn: bấm nhầm sang "Chi" còn quay lại được.
  const original = String(initialData?.type || defaultType);
  if (!typeOptions.some(([v]) => v === original)) {
    typeOptions.push([original, original === "Refund" ? t("Refund", "Hoàn tiền") : original === "Adjustment" ? t("Adjustment", "Điều chỉnh") : original]);
  }
  const title = isEditing
    ? t("Edit entry", "Sửa giao dịch")
    : formData.type === "Income"
      ? t("Record income", "Ghi khoản thu")
      : isTransfer
        ? t("Record a transfer", "Ghi chuyển khoản")
        : t("Record an expense", "Ghi khoản chi");
  const chevron = <ChevronDown size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--color-text-faint)] pointer-events-none" />;
  const chip = (on: boolean) =>
    `min-h-11 px-4 rounded-full text-sm transition-colors ${
      on
        ? "bg-[var(--color-primary)] text-[var(--color-on-primary)] font-semibold"
        : "bg-[var(--color-surface-2)] text-[var(--color-text)] border border-[var(--color-border)] hover:bg-[var(--color-surface-3)]"
    }`;

  const groupPicker = (
    <div role="group" aria-label={t("Category", "Nhóm")}>
      <span className={`${labelClass} mb-2`}>{formData.type === "Income" ? t("Income category", "Nhóm thu nhập") : t("Category", "Nhóm")}</span>
      {groupsFailed && (
        <p className="text-sm text-[var(--color-text)]" role="alert">
          {t("Categories could not be loaded. You can save now and pick one later.", "Chưa tải được danh mục. Có thể lưu trước rồi chọn nhóm sau.")}{" "}
          <button type="button" className="min-h-11 px-2 underline underline-offset-2 font-semibold" onClick={() => reloadCategories()}>{t("Try again", "Thử lại")}</button>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {chips.map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={g === formData.categoryGroup}
            onClick={() => patch(g === formData.categoryGroup ? { categoryGroup: "", subGroup: "" } : { categoryGroup: g, subGroup: "" })}
            className={chip(g === formData.categoryGroup)}
          >
            {label(g)}
          </button>
        ))}
        {groupNames.length > chips.length && (
          <div className="relative">
            <select
              value=""
              onChange={(e) => patch({ categoryGroup: e.target.value, subGroup: "" })}
              aria-label={t("Other category", "Nhóm khác")}
              className={`${chip(false)} appearance-none pr-10 text-base md:text-sm`}
            >
              <option value="" disabled>{t("Other…", "Nhóm khác…")}</option>
              {groupNames.filter((g) => !chips.includes(g)).map((g) => (
                <option key={g} value={g}>{label(g)}</option>
              ))}
            </select>
            {chevron}
          </div>
        )}
      </div>
      {formData.categoryGroup && (
        <div className="mt-3">
          <SubGroupSelect
            value={formData.subGroup}
            group={formData.categoryGroup}
            type={formData.type}
            onChange={(subGroup) => patch({ subGroup })}
            className={`${inputClass} appearance-none pr-10`}
            trailing={chevron}
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`bg-[var(--color-surface)] rounded-3xl w-full max-h-[calc(100dvh-2rem)] shadow-xl overflow-hidden flex flex-col ${
          receiptIds.length > 0 ? "max-w-5xl" : "max-w-xl"
        }`}
      >
        <div className="shrink-0 px-5 md:px-6 pt-4 pb-3 flex justify-between items-center gap-3">
          <h2 className="c-serif text-[var(--color-text)]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Close", "Đóng")}
            className="shrink-0 -mr-2 w-11 h-11 flex items-center justify-center rounded-full text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)] transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {receiptIds.length > 0 && (
            <div className="shrink-0 md:w-2/5 max-h-56 md:max-h-none overflow-y-auto bg-[var(--color-surface-2)] border-b md:border-b-0 md:border-r border-[var(--color-border)] p-4 space-y-3">
              <div className="c-overline flex items-center gap-2">
                <Receipt size={14} />
                {t("Scanned receipt", "Ảnh hoá đơn gốc")}
              </div>
              {receiptIds.map((fid: string) => (
                <a
                  key={fid}
                  href={`/api/drive/download?id=${fid}`}
                  target="_blank"
                  rel="noreferrer"
                  className="block"
                  title={t("Open full size", "Mở ảnh gốc")}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/drive/download?id=${fid}`}
                    alt={t("Receipt", "Hoá đơn")}
                    className="w-full rounded-lg border border-[var(--color-border)]"
                  />
                </a>
              ))}
              <p className="text-xs text-[var(--color-text-faint)]">
                {t(
                  "Check the date and total against the paper before saving.",
                  "Đối chiếu ngày và tổng tiền với tờ hoá đơn trước khi lưu."
                )}
              </p>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto px-5 md:px-6 pb-5 flex flex-col gap-5">
            <div className="c-seg self-stretch" role="group" aria-label={t("Type", "Loại")}>
              {typeOptions.map(([v, name]) => (
                <button key={v} type="button" aria-pressed={formData.type === v} onClick={() => setType(v)} className={`c-seg-opt flex-1 justify-center min-h-11 ${typeOptions.length > 3 ? "max-sm:px-1!" : ""} ${formData.type === v ? "active" : ""}`}>
                  {name}
                </button>
              ))}
            </div>

            {/* Số tiền: thứ duy nhất luôn phải gõ, nên là thứ lớn nhất và đứng đầu. */}
            <div className="text-center">
              <div className="flex items-baseline justify-center gap-1.5">
                <AmountInput
                  name="amount"
                  value={formData.amount}
                  onValueChange={(v) => patch({ amount: v })}
                  placeholder="0"
                  autoFocus={!isEditing}
                  aria-label={t("Amount (VND)", "Số tiền (VND)")}
                  size={Math.max(1, formatAmount(formData.amount).length)}
                  className="max-w-full min-w-0 bg-transparent border-0 p-0 text-center text-[44px] leading-[52px] font-semibold tracking-tight tabular-nums text-[var(--color-text)] placeholder:text-[var(--color-text-faint)] placeholder:opacity-50 focus:outline-none"
                />
                <span className="text-2xl text-[var(--color-text-faint)]" aria-hidden>₫</span>
              </div>
              {totalMismatch && (
                <button
                  type="button"
                  onClick={() => patch({ amount: String(itemsTotal) })}
                  className="min-h-11 px-3 text-xs text-[var(--color-text-muted)] underline underline-offset-2 hover:text-[var(--color-text)]"
                >
                  {t("Line items add up to", "Các dòng cộng lại là")} {formatVND(itemsTotal)}. {t("Use that", "Dùng số này")}
                </button>
              )}
            </div>

            <div>
              <label className={`${labelClass} mb-2`}>
                {formData.type === "Income" ? t("Source", "Nguồn thu") : isTransfer ? t("Payee", "Nội dung / nơi nhận") : t("Where", "Nơi chi")}
              </label>
              <SupplierInput
                value={formData.supplier}
                onChange={(supplier) => patch({ supplier })}
                onSelect={applySupplierDefaults}
                placeholder={formData.type === "Income" ? t("e.g. July salary", "VD: Lương tháng 7") : t("e.g. Coopmart", "VD: Coopmart")}
                className={inputClass}
              />
              {quickSuppliers.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {quickSuppliers.map((q) => (
                    <button key={q.name} type="button" onClick={() => { patch({ supplier: q.name }); applySupplierDefaults(q); }} className={`${chip(false)} max-w-full truncate`}>
                      {q.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!isTransfer && groupPicker}

            <div className={`grid grid-cols-1 gap-4 ${accounts.length > 0 ? "sm:grid-cols-2" : ""}`}>
              <div className="min-w-0">
                <label className={`${labelClass} mb-2`}>{t("Date", "Ngày")}</label>
                <CustomDatePicker value={formData.date} onChange={(v) => patch({ date: v })} aria-label={t("Date", "Ngày")} />
              </div>
              {/* Dưới `credit_card` có ba thẻ thì "trả bằng thẻ" không đủ: phải biết
                  thẻ NÀO, nếu không dư nợ thẻ đứng im. */}
              <AccountSelect
                accounts={accounts}
                value={formData.accountId}
                onChange={pickAccount}
                type={formData.type}
                paymentMethod={paymentMethod}
                selectClassName={inputClass}
                labelClassName={`${labelClass} mb-2`}
              />
              {/* Chuyển khoản chạm vào HAI tài khoản: trả thẻ tín dụng thì tiền rời
                  ngân hàng và dư nợ thẻ giảm. */}
              {accounts.length > 0 && isTransfer && (
                <div className="sm:col-start-2">
                  <label className={`${labelClass} mb-2`}>{t("Money into", "Chuyển tới tài khoản")}</label>
                  <div className="relative">
                    <select value={formData.toAccountId} onChange={(e) => patch({ toAccountId: e.target.value })} className={`${inputClass} appearance-none pr-10`}>
                      <option value="">{t("— Not set —", "— Chưa chọn —")}</option>
                      {accounts.filter((a) => a.id !== formData.accountId).map((a) => (
                        <option key={a.id} value={a.id}>{a.name}{a.last4 ? ` ···${a.last4}` : ""}</option>
                      ))}
                    </select>
                    {chevron}
                  </div>
                </div>
              )}
            </div>

            {filledFrom && (
              <p className="text-sm text-[var(--color-text-muted)]" role="status">
                {t("Filled from earlier entries at", "Điền theo những lần trước ở")} <b className="text-[var(--color-text)]">{filledFrom}</b>
                {": "}
                {[formData.categoryGroup && label(formData.categoryGroup), formData.subGroup && label(formData.subGroup), filledAccount].filter(Boolean).join(" · ")}
                {". "}{t("Change anything.", "Đổi tuỳ ý.")}
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              aria-expanded={showMore}
              className="min-h-11 flex items-center justify-between gap-3 border-t border-[var(--color-border)] pt-3 text-sm font-semibold text-[var(--color-text)]"
            >
              <span>
                {t("More details", "Thêm chi tiết")}
                <span className="ml-2 font-normal text-[var(--color-text-muted)]">{t("payment, project, items, notes", "cách trả, dự án, món hàng, ghi chú")}</span>
              </span>
              <ChevronDown size={18} className={`flex-none transition-transform ${showMore ? "rotate-180" : ""}`} aria-hidden />
            </button>

            {showMore && (
              <>
                {isTransfer && groupPicker}
                <div>
                  <label className={`${labelClass} mb-2`}>{t("Payment", "Cách trả")}</label>
                  <div className="relative">
                    <select
                      value={paymentMethod}
                      onChange={(e) => { setPayTouched(true); patch({ paymentMethod: e.target.value }); }}
                      className={`${inputClass} appearance-none pr-10`}
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>{t(PAYMENT_METHOD_EN[m] ?? m, PAYMENT_METHOD_LABELS[m])}</option>
                      ))}
                    </select>
                    {chevron}
                  </div>
                  {!payTouched && formData.accountId && (
                    <p className="mt-1.5 text-xs text-[var(--color-text-faint)]">{t("Follows the account above.", "Đi theo tài khoản ở trên.")}</p>
                  )}
                </div>

                {/* Phân bổ dự án: chi = vốn/giá thành, thu = doanh thu. */}
                <ProjectSplitEditor
                  projects={projects}
                  value={formData.projectSplits}
                  onChange={(splits) => patch({ projectSplits: splits })}
                  type={formData.type}
                  totalAmount={formData.amount}
                  categoryGroup={formData.categoryGroup}
                  selectClassName={inputClass}
                  labelClassName={`${labelClass} mb-2`}
                />

                <div>
                  <div className="flex justify-between items-center gap-3 mb-3">
                    <h3 className="c-h5 text-[var(--color-text)]">{t("Line items", "Chi tiết món hàng")}</h3>
                    <button
                      type="button"
                      onClick={() => updateItems([...items, { productName: "", quantity: 1, unitPrice: 0, totalPrice: 0 }])}
                      className="c-btn c-btn-secondary c-btn-sm min-h-11 md:min-h-9"
                    >
                      <Plus size={14} /> {t("Add row", "Thêm dòng")}
                    </button>
                  </div>
                  <LineItemsEditor items={items} onChange={handleItemChange} onRemove={handleRemoveItem} />
                </div>

                <div>
                  <label className={`${labelClass} mb-2`}>{t("Notes", "Ghi chú")}</label>
                  <textarea value={formData.notes} onChange={(e) => patch({ notes: e.target.value })} aria-label={t("Notes", "Ghi chú")} className={`${inputClass} min-h-[80px] resize-none`} />
                </div>
              </>
            )}

            {isEditing && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={isSubmitting}
                className={`min-h-11 self-start inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-error)] ${confirmDelete ? "px-4 rounded-full bg-[var(--color-error-tint)]" : ""}`}
              >
                <Trash2 size={16} aria-hidden />
                {confirmDelete ? t("Tap again to delete for good", "Bấm lần nữa để xoá hẳn") : t("Delete this entry", "Xoá giao dịch này")}
              </button>
            )}
          </div>
        </div>

        <div className="shrink-0 px-5 md:px-6 py-4 border-t border-[var(--color-border)]">
          {error && <p role="alert" className="mb-3 text-sm text-[var(--color-error)] bg-[var(--color-error-tint)] p-3 rounded-xl">{error}</p>}
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting || amount <= 0 || needsGroup}
            className="c-btn c-btn-primary w-full min-h-12 justify-center"
          >
            {isSubmitting && <Loader2 size={16} className="animate-spin" />}
            <span className="truncate">{saveLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
