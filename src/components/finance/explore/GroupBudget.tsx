"use client";

import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import AmountInput from "@/components/ui/AmountInput";
import { budgetMood, type BudgetMood, type YearEval } from "@/lib/budgets";
import { Barcode } from "./parts";
import { capital, type Words } from "./words";

/** Ngân sách của một nhóm danh mục trong một tháng, đọc từ `api/finance/budgets`. */
export interface GroupPlan { group: string; budget: number; actual: number }

/** Ngân sách chi của những năm cần xem. `undefined` = đang tải, `null` = đọc hỏng. */
export function useYearBudgets(years: string[], refreshKey: number) {
  const want = [...new Set(years)].sort().join(",");
  const [res, setRes] = useState<{ years: string; plans: Map<string, GroupPlan> | null } | null>(null);
  useEffect(() => {
    const c = new AbortController();
    Promise.all(want.split(",").map((y) => fetch(`/api/finance/budgets?year=${y}&kind=expense`, { signal: c.signal }).then((r) => r.json())))
      .then((all) => {
        if (all.some((j) => !j?.success)) return setRes({ years: want, plans: null });
        const plans = new Map<string, GroupPlan>();
        for (const j of all) for (const g of (j.data.evaluation as YearEval).groups) for (const x of g.cells) plans.set(`${x.month}|${g.group}`, { group: g.group, budget: x.budget, actual: x.actual });
        setRes({ years: want, plans });
      })
      .catch(() => { if (!c.signal.aborted) setRes({ years: want, plans: null }); });
    return () => c.abort();
  }, [want, refreshKey]);
  // Tải lại sau khi lưu thì số cũ vẫn hiện; đổi năm thì chờ số của năm đó.
  if (!res || res.years !== want) return undefined;
  const { plans } = res;
  return plans && ((month: string, group: string): GroupPlan => plans.get(`${month}|${group}`) ?? { group, budget: 0, actual: 0 });
}

/** Cộng các danh mục đã đặt ngân sách. `whole` = mọi danh mục có chi đều đã đặt, so được với cả cột. */
export function sumPlans(list: GroupPlan[]) {
  const set = list.filter((p) => p.budget > 0);
  return { budget: set.reduce((a, p) => a + p.budget, 0), actual: set.reduce((a, p) => a + p.actual, 0), whole: set.length > 0 && list.every((p) => p.budget > 0 || p.actual <= 0) };
}

const RANK: BudgetMood[] = ["ok", "near", "over"];
/** Nặng nhất trong các danh mục: đi chợ đã vượt thì cả Ăn uống phải báo vượt. */
export const worstMood = (list: GroupPlan[], pace: number | null) =>
  list.filter((p) => p.budget > 0).map((p) => budgetMood(p.group, p.budget, p.actual, pace)).sort((a, b) => RANK.indexOf(b) - RANK.indexOf(a))[0] ?? null;

export interface EditLine { group: string; name: string; budget: number; last: number; usual: number | null }

