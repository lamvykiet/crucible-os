"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import PageIntro from "@/components/PageIntro";
import { PageActions } from "@/components/Scene";
import { GlassCard } from "@/components/charts/GlassCard";
import type { LedgerRow } from "@/lib/explore";
import { useExplore } from "@/lib/useExplore";
import { todayLocalIso } from "@/lib/localDate";
import AccountModal, { emptyAccount, type AccountDraft } from "./AccountModal";
import LoadFailed from "./LoadFailed";
import { AccountHero, accountLook, CashCard, ClosedAccounts, CreditCardCard, FlowCard, useFlow, type AccountBalance, type AccountTotals } from "./explore/accountCards";
import { useLook } from "./explore/look";
import { useWords } from "./explore/words";

const NO_ROWS: LedgerRow[] = [];
const NO_ACCOUNTS: Record<string, string> = {};
/** Bề ngang thẻ để hàng cuối không hở: 1 thẻ thì trọn hàng, 3 thẻ thì ba cột, còn lại hai cột. */
const widthOf = (n: number, i: number) => (n % 3 === 0 ? "fs-w4" : n === 1 || (n % 2 === 1 && i === n - 1) ? "fs-w12" : "fs-w6");

/** Tài khoản: thực có sau nợ thẻ, tiền ra theo tài khoản sáu tháng, thẻ tín dụng, rồi ngân hàng và tiền mặt. */
export default function AccountsTab() {
  const { t } = useLanguage();
  const [accounts, setAccounts] = useState<AccountBalance[]>([]);
  const [totals, setTotals] = useState<AccountTotals | null>(null);
  const [unlinked, setUnlinked] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorText, setErrorText] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [modalDraft, setModalDraft] = useState<AccountDraft | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let ignore = false;

    (async () => {
      try {
        const res = await fetch("/api/finance/accounts", { signal: controller.signal });
        const json = await res.json();
        if (ignore) return;
        if (json.success) {
          setAccounts(json.data.accounts);
          setTotals(json.data.totals);
          setUnlinked(json.data.unlinked || 0);
          setErrorText("");
        } else {
          setErrorText(json.error || "load");
        }
      } catch (e) {
        if (!ignore && (e as Error).name !== "AbortError") setErrorText("load");
      } finally {
        if (!ignore) setIsLoading(false);
      }
    })();

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [refreshKey]);

  const openNew = () => setModalDraft({ ...emptyAccount(), id: undefined });
  const openEdit = (a: AccountBalance) =>
    setModalDraft({
      id: a.id,
      name: a.name,
      kind: a.kind,
      bank: a.bank || "",
      last4: a.last4 || "",
      openingBalance: a.openingBalance,
      openingDate: a.openingDate || "",
      creditLimit: a.creditLimit,
      statementDay: a.statementDay,
      dueDay: a.dueDay,
      notes: a.notes || "",
    });

  const closeAccount = async (a: AccountBalance) => {
    if (
      !confirm(
        t(
          `Close "${a.name}"? Its history stays, but it leaves the balance report.`,
          `Đóng "${a.name}"? Lịch sử vẫn giữ nguyên, chỉ không còn tính vào báo cáo số dư.`
        )
      )
    )
      return;
    await fetch(`/api/finance/accounts?id=${a.id}`, { method: "DELETE" });
    setRefreshKey((k) => k + 1);
  };

  const open = accounts.filter((a) => a.status !== "closed");
  const closed = accounts.filter((a) => a.status === "closed");
  const cards = open.filter((a) => a.kind === "credit_card");
  const others = open.filter((a) => a.kind !== "credit_card");

  const today = todayLocalIso();
  const month = today.slice(0, 7);
  const { book, failed: flowFailed } = useExplore(refreshKey);
  const names = book?.accounts ?? NO_ACCOUNTS;
  const words = useWords(names);
  const look = useLook(book?.rows ?? NO_ROWS, "out", names, words.vi);
  const flow = useFlow(book?.rows ?? NO_ROWS, month);
  const reload = () => setRefreshKey((k) => k + 1);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageIntro title={t("Accounts", "Tài khoản")} />
      <PageActions>
        <button type="button" onClick={openNew} aria-label={t("Add account", "Thêm tài khoản")} className="c-btn c-btn-primary">
          <Plus size={18} />
          <span className="c-tl">{t("Add account", "Thêm tài khoản")}</span>
        </button>
      </PageActions>

      {isLoading ? (
        <p className="text-sm text-[var(--color-text-faint)]">{t("Loading...", "Đang tải...")}</p>
      ) : errorText ? ( // Tải hỏng thì KHÔNG nói "chưa có tài khoản nào": lúc này không ai biết điều đó.
        <LoadFailed what={t("your accounts", "danh sách tài khoản")} onRetry={reload} />
      ) : accounts.length === 0 ? (
        <GlassCard>
          <h2 className="fs-h">{t("No accounts yet", "Chưa có tài khoản nào")}</h2>
          <p className="fs-sub">{t("Add each bank account, card and wallet with the balance you see today. Every transaction you record afterwards keeps it up to date.", "Thêm từng tài khoản ngân hàng, thẻ và ví với số dư đang thấy hôm nay. Từ đó mỗi giao dịch bạn ghi sẽ tự cập nhật số dư.")}</p>
          <div className="fs-acts"><button type="button" onClick={openNew} className="c-btn c-btn-primary"><Plus size={16} /> {t("Add account", "Thêm tài khoản")}</button></div>
        </GlassCard>
      ) : (
        <div className="fs-grid">
          {totals && <AccountHero totals={totals} unlinked={unlinked} words={words} />}
          {book ? <FlowCard flow={flow} month={month} today={today} words={words} look={look} />
            : <GlassCard className="fs-w7"><p className="fs-sub">{flowFailed ? t("Could not load money out by account.", "Chưa đọc được tiền ra theo tài khoản.") : t("Loading...", "Đang tải...")}</p></GlassCard>}
          {cards.map((a, i) => <CreditCardCard key={a.id} account={a} look={accountLook(a, look)} words={words} className={widthOf(cards.length, i)} onEdit={() => openEdit(a)} onClose={() => closeAccount(a)} />)}
          {others.map((a, i) => <CashCard key={a.id} account={a} look={accountLook(a, look)} flow={flow.by.get(a.id)} words={words} className={widthOf(others.length, i)} onEdit={() => openEdit(a)} onClose={() => closeAccount(a)} />)}
          <ClosedAccounts accounts={closed} words={words} look={look} />
        </div>
      )}

      {modalDraft && (
        <AccountModal
          isOpen
          draft={modalDraft}
          onClose={() => setModalDraft(null)}
          onSaved={() => setRefreshKey((k) => k + 1)}
        />
      )}
    </div>
  );
}
