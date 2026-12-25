"use client";

import { useState, useEffect } from "react";
import { ChevronDown, Filter, Search, X } from "lucide-react";
import CustomMonthPicker from "@/components/ui/CustomMonthPicker";
import CustomDatePicker from "@/components/ui/CustomDatePicker";
import PageIntro from "@/components/PageIntro";
import { GlassCard } from "@/components/charts/GlassCard";
import { thisMonthLocalIso, todayLocalIso } from "@/lib/localDate";
import { normalizeSupplier, PAYMENT_METHOD_EN, PAYMENT_METHOD_LABELS } from "@/lib/invoice";
import type { LedgerRow } from "@/lib/explore";
import { useExplore } from "@/lib/useExplore";
import { groupByDay } from "@/lib/ledgerTotals";
import { dmy } from "@/lib/dayNav";
import TransactionModal from "./TransactionModal";
import GroupCoverage from "./GroupCoverage";
import LoadFailed from "./LoadFailed";
import { DayBook, HistoryHero, MonthCalendar, monthDays, RangePills } from "./explore/historyCards";
import { useLook } from "./explore/look";
import { useWords } from "./explore/words";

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
const NO_ROWS: LedgerRow[] = [];
const NO_ACCOUNTS: Record<string, string> = {};

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="fs-pick">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <ChevronDown aria-hidden />
    </label>
  );
}

