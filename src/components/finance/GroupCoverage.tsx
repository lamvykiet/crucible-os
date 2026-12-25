"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, ChevronDown } from "lucide-react";
import { useCategories } from "@/lib/useCategories";
import { thisMonthLocalIso } from "@/lib/localDate";
import { en } from "@/lib/plural";
import { GlassCard } from "@/components/charts/GlassCard";
import More from "./explore/More";
import Pills from "./explore/Pills";
import { tipOf } from "./explore/tip";
import type { Words } from "./explore/words";

// Theo dõi kỳ thiếu: chọn một nhóm giao dịch, xem 12 tháng gần nhất tháng nào
// chưa ghi khoản nào.
//
// Danh sách phẳng không bao giờ cho thấy chỗ THIẾU, nó chỉ hiện những gì đã
// nhập. Tiền nhà, điện nước, lương: những khoản đều đặn mà quên một kỳ thì mọi
// con số trung bình đều sai, và không có gì trên màn hình gợn lên.
//
// Bấm vào một tháng là nhảy thẳng sang tháng đó để nhập bù.

interface SeriesPoint { name: string; amount: number; count: number }

/** `onPickMonth`: nhảy sang tháng được chọn, dạng YYYY-MM. */
export default function GroupCoverage({ onPickMonth, words }: { onPickMonth: (month: string) => void; words: Words }) {
  const { t, money, full, monthShort, monthYear } = words;
  const expense = useCategories("Expense");
  const income = useCategories("Income");

  const [selected, setSelected] = useState("");
  const [result, setResult] = useState<{ key: string; series: SeriesPoint[]; missing: string[] } | null>(null);
  const [failed, setFailed] = useState(false);

  // Giá trị của ô select mang theo cả loại nhóm: "expense|Housing". Thiếu vế
  // loại thì nhóm thu nhập bị cộng theo luật chi tiêu và ra toàn số 0, trông
  // như chưa nhập kỳ nào trong khi đã nhập đủ.
  const picked = selected || (expense.groupNames[0] ? `expense|${expense.groupNames[0]}` : "");

  useEffect(() => {
    if (!picked) return;
    const [kind, group] = picked.split("|");
    const controller = new AbortController();
    fetch(`/api/finance/expense/group?group=${encodeURIComponent(group)}&kind=${kind}&month=${thisMonthLocalIso()}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        if (!json.success) throw new Error("load");
        setResult({ key: picked, series: json.data.monthlySeries.slice(-12), missing: json.data.missingMonths });
        setFailed(false);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [picked]);

  // Chỉ tin số liệu của đúng nhóm đang chọn, kẻo tên nhóm mới đứng cạnh số của nhóm cũ.
  const data = result?.key === picked ? result : null;
  const [kind, group = ""] = picked.split("|");
  const name = (kind === "income" ? income : expense).label(group);
  const thisMonth = thisMonthLocalIso();
  const n = data?.missing.length ?? 0;
  const summary = failed ? t("Could not load.", "Không tải được.")
    : !data ? t("Loading...", "Đang tải...")
    : n === 0 ? t(`${name}: all 12 months recorded`, `${name}: đủ cả 12 tháng`)
    : t(`${name}: ${en(n, "month")} of 12 empty`, `${name}: ${n} trong 12 tháng chưa có khoản nào`);

  return (
    <More title={t("Any period missing?", "Có kỳ nào chưa nhập không?")} note={summary}>
      <GlassCard>
        <div className="fs-hd">
          <h2 className="fs-h">{summary}</h2>
          <label className="fs-pick">
            <span>{t("Group", "Nhóm")}</span>
            <select value={picked} onChange={(e) => { setSelected(e.target.value); setFailed(false); }}>
              <optgroup label={t("Spending", "Chi tiêu")}>{expense.groupNames.map((g) => <option key={g} value={`expense|${g}`}>{expense.label(g)}</option>)}</optgroup>
              <optgroup label={t("Income", "Thu nhập")}>{income.groupNames.map((g) => <option key={g} value={`income|${g}`}>{income.label(g)}</option>)}</optgroup>
            </select>
            <ChevronDown aria-hidden />
          </label>
        </div>
        <p className="fs-sub">{t("Tap a month to jump there and fill it in.", "Chạm một tháng để nhảy sang nhập bù.")}</p>
        {!failed && data && (
          <>
            <Pills height={data.series.some((m) => m.amount > 0) ? 150 : 24} onPick={onPickMonth} label={summary} data={data.series.map((m) => {
              const empty = m.amount === 0, running = m.name === thisMonth;
              const said = empty ? (running ? t("nothing yet, month still running", "chưa có, tháng còn đang chạy") : t("nothing recorded", "chưa có khoản nào")) : `${full(m.amount)}, ${t(en(m.count, "entry", "entries"), `${m.count} khoản`)}`;
              return {
                key: m.name, value: m.amount, part: running, on: running, label: empty ? (running ? "" : t("none", "trống")) : money(m.amount),
                x: monthShort(m.name), tip: tipOf(monthYear(m.name), said), aria: `${monthYear(m.name)}: ${said}`,
              };
            })} />
            <p className="fs-sub fs-gap" style={{ display: "flex", gap: 6 }}>
              {n === 0 ? <CheckCircle2 size={16} className="shrink-0" aria-hidden /> : <AlertCircle size={16} className="shrink-0" style={{ color: "var(--bad-t)" }} aria-hidden />}
              <span>{n === 0 ? t("Every one of the last 12 months has at least one entry.", "Cả 12 tháng gần nhất đều có ít nhất một khoản.") : `${t("Nothing recorded in", "Chưa có khoản nào trong tháng")} ${data.missing.map(monthYear).join(", ")}`}</span>
            </p>
          </>
        )}
      </GlassCard>
    </More>
  );
}
