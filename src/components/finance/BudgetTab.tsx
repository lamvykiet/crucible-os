"use client";

import { useEffect, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useCategories } from "@/lib/useCategories";
import { thisMonthLocalIso } from "@/lib/localDate";
import type { LedgerRow } from "@/lib/explore";
import { useExplore } from "@/lib/useExplore";
import PageIntro from "@/components/PageIntro";
import AmountInput from "@/components/ui/AmountInput";
import CustomMonthPicker from "@/components/ui/CustomMonthPicker";
import { GlassCard, Segmented } from "@/components/charts/GlassCard";
import ProgressRing, { type RingTone } from "@/components/charts/ProgressRing";
import LoadFailed from "./LoadFailed";
import { BudgetHero, BudgetYear, type BudgetRow, type Level, type MonthData, type YearData } from "./explore/budgetCards";
import { goalLooks, GoalCard } from "./explore/incomeCards";
import { lookStyle, OTHER_LOOK, Tile, useLook } from "./explore/look";
import { BudgetPetals } from "./explore/overviewCards";
import { useWords } from "./explore/words";

/**
 * Tab Ngân sách: đặt ngân sách chi / mục tiêu thu cho từng nhóm của TỪNG THÁNG,
 * xem đã dùng bao nhiêu, và đánh giá cả năm (lưới 12 tháng × nhóm).
 *
 * Mỗi (tháng, nhóm) là một dòng riêng ở DB nên sửa tháng này không đụng tháng
 * khác — lịch sử đặt ngân sách được giữ lại. Công thức thực tế/ngân sách nằm ở
 * `src/lib/budgets.ts`; tab này chỉ vẽ và gửi số. Tên nhóm gửi đi luôn là tên
 * CHUẨN tiếng Anh, `label()` chỉ để hiển thị.
 */

type Kind = "expense" | "income";

const NO_ROWS: LedgerRow[] = [];
const NO_ACCOUNTS: Record<string, string> = {};

const RING_TONE: Record<Level, RingTone> = { none: "ok", ok: "ok", near: "warn", over: "over", hit: "good" };

