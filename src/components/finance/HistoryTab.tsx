"use client";

import { useState, useEffect } from "react";
import { Search, Filter, Edit2, Trash2, X } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import CustomMonthPicker from "@/components/ui/CustomMonthPicker";
import CustomDatePicker from "@/components/ui/CustomDatePicker";
import TransactionModal from "./TransactionModal";
import { thisMonthLocalIso } from "@/lib/localDate";
import { normalizeSupplier, PAYMENT_METHOD_EN, PAYMENT_METHOD_LABELS } from "@/lib/invoice";
import { useCategories } from "@/lib/useCategories";
import { useAccounts } from "@/lib/useAccounts";
import { groupByDay, ledgerTotals } from "@/lib/ledgerTotals";
import { dmy, weekdayDate } from "@/lib/dayNav";
import TxLine, { signedSpend } from "./TxLine";
import TransactionCalendar from "./TransactionCalendar";
import GroupCoverage from "./GroupCoverage";
import { formatVND } from "@/lib/formatMoney";
import { en } from "@/lib/plural";
import PageIntro from "@/components/PageIntro";

interface Transaction {
  id: string;
  date: string;
  type: string;
  supplier: string;
  amount: number;
  category: string;
  subGroup: string;
  paymentMethod: string;
  source: string;
  /** Id ảnh trên Drive, nhiều ảnh thì ngăn bằng dấu phẩy. */
  driveFileId: string | null;
  note: string;
  accountId: string | null;
  toAccountId: string | null;
  projectSplits: { projectId: string; costCategory: string; percentage: number; notes: string | null }[];
  items?: any[];
}

/** Số ngày vẽ ra trong một lượt. Khoảng nhiều tháng có thể tới 2.000 dòng. */
const DAYS_PER_PAGE = 45;