/** Ngân sách của nhóm đang xem: đã dùng tới đâu, có sắp vượt không, và ô đặt số cho tháng này. */
export function PlanBar({ month, now, plans, edit, pace, daysLeft, withBig, words: w, onSaved }: {
  month: string; now: string; plans: GroupPlan[]; edit: EditLine[]; pace: number | null; daysLeft: number;
  /** Tháng này có khoản mua lớn để ngoài cột nhưng vẫn tính vào ngân sách. */
  withBig: boolean; words: Words; onSaved: () => void;
}) {
  const { t, money } = w;
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { budget, actual } = sumPlans(plans), left = budget - actual, part = budget > 0 ? actual / budget : 0;
  const mood = worstMood(plans, pace), M = month.slice(0, 4) === now.slice(0, 4) ? w.month(month) : w.vi ? `tháng ${w.monthYear(month)}` : w.monthYear(month), current = month === now;
  const nameOf = (g: string) => edit.find((l) => l.group === g)?.name ?? w.label(g);
  const set = plans.filter((p) => p.budget > 0);

  const said = (() => {
    if (!budget) return t(`No budget for ${M}`, `${capital(M)} chưa đặt ngân sách`);
    if (left < 0) return t(`${money(-left)} over budget`, `Vượt ngân sách ${money(-left)}`);
    // Cả nhóm chưa vượt nhưng một danh mục bên trong thì có.
    const bad = set.length > 1 ? set.find((p) => budgetMood(p.group, p.budget, p.actual, pace) === mood) : undefined;
    if (mood === "over" && bad) return t(`${nameOf(bad.group)} is ${money(bad.actual - bad.budget)} over budget`, `${nameOf(bad.group)} vượt ngân sách ${money(bad.actual - bad.budget)}`);
    if (mood === "near" && bad) return t(`${nameOf(bad.group)} is close to its limit, ${money(bad.budget - bad.actual)} left for ${daysLeft} days`, `${nameOf(bad.group)} sắp hết ngân sách, còn ${money(bad.budget - bad.actual)} cho ${daysLeft} ngày`);
    if (mood === "near") return t(`Close to the limit, ${money(left)} left for ${daysLeft} days`, `Sắp hết ngân sách, còn ${money(left)} cho ${daysLeft} ngày`);
    return current ? t(`${money(left)} left in the budget`, `Ngân sách còn ${money(left)}`) : t(`Within budget, ${money(left)} unspent`, `Trong ngân sách, dư ${money(left)}`);
  })();

  // Đặt lần đầu thì điền sẵn số gợi ý; người dùng xem rồi mới lưu.
  const open = () => { setError(""); setDraft(Object.fromEntries(edit.map((l) => [l.group, String(l.budget || l.last || l.usual || "")]))); };
  const changed = draft ? edit.filter((l) => Number(draft[l.group]) > 0 && Number(draft[l.group]) !== l.budget) : [];
  const save = async () => {
    if (!draft || !changed.length) return;
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/finance/budgets", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ period: now, kind: "expense", items: changed.map((l) => ({ group: l.group, amount: Number(draft[l.group]) })) }),
      });
      // 400 ở đây chỉ còn một lý do: sổ có khoản thuộc nhóm đã bị xoá khỏi danh mục.
      if (res.status === 400) return setError(t("This group is not in your categories. Add it in Settings, Finance, then set its budget.", "Nhóm này không còn trong danh mục. Thêm lại ở Cài đặt, mục Tài chính, rồi đặt ngân sách."));
      if (!(await res.json())?.success) throw new Error();
      setDraft(null);
      onSaved();
    } catch {
      setError(t("Could not save the budget. Your number is still here, try again.", "Chưa lưu được ngân sách. Số bạn nhập vẫn còn đây, hãy thử lại."));
    } finally { setBusy(false); }
  };

  const has = edit.some((l) => l.budget > 0), nowName = w.month(now);
  return (
    <div className="fs-plan">
      <div className="top">
        <p className={mood ?? ""}>{(mood === "over" || mood === "near") && <TriangleAlert size={18} aria-hidden />}<b>{said}</b></p>
        {!draft && <button type="button" className="c-btn c-btn-secondary c-btn-sm min-h-11" onClick={open}>{has ? t(`Edit ${nowName} budget`, `Sửa ngân sách ${nowName}`) : t(`Set ${nowName} budget`, `Đặt ngân sách ${nowName}`)}</button>}
      </div>
      {budget > 0 && (
        <>
          <Barcode part={Math.max(0, part)} over now={pace} label={t(`${Math.round(part * 100)}% of budget used`, `Đã dùng ${Math.round(part * 100)}% ngân sách`)} />
          <div className="fs-codel">
            <span>{t("Used", "Đã dùng")} <b>{Math.round(part * 100)}%</b> {t("of", "của")} {money(budget)}{withBig && t(", big purchases included", ", tính cả khoản mua lớn")}</span>
            {pace !== null && <span>{t("Tick: today", "Vạch: hôm nay")}</span>}
          </div>
          {plans.length > 1 && <p className="fs-sub">{plans.filter((p) => p.budget > 0 || p.actual > 0).map((p) => (p.budget > 0 ? `${nameOf(p.group)} ${money(p.actual)} / ${money(p.budget)}` : t(`${nameOf(p.group)} ${money(p.actual)}, no budget`, `${nameOf(p.group)} ${money(p.actual)}, chưa đặt`))).join("; ")}</p>}
        </>
      )}
      {draft && (
        <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
          {edit.map((l) => {
            const hint = l.last > 0 && !l.budget ? t(`Last month: ${money(l.last)}`, `Tháng trước đặt ${money(l.last)}`) : l.usual ? t(`Usually about ${money(l.usual)} a month`, `Thường khoảng ${money(l.usual)} mỗi tháng`) : t("Not enough months to suggest", "Chưa đủ tháng để gợi ý");
            return (
              <label key={l.group}>
                <span><b>{l.name}</b><small>{hint}</small></span>
                <AmountInput className="c-input num text-right" value={draft[l.group]} placeholder={t("Amount", "Số tiền")} disabled={busy} onValueChange={(v) => setDraft({ ...draft, [l.group]: v })} />
              </label>
            );
          })}
          {error && <p className="err" role="alert">{error}</p>}
          <div className="act">
            <button type="submit" className="c-btn c-btn-primary c-btn-sm min-h-11" disabled={busy || !changed.length}>{busy ? t("Saving...", "Đang lưu...") : t(`Save for ${nowName}`, `Lưu cho ${nowName}`)}</button>
            <button type="button" className="c-btn c-btn-secondary c-btn-sm min-h-11" disabled={busy} onClick={() => setDraft(null)}>{t("Cancel", "Huỷ")}</button>
          </div>
        </form>
      )}
    </div>
  );
}