export default function BudgetTab() {
  const { t } = useLanguage();
  const { label } = useCategories();
  const catLabel = (name: string) => label(name);

  const [month, setMonth] = useState(thisMonthLocalIso());
  const [kind, setKind] = useState<Kind>("expense");
  const [year, setYear] = useState(() => Number(thisMonthLocalIso().slice(0, 4)));
  const [version, setVersion] = useState(0);
  // Số nhập dở, khoá theo (loại · tháng · nhóm) để đổi tháng không làm lẫn ô.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  // Kết quả khoá theo tham số + phiên bản: đổi tháng/loại hoặc lưu xong thì khoá
  // đổi, số cũ tự bị bỏ mà không cần effect xoá state.
  const [monthRes, setMonthRes] = useState<Record<string, MonthData | "err">>({});
  const [yearRes, setYearRes] = useState<Record<string, YearData | "err">>({});
  const mKey = `${kind}|${month}|${version}`;
  const yKey = `${kind}|${year}|${version}`;

  useEffect(() => {
    const c = new AbortController();
    fetch(`/api/finance/budgets?period=${month}&kind=${kind}`, { signal: c.signal })
      .then((r) => r.json())
      .then((j) => setMonthRes((p) => ({ ...p, [mKey]: j?.success ? (j.data as MonthData) : "err" })))
      .catch(() => { if (!c.signal.aborted) setMonthRes((p) => ({ ...p, [mKey]: "err" })); });
    return () => c.abort();
  }, [month, kind, mKey]);

  useEffect(() => {
    const c = new AbortController();
    fetch(`/api/finance/budgets?year=${year}&kind=${kind}`, { signal: c.signal })
      .then((r) => r.json())
      .then((j) => setYearRes((p) => ({ ...p, [yKey]: j?.success ? (j.data as YearData) : "err" })))
      .catch(() => { if (!c.signal.aborted) setYearRes((p) => ({ ...p, [yKey]: "err" })); });
    return () => c.abort();
  }, [year, kind, yKey]);

  const data = monthRes[mKey] && monthRes[mKey] !== "err" ? (monthRes[mKey] as MonthData) : null;
  const monthFailed = monthRes[mKey] === "err";
  const yearData = yearRes[yKey] && yearRes[yKey] !== "err" ? (yearRes[yKey] as YearData) : null;
  const yearFailed = yearRes[yKey] === "err";

  const [yStr, mStr] = month.split("-");
  const mNo = Number(mStr);
  const isCurrent = month === thisMonthLocalIso();
  const dim = new Date(Number(yStr), mNo, 0).getDate();
  const pace = isCurrent ? new Date().getDate() / dim : null;
  const income = kind === "income";

  const dkey = (group: string) => `${kind}|${month}|${group}`;
  const rows = data?.rows ?? [];
  const dirtyRows = rows.filter((r) => {
    const d = drafts[dkey(r.group)];
    return d !== undefined && d !== "" && (r.unbudgeted || Number(d) !== r.budget);
  });

  const bump = () => setVersion((v) => v + 1);

  async function save(list: BudgetRow[]) {
    if (list.length === 0) return;
    setBusy("save");
    setNotice(null);
    try {
      const res = await fetch("/api/finance/budgets", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          period: month,
          kind,
          items: list.map((r) => ({ group: r.group, amount: Number(drafts[dkey(r.group)]) })),
        }),
      });
      const j = await res.json();
      if (!j.success) throw new Error(j.error || "Error");
      setDrafts((p) => {
        const n = { ...p };
        for (const r of list) delete n[dkey(r.group)];
        return n;
      });
      setNotice({ tone: "ok", text: t(`Saved ${j.data.saved} group(s) for month ${mNo}`, `Đã lưu ${j.data.saved} nhóm cho tháng ${mNo}`) });
      bump();
    } catch (e) {
      setNotice({ tone: "err", text: e instanceof Error ? e.message : t("Could not save", "Chưa lưu được") });
    } finally {
      setBusy(null);
    }
  }

  async function remove(r: BudgetRow) {
    if (!r.id) return;
    if (!confirm(t(`Delete the ${month} budget of "${catLabel(r.group)}"? Other months are not touched.`, `Xoá ngân sách tháng ${month} của "${catLabel(r.group)}"? Các tháng khác giữ nguyên.`))) return;
    setBusy(r.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/finance/budgets?id=${encodeURIComponent(r.id)}`, { method: "DELETE" });
      const j = await res.json();
      if (!j.success) throw new Error(j.error || "Error");
      bump();
    } catch (e) {
      setNotice({ tone: "err", text: e instanceof Error ? e.message : t("Could not delete", "Chưa xoá được") });
    } finally {
      setBusy(null);
    }
  }

  async function copyFromPrevious() {
    if (!data) return;
    setBusy("copy");
    setNotice(null);
    try {
      const res = await fetch("/api/finance/budgets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "copy", from: data.previous.period, to: month, kind }),
      });
      const j = await res.json();
      if (!j.success) throw new Error(j.error || "Error");
      const { created, kept } = j.data as { created: number; kept: number };
      setNotice({
        tone: "ok",
        text: created > 0
          ? t(`Copied ${created} group(s) from ${data.previous.period}${kept ? `, kept ${kept} already set` : ""}`, `Đã chép ${created} nhóm từ ${data.previous.period}${kept ? `, giữ nguyên ${kept} nhóm đã đặt` : ""}`)
          : t("Nothing to copy — every group already has a budget this month", "Không có gì để chép — mọi nhóm đã có ngân sách tháng này"),
      });
      bump();
    } catch (e) {
      setNotice({ tone: "err", text: e instanceof Error ? e.message : t("Could not copy", "Chưa chép được") });
    } finally {
      setBusy(null);
    }
  }

  // Màu của nhóm đi cùng mọi tab khác nên cần cả sổ; sổ tải hỏng thì nhóm về màu "Khác".
  const { book } = useExplore(version);
  const words = useWords(NO_ACCOUNTS);
  const lookOut = useLook(book?.rows ?? NO_ROWS, "out", NO_ACCOUNTS, words.vi);
  const set = rows.filter((r) => r.budget > 0);
  const goalOrder = [...set, ...rows.filter((r) => r.budget <= 0)].sort((a, b) => b.budget - a.budget).map((r) => r.group);
  const goals = new Map(goalLooks(goalOrder).map((l, i) => [goalOrder[i], l]));
  const lookOf = (group: string) => (income ? goals.get(group) ?? OTHER_LOOK : lookOut("group", group));

  const statusOf = (r: BudgetRow): { cls: string; text: string } => {
    if (income) return r.level === "hit" ? { cls: "g", text: t("Target met", "Đạt mục tiêu") } : { cls: "", text: t(`${words.money(r.budget - r.actual)} to go`, `Còn thiếu ${words.money(r.budget - r.actual)}`) };
    if (r.level === "over") return { cls: "b", text: t(`${words.money(r.actual - r.budget)} over`, `Vượt ${words.money(r.actual - r.budget)}`) };
    return { cls: "", text: r.budget - r.actual < 500 ? t("Used in full", "Vừa hết") : t(`${words.money(r.budget - r.actual)} left`, `Còn ${words.money(r.budget - r.actual)}`) };
  };

  const monthPicker = <CustomMonthPicker value={month} onChange={setMonth} />;
  const kindSwitch = (
    <Segmented<Kind>
      value={kind}
      onChange={setKind}
      label={t("Budget type", "Loại ngân sách")}
      options={[
        { value: "expense", label: t("Expenses", "Chi phí") },
        { value: "income", label: t("Revenue", "Doanh thu") },
      ]}
    />
  );

  const today = new Date().getDate();
  return (
    <div className="space-y-6 animate-in fade-in">
      <PageIntro title={t("Budget", "Ngân sách")} aside={<div className="flex flex-wrap items-center gap-3">{monthPicker}{kindSwitch}</div>} />

      {monthFailed ? <LoadFailed what={t("the budget", "ngân sách")} onRetry={bump} />
        : !data ? <p className="text-sm text-[var(--color-text-faint)]">{t("Loading...", "Đang tải...")}</p>
        : (
          <div className="fs-grid">
            <BudgetHero data={data} income={income} month={month} day={isCurrent ? today : null} days={dim} words={words} />
            {income && set.length > 0
              ? <GoalCard goals={set} words={words} more={t("The rest are in the list below.", "Các mục tiêu còn lại ở danh sách bên dưới.")} />
              : <BudgetPetals petalsOnly rows={income ? [] : set} pace={pace} month={month} words={words} look={lookOut} />}

            <GlassCard className="fs-w12">
              <div className="fs-hd">
                <h2 className="fs-h">{income ? t(`Set the targets for ${words.month(month)}`, `Đặt mục tiêu thu ${words.month(month)}`) : t(`Set the budget for ${words.month(month)}`, `Đặt ngân sách ${words.month(month)}`)}</h2>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="c-btn c-btn-secondary c-btn-sm min-h-11"
                    disabled={data.previous.count === 0 || busy !== null}
                    onClick={copyFromPrevious}
                    title={data.previous.count === 0 ? t(`${data.previous.period} has no budget to copy`, `${data.previous.period} chưa có ngân sách để chép`) : undefined}
                  >
                    <Copy size={14} /> {t("Copy from last month", "Chép từ tháng trước")}
                  </button>
                  <button type="button" className="c-btn c-btn-primary c-btn-sm min-h-11" disabled={dirtyRows.length === 0 || busy !== null} onClick={() => save(dirtyRows)}>
                    {dirtyRows.length > 0 ? t(`Save all (${dirtyRows.length})`, `Lưu tất cả (${dirtyRows.length})`) : t("Save all", "Lưu tất cả")}
                  </button>
                </div>
              </div>
              <p className="fs-sub">{t("Each month keeps its own numbers. Changing this one never touches the others.", "Mỗi tháng giữ số riêng. Sửa tháng này không đụng các tháng khác.")}</p>
              {notice && <p className="fs-sub" role="status" style={{ color: notice.tone === "err" ? "var(--bad-t)" : "var(--ink)", fontWeight: 600 }}>{notice.text}</p>}

              {rows.length === 0 ? (
                <p className="fs-empty">{t("No groups yet. Create them in Settings › Finance, then set their amounts here.", "Chưa có nhóm nào. Tạo nhóm ở Cài đặt › Tài chính, rồi đặt số tiền ở đây.")}</p>
              ) : (
                <ul className="fs-rows">
                  {rows.map((r) => {
                    const dk = dkey(r.group);
                    const dirty = dirtyRows.includes(r);
                    const look = lookOf(r.group);
                    const name = catLabel(r.group);
                    const st = statusOf(r);
                    return (
                      <li key={r.group} className="fs-set" style={lookStyle(look)}>
                        <Tile look={look} />
                        <span className="a">
                          <b>{name}{r.inactive && ` (${t("hidden", "đã ẩn")})`}</b>
                          <span>
                            {r.budget > 0 ? `${words.money(r.actual)} / ${words.money(r.budget)}`
                              : r.actual > 0 ? income ? t(`${words.money(r.actual)} received, no target`, `Đã thu ${words.money(r.actual)}, chưa đặt mục tiêu`) : t(`${words.money(r.actual)} spent, no budget`, `Đã chi ${words.money(r.actual)}, chưa đặt`)
                              : t("Not set", "Chưa đặt")}
                          </span>
                        </span>
                        {r.budget > 0 && (
                          <span className="pr">
                            <ProgressRing fraction={Math.max(0, r.actual) / r.budget} pace={income ? null : pace} tone={RING_TONE[r.level]} ariaLabel={`${name} ${r.pct ?? 0}%`} />
                            <span><b>{r.pct ?? 0}%</b><span className={st.cls}>{st.text}</span></span>
                          </span>
                        )}
                        <span className="ed">
                          <AmountInput
                            className="c-input w-full text-right num"
                            aria-label={t(`${income ? "Target" : "Budget"} for ${name}, month ${mNo}`, `${income ? "Mục tiêu" : "Ngân sách"} ${name}, tháng ${mNo}`)}
                            placeholder={t("Amount", "Số tiền")}
                            value={drafts[dk] ?? (r.budget > 0 || !r.unbudgeted ? String(r.budget) : "")}
                            onValueChange={(raw) => setDrafts((p) => ({ ...p, [dk]: raw }))}
                            onKeyDown={(e) => { if (e.key === "Enter" && dirty) save([r]); }}
                          />
                          {dirty ? (
                            <button type="button" className="c-btn c-btn-primary c-btn-sm min-h-11 flex-none" disabled={busy !== null} onClick={() => save([r])}>{t("Save", "Lưu")}</button>
                          ) : (
                            <button
                              type="button" className={`c-btn c-btn-tertiary c-btn-icon min-h-11 min-w-11 flex-none ${r.id ? "" : "invisible"}`}
                              disabled={!r.id || busy !== null} onClick={() => remove(r)}
                              aria-label={t(`Delete this month's budget of ${name}`, `Xoá ngân sách tháng này của ${name}`)}
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="fs-sub fs-gap">
                {!income && pace !== null && `${t("The mark on each ring is today.", "Vạch trên vòng là hôm nay.")} `}
                {income
                  ? t("Received counts income entries only; refunds are not income.", "Đã thu chỉ tính các khoản thu nhập; tiền hoàn không phải thu.")
                  : t("Spent is expenses minus refunds, plus loan principal in the debt group.", "Đã chi là chi tiêu trừ tiền hoàn, cộng phần trả gốc ở nhóm nợ.")}
              </p>
            </GlassCard>

            <BudgetYear data={yearData} failed={yearFailed} year={year} onYear={setYear} month={month} onMonth={setMonth} income={income} words={words} />
          </div>
        )}
    </div>
  );
}