export default function HistoryTab() {
  const [refreshKey, setRefreshKey] = useState(0);
  // Sổ rút gọn chỉ để lấy màu của từng nhóm và tên tài khoản (gồm cả tài khoản đã
  // đóng); danh sách thì vẫn từ api/finance/history. Đọc hỏng thì chỉ mất màu.
  const { book } = useExplore(refreshKey);
  const names = book?.accounts ?? NO_ACCOUNTS;
  const words = useWords(names);
  const { t, vi, label } = words;
  const look = useLook(book?.rows ?? NO_ROWS, "out", names, vi);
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

  const rangeActive = Boolean(fromDate || toDate);

  /** `quiet`: tải lại sau khi sửa. Giữ danh sách và số ngày đã mở, để dòng vừa sửa còn trước mắt. */
  const loadTransactions = async (controller?: AbortController, quiet = false) => {
    if (!quiet) {
      setIsLoading(true);
      setDayLimit(DAYS_PER_PAGE);
    }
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

  /** Đã lọc, trừ ngày đang chọn: lịch cần cả tháng để còn chỗ bấm sang ngày khác. */
  const filtered = transactions
    .filter((tx) => typeFilter === "All" || tx.type === typeFilter)
    .filter((tx) => catFilter === "All" || tx.category === catFilter)
    .filter((tx) => payFilter === "All" || tx.paymentMethod === payFilter)
    .filter((tx) => sourceFilter === "All" || tx.source === sourceFilter)
    .filter((tx) => !onlyIncomplete || isIncomplete(tx))
    .filter(matches);
  const shown = selectedDay ? filtered.filter((tx) => tx.date === selectedDay) : filtered;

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
    setSelectedDay(null);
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

  // Đang thu hẹp danh sách bằng thứ gì đó ngoài tháng: quyết định câu chữ và
  // nút của trạng thái trống.
  const narrowed = Boolean(query.trim() || activeFilters > 0 || selectedDay);
  const byDay = groupByDay(shown);
  const visibleDays = byDay.slice(0, dayLimit);
  const today = todayLocalIso();
  const calendar = rangeActive ? null : monthDays(selectedMonth || thisMonthLocalIso(), today, transactions);
  const rangeText = `${fromDate ? dmy(fromDate) : t("the beginning", "đầu kỳ")} – ${toDate ? dmy(toDate) : t("today", "hôm nay")}`;
  const scope = [
    selectedDay ? dmy(selectedDay) : rangeActive ? rangeText : `${t("Month", "Tháng")} ${words.monthYear(selectedMonth)}`,
    catFilter !== "All" && label(catFilter),
    query.trim() && `“${query.trim()}”`,
  ].filter(Boolean).join(", ");
  const clearRange = () => { setFromDate(""); setToDate(""); };
  const clearAll = () => { clearFilters(); setQuery(""); };

  // `type` lưu tiếng Anh trong DB; chỉ đổi phần CHỮ hiển thị.
  const typeLabel = (type: string) => {
    switch (type.toLowerCase()) {
      case "transfer": return t("Transfer", "Chuyển khoản");
      case "refund": return t("Refund", "Hoàn tiền");
      case "adjustment": return t("Adjustment", "Điều chỉnh");
      default: return type;
    }
  };
  const payLabel = (k: string) => t(PAYMENT_METHOD_EN[k] ?? k, PAYMENT_METHOD_LABELS[k] ?? k);
  const meta = (tx: Transaction) => {
    const kind = tx.type.toLowerCase();
    return [
      // Chi và thu đã rõ qua dấu; loại khác thì phải gọi tên.
      kind !== "expense" && kind !== "income" && typeLabel(tx.type),
      label(tx.category),
      tx.subGroup && label(tx.subGroup),
      (tx.accountId && names[tx.accountId]) || (tx.paymentMethod !== "unknown" && payLabel(tx.paymentMethod)),
    ].filter(Boolean).join(", ");
  };
  const all = t("All", "Tất cả");

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Đầu trang chỉ còn chọn tháng: nó quyết định DỮ LIỆU NÀO được tải về. Mọi
          thứ chỉ thu hẹp danh sách đã có nằm ở thanh tìm và lọc bên dưới. */}
      <PageIntro title={t("Transaction History", "Lịch sử giao dịch")} aside={<CustomMonthPicker value={selectedMonth} onChange={setSelectedMonth} />} />

      <div className="fs-grid">
        <GlassCard className="fs-w12 fs-find">
          <div className="bar">
            <label className="q">
              <Search size={18} aria-hidden />
              <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t("Search transactions", "Tìm giao dịch")} placeholder={t("Place, group, note or amount", "Nơi chi, nhóm, ghi chú hoặc số tiền")} />
              {query && <button type="button" onClick={() => setQuery("")} aria-label={t("Clear search", "Xoá tìm kiếm")}><X size={16} /></button>}
            </label>
            <button type="button" onClick={() => setFilterOpen((v) => !v)} aria-expanded={filterOpen} className="c-btn c-btn-secondary min-h-11">
              <Filter size={16} /> {t("Filters", "Bộ lọc")}{activeFilters > 0 && ` (${activeFilters})`}
            </button>
          </div>
          {/* Mở theo chiều dọc thay vì popover nổi: trên điện thoại popover neo vào
              một nút nhỏ rất dễ tràn mép màn hình. */}
          {filterOpen && (
            <>
              <div className="fs-picks fs-gap">
                <Pick label={t("Type", "Loại")} value={typeFilter} onChange={setTypeFilter} options={[["All", all], ["Income", t("Income", "Thu nhập")], ["Expense", t("Expense", "Chi phí")], ["Transfer", t("Transfer", "Chuyển khoản")], ["Refund", t("Refund", "Hoàn tiền")]]} />
                <Pick label={t("Group", "Nhóm")} value={catFilter} onChange={setCatFilter} options={[["All", all], ...categories.map((c): [string, string] => [c, label(c)])]} />
                <Pick label={t("Paid by", "Trả bằng")} value={payFilter} onChange={setPayFilter} options={[["All", all], ...Object.keys(PAYMENT_METHOD_LABELS).map((k): [string, string] => [k, payLabel(k)])]} />
                <Pick label={t("Recorded by", "Ghi từ")} value={sourceFilter} onChange={setSourceFilter} options={[["All", all], ["manual", t("Entered by hand", "Nhập tay")], ["ocr", t("Scanned receipt", "Quét hoá đơn")], ["debt", t("Loan schedule", "Lịch trả nợ")]]} />
              </div>
              {/* Khoảng ngày tải lại dữ liệu và thay cho tháng đang chọn. */}
              <div className="dates">
                <div><span>{t("From date", "Từ ngày")}</span><CustomDatePicker value={fromDate} onChange={(d) => { setFromDate(d); setSelectedDay(null); }} allowClear placeholder={t("Any start", "Không giới hạn")} aria-label={t("From date", "Từ ngày")} className="fs-date" /></div>
                <div><span>{t("To date", "Đến ngày")}</span><CustomDatePicker value={toDate} onChange={(d) => { setToDate(d); setSelectedDay(null); }} allowClear placeholder={t("Any end", "Không giới hạn")} aria-label={t("To date", "Đến ngày")} className="fs-date" /></div>
                <label className="ck"><input type="checkbox" checked={onlyIncomplete} onChange={(e) => setOnlyIncomplete(e.target.checked)} /> {t("Only entries missing details", "Chỉ khoản còn thiếu dữ liệu")}</label>
                {activeFilters > 0 && <button type="button" onClick={clearFilters} className="fs-order">{t("Clear filters", "Xoá bộ lọc")}</button>}
              </div>
              {fromDate && toDate && fromDate > toDate && <p role="alert" className="fs-sub" style={{ color: "var(--bad-t)" }}>{t("The start date is after the end date, so nothing can match.", "Ngày bắt đầu sau ngày kết thúc nên không khoản nào khớp được.")}</p>}
            </>
          )}
          {truncated && !isLoading && (
            <p role="alert" className="fs-sub fs-gap" style={{ color: "var(--bad-t)" }}>{t("Only the 2,000 most recent transactions are loaded, so the totals are incomplete. Narrow the date range.", "Mới tải 2.000 giao dịch gần nhất nên các tổng chưa đủ. Hãy thu hẹp khoảng ngày.")}</p>
          )}
        </GlassCard>

        {isLoading ? (
          <GlassCard className="fs-w12"><p className="fs-empty">{t("Loading...", "Đang tải...")}</p></GlassCard>
        ) : failed ? (
          <div className="fs-w12"><LoadFailed what={t("your transactions", "danh sách giao dịch")} onRetry={() => loadTransactions()} /></div>
        ) : (
          <>
            <HistoryHero rows={shown} scope={scope} calendar={calendar} words={words} />
            {calendar
              ? <MonthCalendar calendar={calendar} rows={filtered} today={today} selected={selectedDay} filtered={Boolean(query.trim() || activeFilters)} onPick={setSelectedDay} words={words} look={look} />
              : <RangePills rows={shown} words={words} onBack={clearRange} scope={rangeText} />}
            {shown.length === 0 ? (
              <GlassCard className="fs-w12 fs-item">
                <h2 className="fs-h">{narrowed ? t("No transactions match", "Không có giao dịch nào khớp") : t("No transactions in this period", "Chưa có giao dịch nào trong kỳ này")}</h2>
                <p className="fs-sub">{narrowed ? t("The search, day or filters above leave nothing to show.", "Ô tìm kiếm, ngày đang chọn hoặc bộ lọc phía trên không để lại khoản nào.") : t("Pick another month, or record a transaction from the Overview tab.", "Chọn tháng khác, hoặc ghi một giao dịch từ tab Tổng quan.")}</p>
                {narrowed && <div className="fs-acts"><button type="button" onClick={clearAll} className="c-btn c-btn-secondary">{t("Clear search and filters", "Xoá tìm kiếm và bộ lọc")}</button></div>}
              </GlassCard>
            ) : (
              <DayBook days={visibleDays} words={words} look={look} meta={meta} dated={rangeActive} onOpen={handleEdit}>
                {byDay.length > visibleDays.length && (
                  <div className="fs-acts" style={{ justifyContent: "center" }}>
                    <button type="button" onClick={() => setDayLimit((n) => n + DAYS_PER_PAGE)} className="c-btn c-btn-secondary">{t(`Show ${byDay.length - visibleDays.length} earlier days`, `Hiện thêm ${byDay.length - visibleDays.length} ngày cũ hơn`)}</button>
                  </div>
                )}
              </DayBook>
            )}
          </>
        )}
      </div>

      {/* Danh sách chỉ hiện thứ đã nhập, không bao giờ cho thấy tháng nào còn thiếu. */}
      <GroupCoverage words={words} onPickMonth={(m) => { setSelectedMonth(m); clearRange(); window.scrollTo({ top: 0, behavior: "smooth" }); }} />

      <TransactionModal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        onSuccess={() => { loadTransactions(undefined, true); setRefreshKey((k) => k + 1); }}
        defaultType={selectedTx?.type || "Expense"}
        initialData={selectedTx}
      />
    </div>
  );
}