export default function HistoryTab() {
  const { t, language } = useLanguage();
  const vi = language === "vi";
  const { label } = useCategories();
  const accounts = useAccounts();
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const [selectedMonth, setSelectedMonth] = useState(() => thisMonthLocalIso());
  const [typeFilter, setTypeFilter] = useState("All");
  // Ngày đang lọc, chọn bằng cách chạm vào ô trên lịch. Rỗng là xem cả tháng.
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [catFilter, setCatFilter] = useState("All");
  const [payFilter, setPayFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  // Khoảng ngày. Khác mọi ô lọc còn lại ở một điểm quan trọng: nó đổi DỮ LIỆU
  // ĐƯỢC TẢI VỀ chứ không lọc trong bộ nhớ, vì quãng có thể trải nhiều tháng.
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [truncated, setTruncated] = useState(false);
  // Tải hỏng phải khác "không có giao dịch nào": một đằng là chưa biết, một đằng là 0.
  const [failed, setFailed] = useState(false);
  const [dayLimit, setDayLimit] = useState(DAYS_PER_PAGE);

  const [isLoading, setIsLoading] = useState(true);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<any>(null);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  const rangeActive = Boolean(fromDate || toDate);

  const loadTransactions = async (controller?: AbortController) => {
    setIsLoading(true);
    setDayLimit(DAYS_PER_PAGE);
    try {
      const monthParam = selectedMonth || thisMonthLocalIso();
      const params = rangeActive
        ? new URLSearchParams({ ...(fromDate && { from: fromDate }), ...(toDate && { to: toDate }) })
        : new URLSearchParams({ month: monthParam });
      const res = await fetch(`/api/finance/history?${params}`, {
        signal: controller?.signal
      });
      const result = await res.json().catch(() => null);
      if (res.ok && result?.success) {
        setTransactions(result.data);
        setTruncated(Boolean(result.truncated));
        setFailed(false);
      } else {
        setTransactions([]);
        setTruncated(false);
        setFailed(true);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setTransactions([]);
        setTruncated(false);
        setFailed(true);
      }
    } finally {
      if (!controller?.signal.aborted) setIsLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    loadTransactions(controller);
    return () => controller.abort();
    // Chỉ tháng và khoảng ngày mới cần gọi lại máy chủ — hai thứ đó quyết định
    // dữ liệu nào được tải. Loại giao dịch, nhóm, cách trả... đều lọc trong bộ
    // nhớ từ cùng một mảng đã tải.
  }, [selectedMonth, fromDate, toDate]);

  // Đổi tháng thì bỏ bộ lọc ngày: giữ lại sẽ trỏ tới một ngày không còn nằm
  // trong tháng đang xem, và danh sách trống trơn mà không rõ vì sao.
  const [lastMonth, setLastMonth] = useState(selectedMonth);
  if (selectedMonth !== lastMonth) {
    setLastMonth(selectedMonth);
    setSelectedDay(null);
  }

  const handleDelete = async (id: string) => {
    if (!confirm(t("Are you sure you want to delete this transaction?", "Bạn có chắc chắn muốn xoá giao dịch này không?"))) return;
    
    setIsDeleting(id);
    try {
      const res = await fetch(`/api/finance/transaction?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        setTransactions(prev => prev.filter(t => t.id !== id));
      } else {
        alert(t("Could not delete the transaction.", "Không xoá được giao dịch."));
      }
    } catch (err) {
      alert(t("Could not delete the transaction.", "Không xoá được giao dịch."));
    } finally {
      setIsDeleting(null);
    }
  };

  // Mọi bộ lọc chạy trong bộ nhớ, không gọi lại máy chủ: dữ liệu của cả tháng
  // đã nằm sẵn trong `transactions`.
  //
  // Tìm kiếm bỏ dấu bằng `normalizeSupplier` — cùng hàm mà luồng OCR dùng để
  // dò trùng nhà cung cấp. Gõ "ca phe" phải ra "Cà phê Cốc", vì không ai gõ
  // dấu khi đang tìm vội.
  const q = normalizeSupplier(query);
  const qDigits = query.replace(/[^0-9]/g, "");

  const matches = (tx: Transaction) => {
    if (!query.trim()) return true;
    if (q) {
      const hay = normalizeSupplier(
        // Cả tên chuẩn lẫn nhãn Việt: màn hình hiện "Ăn uống" thì gõ "an uong" phải ra.
        [tx.supplier, tx.category, label(tx.category), tx.subGroup, label(tx.subGroup), tx.note].join(" ")
      );
      if (hay.includes(q)) return true;
    }
    // Gõ số thì tìm theo số tiền, kể cả khi gõ có dấu chấm ngăn nghìn.
    if (qDigits && String(tx.amount).includes(qDigits)) return true;
    return false;
  };

  const isIncomplete = (tx: Transaction) =>
    !tx.subGroup || tx.paymentMethod === "unknown" || !(tx.items?.length);

  const shown = transactions
    .filter((tx) => typeFilter === "All" || tx.type === typeFilter)
    .filter((tx) => !selectedDay || tx.date === selectedDay)
    .filter((tx) => catFilter === "All" || tx.category === catFilter)
    .filter((tx) => payFilter === "All" || tx.paymentMethod === payFilter)
    .filter((tx) => sourceFilter === "All" || tx.source === sourceFilter)
    .filter((tx) => !onlyIncomplete || isIncomplete(tx))
    .filter(matches);

  // Nhóm chi tiêu lấy từ chính dữ liệu đang có, không lấy từ bảng Category:
  // lọc theo một nhóm không xuất hiện trong tháng chỉ cho ra danh sách trống.
  const categories = [...new Set(transactions.map((tx) => tx.category))].sort();
  const activeFilters =
    ((typeFilter !== "All" ? 1 : 0) +
    (catFilter !== "All" ? 1 : 0) +
    (payFilter !== "All" ? 1 : 0) +
    (sourceFilter !== "All" ? 1 : 0) +
    (onlyIncomplete ? 1 : 0)) +
    (fromDate || toDate ? 1 : 0);

  const clearFilters = () => {
    setTypeFilter("All");
    setCatFilter("All");
    setPayFilter("All");
    setSourceFilter("All");
    setOnlyIncomplete(false);
    setFromDate("");
    setToDate("");
  };

  const handleEdit = (tx: Transaction) => {
    // Chuyển sang hình dạng mà modal cần. PHẢI mang theo `subGroup` và
    // `paymentMethod`: thiếu chúng thì form mở ra với ô trống rồi ghi đè mất
    // giá trị thật khi lưu.
    setSelectedTx({
      id: tx.id,
      date: tx.date,
      type: tx.type,
      supplier: tx.supplier,
      amount: tx.amount, // Total amount
      categoryGroup: tx.category,
      subGroup: tx.subGroup,
      paymentMethod: tx.paymentMethod,
      source: tx.source,
      driveFileId: tx.driveFileId,
      notes: tx.note,
      totalAmount: tx.amount,
      accountId: tx.accountId,
      toAccountId: tx.toAccountId,
      projectSplits: tx.projectSplits,
      items: tx.items
    });
    setEditModalOpen(true);
  };

  // Đang thu hẹp danh sách bằng thứ gì đó ngoài tháng — quyết định câu chữ và
  // nút của trạng thái trống.
  const narrowed = Boolean(query.trim() || activeFilters > 0 || selectedDay);

  // Tổng của ĐÚNG những dòng đang hiện, và từng ngày. Cùng công thức với thẻ Ngày.
  const totals = ledgerTotals(shown);
  const byDay = groupByDay(shown);
  const visibleDays = byDay.slice(0, dayLimit);
  const incomeOnly = totals.spent === 0 && totals.income > 0;
  const scope = [
    selectedDay
      ? dmy(selectedDay)
      : rangeActive
        ? `${fromDate ? dmy(fromDate) : t("the beginning", "đầu kỳ")} → ${toDate ? dmy(toDate) : t("today", "hôm nay")}`
        : `${selectedMonth.slice(5, 7)}/${selectedMonth.slice(0, 4)}`,
    catFilter !== "All" ? label(catFilter) : t("all groups", "tất cả nhóm"),
    query.trim() && `“${query.trim()}”`,
  ].filter(Boolean).join(" · ");
  const extras = [
    !incomeOnly && totals.income > 0 && `${t("Income", "Thu")} +${formatVND(totals.income)}`,
    totals.principal > 0 && `${t("Loan principal", "Trả gốc nợ")} ${formatVND(totals.principal)}`,
    totals.transfer > 0 && `${t("Transfers", "Chuyển khoản")} ${formatVND(totals.transfer)}`,
  ].filter(Boolean) as string[];

  // `type` lưu tiếng Anh trong DB; chỉ đổi phần CHỮ hiển thị.
  const typeLabel = (type: string) => {
    switch (type.toLowerCase()) {
      case "income": return t("Income", "Thu nhập");
      case "expense": return t("Expense", "Chi phí");
      case "transfer": return t("Transfer", "Chuyển khoản");
      case "refund": return t("Refund", "Hoàn tiền");
      case "adjustment": return t("Adjustment", "Điều chỉnh");
      default: return type;
    }
  };
  // Vùng chạm 44px và cách nhau 12px. Trước đây hai nút chỉ 28px và sát nhau —
  // trên điện thoại rất dễ bấm nhầm sang nút xoá, mà xoá thì không lấy lại được.
  const rowActions = (tx: Transaction) => (
    <div className="flex flex-none justify-end md:gap-2 -mr-3">
      <button
        onClick={() => handleEdit(tx)}
        disabled={isDeleting === tx.id}
        aria-label={t("Edit", "Chỉnh sửa")}
        title={t("Edit", "Chỉnh sửa")}
        className="w-11 h-11 flex items-center justify-center rounded-xl text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)] transition-colors"
      >
        <Edit2 size={16} />
      </button>
      <button
        onClick={() => handleDelete(tx.id)}
        disabled={isDeleting === tx.id}
        aria-label={t("Delete", "Xoá")}
        title={t("Delete", "Xoá")}
        className="w-11 h-11 flex items-center justify-center rounded-xl text-[var(--color-text-faint)] hover:text-[var(--color-error)] hover:bg-[var(--color-error-tint)] transition-colors disabled:opacity-50"
      >
        {isDeleting === tx.id ? <span className="animate-spin inline-block">⍥</span> : <Trash2 size={16} />}
      </button>
    </div>
  );

  // Câu kết luận: đếm theo danh sách đang tải (tháng đang chọn hoặc khoảng ngày).
  const nExpense = transactions.filter((x) => x.type.toLowerCase() === "expense").length;
  const nIncome = transactions.filter((x) => x.type.toLowerCase() === "income").length;
  const lede = isLoading || failed
    ? ""
    : transactions.length === 0
      ? t("No transactions in this period — scan a receipt or add one by hand and they appear here.", "Kỳ này chưa có giao dịch nào — quét hoá đơn hoặc ghi tay một khoản, chúng sẽ hiện ở đây.")
      : t(
          `${en(transactions.length, "transaction")} in this period: ${en(nExpense, "expense")}, ${en(nIncome, "income entry", "income entries")}.`,
          `${transactions.length} giao dịch trong kỳ: ${nExpense} chi, ${nIncome} thu.`
        );

  return (
    <div className="space-y-8 animate-in fade-in">
      {/* Đầu trang chỉ còn chọn tháng — nó quyết định DỮ LIỆU NÀO được tải
          về. Mọi thứ chỉ thu hẹp danh sách đã có đều nằm trong bảng lọc bên
          dưới, để không lẫn hai loại điều khiển vào nhau. */}
      <PageIntro
        title={t("Transaction History", "Lịch sử giao dịch")}
        kicker={rangeActive ? t("Date range", "Khoảng ngày") : `${selectedMonth.slice(5, 7)}/${selectedMonth.slice(0, 4)}`}
        lede={lede}
        aside={<CustomMonthPicker value={selectedMonth} onChange={setSelectedMonth} />}
      />

      {/* Soi kỳ thiếu trước, rồi mới xuống chi tiết từng ngày: danh sách phẳng
          chỉ hiện thứ đã nhập, không bao giờ cho thấy chỗ còn trống. */}
      <GroupCoverage onPickMonth={(m) => { setSelectedMonth(m); setFromDate(""); setToDate(""); }} />

      {/* Lịch tháng chỉ có nghĩa khi danh sách đúng bằng một tháng. Đang lọc
          theo khoảng ngày mà vẫn vẽ lịch tháng thì các ô hiện số của một quãng
          khác với quãng đang xem — sai mà không có gì báo. */}
      {rangeActive ? (
        <div className="c-glass px-5 py-2 text-sm text-[var(--color-text-muted)] flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            {t("Filtering by date range", "Đang lọc theo khoảng ngày")}:{" "}
            <b className="font-semibold tabular-nums text-[var(--color-text)]">
              {fromDate ? dmy(fromDate) : t("the beginning", "đầu kỳ")} → {toDate ? dmy(toDate) : t("today", "hôm nay")}
            </b>
          </span>
          <button
            onClick={() => { setFromDate(""); setToDate(""); }}
            className="min-h-11 px-3 underline underline-offset-2 hover:text-[var(--color-text)]"
          >
            {t("Back to monthly view", "Quay lại xem theo tháng")}
          </button>
        </div>
      ) : (
        <TransactionCalendar
          month={selectedMonth}
          transactions={transactions}
          selectedDay={selectedDay}
          onSelectDay={setSelectedDay}
        />
      )}

      <div className="c-glass overflow-hidden">
        <div className="p-4 border-b border-[var(--color-border)] flex items-center gap-2">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-faint)]" size={16} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("Search transactions...", "Tìm kiếm giao dịch...")}
              className="w-full bg-[var(--color-surface-2)] border-none rounded-full pl-9 pr-10 min-h-11 text-base md:text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-accent)] focus:outline-none"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                aria-label={t("Clear search", "Xoá tìm kiếm")}
                className="absolute right-0 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center rounded-full text-[var(--color-text-faint)] hover:text-[var(--color-text)]"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <button
            onClick={() => setFilterOpen((v) => !v)}
            aria-expanded={filterOpen}
            aria-label={t("Filters", "Bộ lọc")}
            className={`relative flex-none w-11 h-11 flex items-center justify-center rounded-full transition-colors ${
              filterOpen || activeFilters > 0
                ? "bg-[var(--color-surface-2)] text-[var(--color-text)]"
                : "text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)]"
            }`}
          >
            <Filter size={18} />
            {activeFilters > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[var(--color-primary)] text-[var(--color-on-primary)] text-[10px] c-micro font-bold tabular-nums flex items-center justify-center">
                {activeFilters}
              </span>
            )}
          </button>
        </div>

        {/* Bảng lọc mở rộng theo chiều dọc thay vì popover nổi: trên điện thoại
            popover neo vào một nút 44px rất dễ tràn mép màn hình. */}
        {filterOpen && (
          <div className="p-4 border-b border-[var(--color-border)] bg-[var(--color-surface-2)] grid grid-cols-1 md:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="block c-overline text-[var(--color-text-muted)]">
                {t("Type", "Loại")}
              </span>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-3 py-2.5 min-h-11 text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
              >
                <option value="All">{t("All types", "Tất cả các loại")}</option>
                <option value="Income">{t("Income", "Thu nhập")}</option>
                <option value="Expense">{t("Expense", "Chi phí")}</option>
                <option value="Transfer">{t("Transfer", "Chuyển khoản")}</option>
                <option value="Refund">{t("Refund", "Hoàn tiền")}</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="block c-overline text-[var(--color-text-muted)]">
                {t("Category", "Nhóm chi tiêu")}
              </span>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-3 py-2.5 min-h-11 text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
              >
                <option value="All">{t("All", "Tất cả")}</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{label(c)}</option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="block c-overline text-[var(--color-text-muted)]">
                {t("Payment", "Cách thanh toán")}
              </span>
              <select
                value={payFilter}
                onChange={(e) => setPayFilter(e.target.value)}
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-3 py-2.5 min-h-11 text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
              >
                <option value="All">{t("All", "Tất cả")}</option>
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, name]) => (
                  <option key={k} value={k}>{t(PAYMENT_METHOD_EN[k] ?? k, name)}</option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="block c-overline text-[var(--color-text-muted)]">
                {t("Source", "Nguồn")}
              </span>
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-3 py-2.5 min-h-11 text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
              >
                <option value="All">{t("All", "Tất cả")}</option>
                <option value="manual">{t("Entered by hand", "Nhập tay")}</option>
                <option value="ocr">{t("Scanned receipt", "Quét hoá đơn")}</option>
                <option value="debt">{t("From loan schedule", "Từ lịch trả nợ")}</option>
              </select>
            </label>

            {/* Khoảng ngày cắt ngang tháng đang chọn — đặt cạnh các ô lọc khác
                nhưng nói rõ nó tải lại dữ liệu, không chỉ thu hẹp danh sách. */}
            <label className="flex flex-col gap-1.5 md:col-span-2">
              <span className="block c-overline text-[var(--color-text-muted)]">
                {t("From date", "Từ ngày")}
              </span>
              <CustomDatePicker
                value={fromDate}
                onChange={setFromDate}
                allowClear
                placeholder={t("Any start", "Không giới hạn")}
                aria-label={t("From date", "Từ ngày")}
                className="w-full flex items-center justify-between gap-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-3 py-2.5 min-h-11 text-left text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
              />
            </label>

            <label className="flex flex-col gap-1.5 md:col-span-2">
              <span className="block c-overline text-[var(--color-text-muted)]">
                {t("To date", "Đến ngày")}
              </span>
              <CustomDatePicker
                value={toDate}
                onChange={setToDate}
                allowClear
                placeholder={t("Any end", "Không giới hạn")}
                aria-label={t("To date", "Đến ngày")}
                className="w-full flex items-center justify-between gap-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-3 py-2.5 min-h-11 text-left text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
              />
            </label>

            {fromDate && toDate && fromDate > toDate && (
              <p className="md:col-span-4 text-sm text-[var(--color-error)]">
                {t("Start date is after end date — no rows can match.", "Ngày bắt đầu sau ngày kết thúc — không dòng nào khớp được.")}
              </p>
            )}

            <div className="md:col-span-4 flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 min-h-11 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyIncomplete}
                  onChange={(e) => setOnlyIncomplete(e.target.checked)}
                  className="w-5 h-5 accent-[var(--color-primary)]"
                />
                <span className="text-sm text-[var(--color-text)]">
                  {t("Only rows missing data", "Chỉ dòng còn thiếu dữ liệu")}
                </span>
              </label>
              {activeFilters > 0 && (
                <button
                  onClick={clearFilters}
                  className="text-sm min-h-11 px-3 text-[var(--color-text-muted)] underline underline-offset-2 hover:text-[var(--color-text)]"
                >
                  {t("Clear filters", "Xoá bộ lọc")}
                </button>
              )}
            </div>
          </div>
        )}

        {truncated && !isLoading && (
          <p role="alert" className="px-4 md:px-5 py-3 border-b border-[var(--color-border)] text-sm text-[var(--color-text)]">
            {t(
              "Only the 2,000 most recent transactions are loaded, so the total below is incomplete. Narrow the date range.",
              "Mới tải 2.000 giao dịch gần nhất nên tổng bên dưới chưa đủ. Hãy thu hẹp khoảng ngày."
            )}
          </p>
        )}

        {/* Khối đặc duy nhất của tab: tổng của đúng những dòng đang hiện bên dưới. */}
        {!isLoading && !failed && shown.length > 0 && (
          <div className="p-4">
            <div className="c-card c-solid px-5 py-4" aria-live="polite">
              <p className="text-xs text-[var(--color-text-muted)]">{scope}</p>
              <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="text-sm">
                  {t(en(totals.count, "entry", "entries"), `${totals.count} khoản`)}
                  {!incomeOnly && ` · ${t("spent, refunds deducted", "chi, đã trừ hoàn tiền")}`}
                </span>
                <span className="text-[28px] leading-tight font-bold tabular-nums whitespace-nowrap">
                  {incomeOnly ? `+${formatVND(totals.income)}` : signedSpend(totals.spent)}
                </span>
              </div>
              {extras.length > 0 && (
                <p className="mt-1 text-xs tabular-nums text-[var(--color-text-muted)]">{extras.join(" · ")}</p>
              )}
            </div>
          </div>
        )}

        {isLoading ? (
          <p className="p-5 text-sm text-[var(--color-text-faint)]">{t("Loading...", "Đang tải...")}</p>
        ) : failed ? (
          <div role="alert" className="p-6 md:p-8 flex flex-col items-center gap-3 text-center">
            <h3 className="c-h5 text-[var(--color-text)]">{t("Could not load transactions", "Không tải được giao dịch")}</h3>
            <p className="text-sm text-[var(--color-text-muted)]">
              {t("Your data is still there. Check the connection and try again.", "Dữ liệu vẫn còn nguyên. Kiểm tra mạng rồi thử lại.")}
            </p>
            <button onClick={() => loadTransactions()} className="c-btn c-btn-secondary">{t("Try again", "Thử lại")}</button>
          </div>
        ) : shown.length === 0 ? (
          <div className="p-6 md:p-8 flex flex-col items-center gap-2 text-center">
            <h3 className="c-h5 text-[var(--color-text)]">
              {narrowed
                ? t("No transactions match", "Không có giao dịch nào khớp")
                : t("No transactions in this period", "Chưa có giao dịch nào trong kỳ này")}
            </h3>
            <p className="text-sm text-[var(--color-text-muted)] max-w-xl">
              {narrowed
                ? t(
                    "The search, day or filters above leave nothing to show.",
                    "Ô tìm kiếm, ngày đang chọn hoặc bộ lọc phía trên không để lại dòng nào."
                  )
                : t(
                    "Pick another month, or record a transaction from the Overview tab.",
                    "Chọn tháng khác, hoặc ghi một giao dịch từ tab Tổng quan."
                  )}
            </p>
            {narrowed && (
              <button
                onClick={() => { clearFilters(); setQuery(""); setSelectedDay(null); }}
                className="mt-3 c-btn c-btn-secondary"
              >
                {t("Clear search and filters", "Xoá tìm kiếm và bộ lọc")}
              </button>
            )}
          </div>
        ) : (
          <div className="pb-3">
            {visibleDays.map((d) => (
              <section key={d.date}>
                <h4 className="flex items-baseline justify-between gap-3 px-[var(--card-pad)] pt-4 pb-1 text-[13px] font-semibold text-[var(--color-text-muted)]">
                  <span>{weekdayDate(d.date, vi)}{rangeActive ? `/${d.date.slice(0, 4)}` : ""}</span>
                  <span className="tabular-nums text-[var(--color-text)]">
                    {d.totals.spent !== 0
                      ? signedSpend(d.totals.spent)
                      : d.totals.income > 0
                        ? `+${formatVND(d.totals.income)}`
                        : ""}
                  </span>
                </h4>
                <ul>
                  {d.rows.map((tx) => {
                    const kind = tx.type.toLowerCase();
                    return (
                      <TxLine
                        key={tx.id}
                        title={tx.supplier || label(tx.category)}
                        type={tx.type}
                        amount={tx.amount}
                        group={tx.category}
                        meta={[
                          // Chi và thu đã rõ qua dấu; loại khác thì phải gọi tên.
                          kind !== "expense" && kind !== "income" && typeLabel(tx.type),
                          label(tx.category),
                          tx.subGroup && label(tx.subGroup),
                          (tx.accountId && accountName.get(tx.accountId)) ||
                            (tx.paymentMethod !== "unknown" &&
                              t(PAYMENT_METHOD_EN[tx.paymentMethod] ?? tx.paymentMethod, PAYMENT_METHOD_LABELS[tx.paymentMethod] ?? tx.paymentMethod)),
                        ].filter(Boolean).join(" · ")}
                        note={tx.note}
                        actions={rowActions(tx)}
                      />
                    );
                  })}
                </ul>
              </section>
            ))}
            {byDay.length > visibleDays.length && (
              <div className="p-4 text-center">
                <button onClick={() => setDayLimit((n) => n + DAYS_PER_PAGE)} className="c-btn c-btn-secondary">
                  {t(`Show ${byDay.length - visibleDays.length} earlier days`, `Hiện thêm ${byDay.length - visibleDays.length} ngày cũ hơn`)}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <TransactionModal 
        isOpen={editModalOpen} 
        onClose={() => setEditModalOpen(false)} 
        onSuccess={() => loadTransactions()} 
        defaultType={selectedTx?.type || "Expense"}
        initialData={selectedTx}
      />
    </div>
  );
}
