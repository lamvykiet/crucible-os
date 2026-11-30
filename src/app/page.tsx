"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Check, ChevronRight, CreditCard, Landmark, Layers } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { useCategories } from "@/lib/useCategories";
import { useQuickActions } from "@/components/QuickActions";
import { thisMonthLocalIso, todayLocalIso } from "@/lib/localDate";
import { formatVND } from "@/lib/formatMoney";
import { groupIcon, rankGroups, OTHER_KEY } from "@/lib/groupViz";
import { dec, dm, wordMoney } from "@/lib/vizMoney";
import { moneyBig } from "@/components/SceneSummary";
import { CardHead, GlassCard } from "@/components/charts/GlassCard";
import SegRing from "@/components/charts/SegRing";
import MiniRing from "@/components/charts/MiniRing";
import Spark from "@/components/charts/Spark";
import { en } from "@/lib/plural";

/**
 * Tổng quan — theo view `tongquan` của demo Apple Glass (30/11/2026).
 *
 * Từ 1240px là lưới bento: ô lớn khối đặc "Dòng tiền" (kèm đường tài sản ròng nhỏ),
 * ô dọc Ngân sách, hai ô nhỏ Việc hôm nay / Thẻ cần ôn, rồi Giao dịch gần đây và
 * Sắp đến hạn. Hẹp hơn thì xếp thường; điện thoại xếp theo độ quan trọng (dòng tiền,
 * nợ, ngân sách, việc, thẻ, giao dịch, tài sản ròng). Tiêu đề trang và ngày do thanh
 * công cụ của vỏ vẽ — trang này KHÔNG lặp lại.
 *
 * Mọi số là số thật từ API sẵn có; nguồn nào hỏng hay thiếu thì ô đó nói rõ chưa có
 * gì và việc cần làm — không bao giờ in NaN hay số 0 giả (`fin()` chặn mọi giá trị
 * không phải số hữu hạn).
 *
 *   finance/dashboard   dòng tiền, ngân sách theo nhóm, kỳ trả nợ sắp tới
 *   finance/networth    tài sản ròng 12 tháng (bản chụp hàng tháng)
 *   habits              việc hôm nay
 *   learning/overview   thẻ ôn đến hạn
 *   finance/history     giao dịch gần đây
 *   finance/accounts    hạn thẻ tín dụng (dueDay + dư nợ)
 *   knowledge/summary   tài liệu bỏ quên
 */

interface Dash {
  monthlyIncome: number;
  cashOut: number;
  netCashFlow: number;
  transactionCount: number;
  elapsedDays: number;
  daysInMonth: number;
  categoryBreakdown: { group: string; amount: number }[];
  budgetVsActual: { group: string; budget: number; actual: number }[];
  upcoming: { items: { name: string; dueDate: string; payment: number }[] }[];
}
interface Habits {
  doneCount: number;
  dueCount: number;
  left: string[];
}
interface Learn {
  dueCount: number;
  cardCount: number;
  reviewedToday: number;
  domainsDue: number;
  parts: number[];
}
interface Tx {
  id: string;
  date: string;
  type: string;
  supplier: string;
  amount: number;
  category: string;
  subGroup: string;
}
interface Snap {
  month: string;
  netWorth: number;
}
interface Due {
  key: string;
  card: boolean;
  title: string;
  amount: number;
  date: string;
  days: number;
}

const DAY = 86400000;
const dayDiff = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const [ty, tm, td] = todayLocalIso().split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / DAY);
};
/** Chỉ nhận số hữu hạn: API thiếu trường hay trả chuỗi thì ô đó nói "chưa đọc được", không in NaN. */
const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export default function Home() {
  const { t, language } = useLanguage();
  const vi = language === "vi";
  const router = useRouter();
  const { open } = useQuickActions();
  const { label } = useCategories();
  const catLabel = (n: string) => (n === OTHER_KEY ? t("Other", "Khác") : label(n));

  const [dash, setDash] = useState<Dash | null>(null);
  const [habits, setHabits] = useState<Habits | null>(null);
  const [learn, setLearn] = useState<Learn | null>(null);
  const [txs, setTxs] = useState<Tx[] | null>(null);
  const [cards, setCards] = useState<Due[]>([]);
  const [snaps, setSnaps] = useState<Snap[] | null>(null);
  const [staleDocs, setStaleDocs] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const month = thisMonthLocalIso();
    const get = (url: string) =>
      fetch(url, { signal: controller.signal }).then((r) => r.json()).catch(() => null);

    // Mỗi nguồn hỏng độc lập: một API lỗi thì ô của nó nói "chưa đọc được", các ô khác vẫn hiện.
    Promise.all([
      get(`/api/finance/dashboard?month=${month}`),
      get("/api/habits"),
      get("/api/learning/overview"),
      get(`/api/finance/history?month=${month}`),
      get("/api/finance/accounts"),
      get("/api/knowledge/summary"),
    ]).then(([d, h, l, hist, acc, kn]) => {
      if (controller.signal.aborted) return;
      const dd = d?.success ? d.data : null;
      if (dd && fin(dd.netCashFlow) && fin(dd.monthlyIncome) && fin(dd.cashOut) && fin(dd.transactionCount)) {
        setDash({
          monthlyIncome: dd.monthlyIncome,
          cashOut: dd.cashOut,
          netCashFlow: dd.netCashFlow,
          transactionCount: dd.transactionCount,
          elapsedDays: fin(dd.elapsedDays) ? dd.elapsedDays : new Date().getDate(),
          daysInMonth: fin(dd.daysInMonth) && dd.daysInMonth > 0 ? dd.daysInMonth : 30,
          categoryBreakdown: Array.isArray(dd.categoryBreakdown) ? dd.categoryBreakdown : [],
          budgetVsActual: Array.isArray(dd.budgetVsActual) ? dd.budgetVsActual : [],
          upcoming: Array.isArray(dd.upcoming) ? dd.upcoming : [],
        });
      }
      if (Array.isArray(h?.habits) && fin(h.doneCount) && fin(h.dueCount)) {
        setHabits({
          doneCount: h.doneCount,
          dueCount: h.dueCount,
          left: (h.habits as { name: string; done: boolean; scheduled: boolean; skipped: boolean }[])
            .filter((x) => x.scheduled && !x.done && !x.skipped)
            .map((x) => x.name),
        });
      }
      if (l?.success && fin(l.totals?.dueCount) && fin(l.totals?.cardCount)) {
        const doms = ((l.domains ?? []) as { dueCount: number }[]).filter((x) => fin(x.dueCount) && x.dueCount > 0);
        setLearn({
          dueCount: l.totals.dueCount,
          cardCount: l.totals.cardCount,
          reviewedToday: fin(l.totals.reviewedToday) ? l.totals.reviewedToday : 0,
          domainsDue: doms.length,
          parts: doms.map((x) => x.dueCount).sort((a, b) => b - a).slice(0, 3),
        });
      }
      if (hist?.success && Array.isArray(hist.data)) setTxs(hist.data.slice(0, 5));
      // Hạn thẻ tín dụng: ngày hạn kế tiếp suy từ `dueDay`, chỉ hiện khi đang có dư nợ.
      const now = new Date();
      const list: Due[] = [];
      for (const a of (acc?.data?.accounts ?? []) as {
        name: string; kind: string; status: string; dueDay: number | null; balance: number;
      }[]) {
        if (a.kind !== "credit_card" || a.status === "closed" || !a.dueDay || !(a.balance > 0)) continue;
        let y = now.getFullYear(), m = now.getMonth();
        if (a.dueDay < now.getDate()) m += 1;
        const dt = new Date(y, m, a.dueDay);
        y = dt.getFullYear(); m = dt.getMonth();
        const iso = `${y}-${String(m + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
        list.push({ key: `card-${a.name}`, card: true, title: a.name, amount: a.balance, date: iso, days: dayDiff(iso) });
      }
      setCards(list);
      setStaleDocs(fin(kn?.data?.staleDocuments) ? kn.data.staleDocuments : 0);
      setLoaded(true);
    });
    // Tài sản ròng tải riêng: nó chậm hơn và không được giữ các ô khác lại.
    get("/api/finance/networth?months=12").then((j) => {
      if (controller.signal.aborted) return;
      const rows = j?.success ? (j.data?.snapshots as Snap[] | undefined) : undefined;
      setSnaps(Array.isArray(rows) ? rows.filter((r) => fin(r.netWorth)) : []);
    });
    return () => controller.abort();
  }, []);

  const now = new Date();
  const mNo = now.getMonth() + 1;
  const num = (n: number) => n.toLocaleString(vi ? "vi-VN" : "en-US");
  /** Số tiền ngắn trong dòng phụ: "18,6 tr", "15k", "0 ₫". Dấu âm là "−". */
  const brief = (n: number) => {
    const b = moneyBig(n, vi);
    if (!b) return "—";
    return b.unit === "k" ? `${b.value}k` : `${b.value} ${b.unit}`;
  };

  // ---- Ngân sách & nhịp tháng ------------------------------------------------
  const el = dash?.elapsedDays ?? now.getDate();
  const dim = dash?.daysInMonth ?? 30;
  const pace = el / dim;
  const pacePct = Math.round(pace * 100);
  const budgetRows = (dash?.budgetVsActual ?? []).filter((b) => fin(b.budget) && fin(b.actual) && b.budget > 0);
  const hasBudget = budgetRows.length > 0;
  const budgetTotal = budgetRows.reduce((s, b) => s + b.budget, 0);
  const budgetSpent = budgetRows.reduce((s, b) => s + b.actual, 0);
  const usedPct = hasBudget ? Math.round((budgetSpent / budgetTotal) * 100) : null;
  const few = !!dash && dash.transactionCount < 5;

  const budTitle = !dash
    ? ""
    : dash.transactionCount === 0
      ? t(`Nothing spent in month ${mNo} yet`, `Tháng ${mNo} chưa có khoản chi nào`)
      : few
        ? t(
            `Only ${en(dash.transactionCount, "entry", "entries")} so far, too few to judge the pace`,
            `Mới ghi ${dash.transactionCount} khoản, chưa đủ để so với nhịp tháng`
          )
        : usedPct === null
          ? t(`No budget set for month ${mNo}`, `Tháng ${mNo} chưa đặt ngân sách`)
          : usedPct - pacePct > 15
            ? t("Spending well ahead of pace", "Chi nhanh hơn nhịp khá nhiều")
            : usedPct - pacePct > 5
              ? t("Spending a little ahead of pace", "Chi nhanh hơn nhịp một chút")
              : usedPct - pacePct < -5
                ? t("Spending slower than pace", "Chi chậm hơn nhịp")
                : t("Spending right on pace", "Chi đúng nhịp ngân sách");

  const ringSource = hasBudget
    ? budgetRows.map((b) => ({ name: b.group, value: b.actual }))
    : (dash?.categoryBreakdown ?? []).map((c) => ({ name: c.group, value: c.amount }));
  const ranked = rankGroups(ringSource.filter((g) => fin(g.value)), 5);
  const ringSum = ranked.reduce((s, g) => s + g.value, 0);
  const ringBig = moneyBig(ringSum, vi);
  const ringUnit = ringBig ? (ringBig.unit === "tr" || ringBig.unit === "m" ? `${ringBig.unit} ₫` : ringBig.unit) : undefined;
  const colorOf = new Map(
    rankGroups((dash?.categoryBreakdown ?? []).map((c) => ({ name: c.group, value: c.amount })), 5).map((g) => [g.name, g.color])
  );

  // ---- Dòng tiền -------------------------------------------------------------
  const net = dash?.netCashFlow ?? 0;
  const cashTitle = !dash
    ? ""
    : dash.transactionCount === 0
      ? t(`Month ${mNo} has no entries yet`, `Tháng ${mNo} chưa có khoản nào`)
      : few
        ? t(
            `Only ${en(dash.transactionCount, "entry", "entries")} recorded, too few to judge`,
            `Mới ghi ${dash.transactionCount} khoản, chưa đủ để nhận xét`
          )
        : net > 0
          ? t("Income is ahead of spending", "Thu đang nhiều hơn chi")
          : net < 0
            ? t("Spending is ahead of income", "Chi đang nhiều hơn thu")
            : t("Income and spending are level", "Thu và chi đang cân bằng");
  const netText = dash ? `${net > 0 ? "+" : net < 0 ? "−" : ""}${num(Math.abs(net))}` : "";

  // ---- Tài sản ròng ----------------------------------------------------------
  const nwFirst = snaps && snaps.length > 1 ? snaps[0] : null;
  const nwLast = snaps && snaps.length > 0 ? snaps[snaps.length - 1] : null;
  const nwPct = nwFirst && nwLast && nwFirst.netWorth !== 0 ? ((nwLast.netWorth - nwFirst.netWorth) / Math.abs(nwFirst.netWorth)) * 100 : null;
  const nwDelta = nwFirst && nwLast ? nwLast.netWorth - nwFirst.netWorth : null;
  const nwMonths = snaps ? snaps.length - 1 : 0;
  const nwMonthLabel = (m: string) => `${t("M", "T")}${Number(m.slice(5, 7))}`;
  const nwBig = nwLast ? moneyBig(nwLast.netWorth, vi) : null;
  const nwBigUnit = nwBig ? (nwBig.unit === "tr" || nwBig.unit === "m" ? `${nwBig.unit} ₫` : nwBig.unit) : "";
  const nwTitle = !nwLast
    ? t("Net worth is not saved yet", "Chưa có bản chụp tài sản ròng")
    : nwPct === null || nwDelta === null
      ? t("Only one month of net worth saved", "Mới lưu được một tháng tài sản ròng")
      : Math.abs(nwPct) < 1
        ? t(`Net worth is flat over ${nwMonths} months`, `Tài sản ròng đi ngang ${nwMonths} tháng`)
        : nwPct > 0
          ? t(`Net worth up ${dec(nwPct, false, 1)}% over ${nwMonths} months`, `Tài sản ròng tăng ${dec(nwPct, true, 1)}% sau ${nwMonths} tháng`)
          : t(`Net worth down ${dec(-nwPct, false, 1)}% over ${nwMonths} months`, `Tài sản ròng giảm ${dec(-nwPct, true, 1)}% sau ${nwMonths} tháng`);
  const nwDeltaEl =
    nwPct !== null && nwDelta !== null ? (
      <b className={nwDelta >= 0 ? "good" : "bad"}>
        {nwDelta >= 0 ? "▲ +" : "▼ −"}
        {dec(Math.abs(nwPct), vi, 1)}%
      </b>
    ) : null;
  const sparkVals = (snaps ?? []).map((s) => s.netWorth);
  const sparkAria = snaps && snaps.length > 1
    ? t("Net worth per month: ", "Tài sản ròng từng tháng: ") + snaps.map((s) => `${nwMonthLabel(s.month)} ${wordMoney(s.netWorth, vi)}`).join(", ")
    : "";

  // ---- Sắp đến hạn -----------------------------------------------------------
  // Mỗi khoản nợ chỉ lấy kỳ GẦN NHẤT trong cửa sổ [−30, +30] ngày: lịch cũ chưa đánh dấu
  // đã trả (quá hạn hàng tháng trời) là dữ liệu cũ, không phải việc cần làm hôm nay.
  const debtDue: Due[] = [];
  for (const u of dash?.upcoming ?? []) {
    for (const it of u.items ?? []) {
      if (!it?.dueDate || !fin(it.payment)) continue;
      const days = dayDiff(it.dueDate);
      if (days < -30 || days > 30) continue;
      const prev = debtDue.findIndex((x) => x.title === it.name);
      const row: Due = { key: `debt-${it.name}-${it.dueDate}`, card: false, title: it.name, amount: it.payment, date: it.dueDate, days };
      if (prev === -1) debtDue.push(row);
      else if (Math.abs(days) < Math.abs(debtDue[prev].days)) debtDue[prev] = row;
    }
  }
  const dueList = [...cards.filter((c) => c.days >= -30 && c.days <= 30), ...debtDue]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);
  const overdue = dueList.filter((d) => d.days < 0);
  const dueName = (d: Due) => (d.card ? `${t("Card", "Thẻ")} ${d.title}` : d.title);
  const dueTitle =
    overdue.length > 0
      ? t(`${dueName(overdue[0])} is ${en(-overdue[0].days, "day")} overdue`, `${dueName(overdue[0])} quá hạn ${-overdue[0].days} ngày`)
      : dueList.length > 0
        ? dueList[0].days === 0
          ? t(`${dueName(dueList[0])} is due today`, `${dueName(dueList[0])} đến hạn hôm nay`)
          : t(`Next: ${dueName(dueList[0])} in ${en(dueList[0].days, "day")}`, `Sắp tới: ${dueName(dueList[0])}, còn ${dueList[0].days} ngày`)
        : t("Nothing due in the next 30 days", "30 ngày tới chưa có khoản nào đến hạn");

  const txAmt = (tx: Tx) =>
    tx.type === "Income" || tx.type === "Refund"
      ? { text: `+${formatVND(tx.amount)}`, pos: true }
      : tx.type === "Expense"
        ? { text: `−${formatVND(tx.amount)}`, pos: false }
        : { text: formatVND(tx.amount), pos: false };

  const go = (href: string) => () => router.push(href);
  const nodata = <p className="ov-n">{t("Could not load this yet.", "Chưa đọc được số liệu này.")}</p>;
  const habitsLeft = habits ? habits.dueCount - habits.doneCount : 0;

  return (
    <>
      <div className="ov">
        {/* Dòng tiền: khối đặc duy nhất của trang */}
        <GlassCard variant="solid" className="ov-cash" onOpen={go("/finance")}>
          <div className="ov-top">
            <div>
              <div className="ov-l">{t(`Cash flow, month ${mNo}`, `Dòng tiền tháng ${mNo}`)}</div>
              {dash ? (
                <h3 className="ov-h c-serif" style={{ "--fs": "34px" } as CSSProperties}>{cashTitle}</h3>
              ) : (
                loaded && <h3 className="ov-h c-serif" style={{ "--fs": "34px" } as CSSProperties}>{t("Cash flow is not available yet", "Chưa đọc được dòng tiền")}</h3>
              )}
            </div>
            <ChevronRight className="ov-chev" aria-hidden />
          </div>
          {dash && dash.transactionCount === 0 ? (
            <>
              <p className="ov-n" style={{ marginTop: 16 }}>{t("Add an entry and the month's cash flow shows up here.", "Ghi một khoản, dòng tiền của tháng sẽ hiện ở đây.")}</p>
              <div className="ov-act">
                <button type="button" className="c-btn c-btn-primary" onClick={() => open("expense")}>{t("Add expense", "Thêm khoản chi")}</button>
              </div>
            </>
          ) : dash ? (
            <>
              <div className={`ov-bnum ${netText.length > 11 ? "xl" : ""}`}>{netText}<small>₫</small></div>
              <div className="ov-n">
                {t("Income", "Thu")} {brief(dash.monthlyIncome)} − {t("cash out", "tiền ra")} {brief(dash.cashOut)}
              </div>
            </>
          ) : loaded ? (
            nodata
          ) : null}
          {snaps && nwLast && (
            <div className="ov-nws">
              <div className="ov-nwh">
                <span>{t("Net worth", "Tài sản ròng")}<b>{nwBig ? `${nwBig.value} ${nwBigUnit}` : ""}</b></span>
                {nwDeltaEl && <span>{nwDeltaEl} {t(`over ${nwMonths} months`, `sau ${nwMonths} tháng`)}</span>}
              </div>
              <Spark values={sparkVals} ariaLabel={sparkAria} />
            </div>
          )}
        </GlassCard>

        {/* Việc hôm nay */}
        <GlassCard className="ov-mini ov-task" onOpen={go("/habits")}>
          <div className="ov-mini-t">
            <div className="ov-l">{t("Tasks today", "Việc hôm nay")}</div>
            {habits ? (
              habits.dueCount > 0 ? (
                <>
                  <div className="ov-v">{habits.doneCount}<small>/ {habits.dueCount}</small></div>
                  <div className="ov-n">
                    {habitsLeft > 0
                      ? t(`Left: ${habits.left.slice(0, 3).join(", ")}${habits.left.length > 3 ? "…" : ""}`, `Còn: ${habits.left.slice(0, 3).join(", ")}${habits.left.length > 3 ? "…" : ""}`)
                      : t("All done for today", "Đã xong hết hôm nay")}
                  </div>
                </>
              ) : (
                <>
                  <div className="ov-v sm">{t("Nothing scheduled", "Không có việc tới lịch")}</div>
                  <div className="ov-n">{t("Add a habit and it shows up here.", "Thêm một thói quen, nó sẽ hiện ở đây.")}</div>
                </>
              )
            ) : (
              loaded && nodata
            )}
          </div>
          {habits && habits.dueCount > 0 && (
            <MiniRing
              parts={[{ v: habits.doneCount, color: "var(--rg-3)" }]}
              total={habits.dueCount}
              center={<Check aria-hidden />}
              ariaLabel={t(`${habits.doneCount} of ${habits.dueCount} tasks done`, `Xong ${habits.doneCount} trên ${habits.dueCount} việc`)}
            />
          )}
        </GlassCard>

        {/* Thẻ cần ôn */}
        <GlassCard className="ov-mini ov-cards" onOpen={go("/learning/flashcards")}>
          <div className="ov-mini-t">
            <div className="ov-l">{t("Cards due", "Thẻ cần ôn")}</div>
            {learn ? (
              learn.cardCount === 0 ? (
                <>
                  <div className="ov-v sm">{t("No cards yet", "Chưa có thẻ nào")}</div>
                  <div className="ov-n">{t("Create cards in the learning hub.", "Tạo thẻ trong mục Học tập.")}</div>
                </>
              ) : (
                <>
                  <div className="ov-v">{learn.dueCount}<small>{t("cards", "thẻ")}</small></div>
                  <div className="ov-n">
                    {learn.dueCount === 0
                      ? t("Nothing due right now", "Chưa có thẻ nào tới hạn")
                      : `${t(`${learn.reviewedToday} reviewed today`, `Hôm nay đã ôn ${learn.reviewedToday}`)}${learn.domainsDue > 0 ? ` · ${learn.domainsDue} ${t("areas", "lĩnh vực")}` : ""}`}
                  </div>
                </>
              )
            ) : (
              loaded && nodata
            )}
          </div>
          {learn && learn.dueCount > 0 && (
            <MiniRing
              parts={learn.parts.map((v, i) => ({ v, color: `var(--rg-${[1, 2, 3][i]})` }))}
              total={learn.dueCount}
              center={<Layers aria-hidden />}
              ariaLabel={t(`${learn.dueCount} cards due`, `${learn.dueCount} thẻ cần ôn`)}
            />
          )}
        </GlassCard>

        {/* Tài sản ròng (chỉ hiện khi hẹp hơn 1240px; rộng hơn nó nằm trong ô Dòng tiền) */}
        <GlassCard className="ov-nw" onOpen={go("/finance?tab=assets")}>
          <CardHead serif title={nwTitle} onOpen={go("/finance?tab=assets")} />
          {nwLast ? (
            <>
              <div className="ov-dl">
                <div className="ov-big">{nwBig?.value}<small>{nwBigUnit}</small></div>
                {nwDeltaEl && (
                  <span className="ov-delta">
                    {nwDeltaEl} {t(`since ${nwMonthLabel(nwFirst!.month)}`, `so với ${nwMonthLabel(nwFirst!.month)}`)}
                  </span>
                )}
              </div>
              {snaps && snaps.length > 1 ? (
                <div className="ov-nwchart"><Spark values={sparkVals} ariaLabel={sparkAria} /></div>
              ) : (
                <p className="ov-n">{t("Rebuild past months in Finance › Assets to draw the line.", "Dựng lại các tháng trước ở Tài chính › Tài sản để vẽ đường.")}</p>
              )}
            </>
          ) : snaps ? (
            <div className="c-empty-box" style={{ padding: "4px 0 0" }}>
              <div className="ed">{t("Each month's assets minus debts is saved as one row. Rebuild them from your data in Finance › Assets.", "Mỗi tháng lưu một dòng: tài sản trừ nợ. Dựng lại từ dữ liệu của bạn ở Tài chính › Tài sản.")}</div>
            </div>
          ) : (
            <p className="ov-n">{t("Loading…", "Đang tải…")}</p>
          )}
        </GlassCard>

        {/* Ngân sách tháng */}
        <GlassCard className="ov-bud" onOpen={go("/finance")}>
          <CardHead serif title={budTitle || (loaded ? t("Budget is not available yet", "Chưa đọc được ngân sách") : "")} onOpen={go("/finance")} />
          {ranked.length > 0 ? (
            <>
              <SegRing
                groups={ranked.map((g) => ({ key: g.key, name: g.name, value: g.value, color: g.color, icon: groupIcon(g.name) }))}
                total={hasBudget ? budgetTotal : ringSum}
                centerNum={hasBudget && usedPct !== null ? String(usedPct) : (ringBig?.value ?? "0")}
                centerUnit={hasBudget ? "%" : ringUnit}
                caption={hasBudget ? t("of budget used", "đã dùng") : t(`spent in month ${mNo}`, `đã chi tháng ${mNo}`)}
                pace={hasBudget ? pace : null}
                ariaLabel={
                  (hasBudget
                    ? t(`Used ${usedPct}% of the ${wordMoney(budgetTotal, vi)} budget: `, `Đã dùng ${usedPct}% ngân sách ${wordMoney(budgetTotal, vi)}: `)
                    : t(`Spent ${wordMoney(ringSum, vi)}: `, `Đã chi ${wordMoney(ringSum, vi)}: `)) +
                  ranked.map((g) => `${catLabel(g.name)} ${wordMoney(g.value, vi)}`).join(", ")
                }
              />
              <div className="c-ringnote">
                {hasBudget ? (
                  <>
                    {t("Budget", "Ngân sách")} <b className="num">{dec(budgetTotal / 1e6, vi, 0)}</b> {t("m ₫", "triệu ₫")}
                    <span className="xtra"> · {t(`tick = day ${el}/${dim}`, `vạch = ngày ${el}/${dim}`)}</span>
                  </>
                ) : (
                  <>{t("No budget set", "Chưa đặt ngân sách")} · {t("spent", "đã chi")} <b className="num">{wordMoney(ringSum, vi)}</b></>
                )}
              </div>
            </>
          ) : dash ? (
            <div className="c-empty-box">
              <div className="ed">{t("Add an expense or scan a receipt to start the month.", "Ghi một khoản chi hoặc quét hoá đơn để bắt đầu tháng.")}</div>
              <button type="button" className="c-btn c-btn-primary" onClick={() => open("expense")}>{t("Add expense", "Thêm khoản chi")}</button>
            </div>
          ) : (
            loaded && nodata
          )}
        </GlassCard>

        {/* Giao dịch gần đây */}
        <GlassCard className="ov-recent" onOpen={go("/finance?tab=history")}>
          <CardHead title={t("Recent transactions", "Giao dịch gần đây")} onOpen={go("/finance?tab=history")} />
          {txs === null ? (
            loaded && nodata
          ) : txs.length === 0 ? (
            <div className="c-empty-box">
              <div className="eh" style={{ fontSize: 17, lineHeight: "24px", fontWeight: 600 }}>{t("No transactions this month", "Tháng này chưa có giao dịch")}</div>
              <div className="ed">{t("They appear here as soon as you add one.", "Ghi một khoản, nó sẽ hiện ở đây.")}</div>
            </div>
          ) : (
            <div className="ov-list">
              {txs.map((tx) => {
                const a = txAmt(tx);
                const Icon = groupIcon(tx.category);
                const income = tx.type === "Income";
                return (
                  <div key={tx.id} className="ov-li">
                    <span className={`c-tile lg ${income ? "c-tile-solid" : `c-tc${colorOf.get(tx.category) ?? 5}`}`}><Icon aria-hidden /></span>
                    <div className="g">
                      <div className="p">{tx.supplier === "Unknown" ? t("Unknown", "Chưa rõ") : tx.supplier}</div>
                      <div className="s">{catLabel(tx.category)} · {dm(tx.date)}</div>
                    </div>
                    <div className={`r ${a.pos ? "pos" : ""}`}>{a.text}</div>
                  </div>
                );
              })}
            </div>
          )}
        </GlassCard>

        {/* Sắp đến hạn: tint wine khi có khoản quá hạn */}
        <GlassCard className={`ov-due ${overdue.length > 0 ? "late" : ""}`} onOpen={go("/finance?tab=debts")}>
          <CardHead serif title={loaded || dash ? dueTitle : ""} onOpen={go("/finance?tab=debts")} />
          {dueList.length === 0 ? (
            <div className="c-empty-box">
              <div className="ed">{t("Debt instalments and cards with a balance show up here.", "Kỳ trả nợ và thẻ tín dụng đang có dư nợ sẽ hiện ở đây.")}</div>
            </div>
          ) : (
            <div className="ov-list">
              {dueList.map((d) => {
                const Icon = d.card ? CreditCard : Landmark;
                return (
                  <div key={d.key} className="ov-li ni">
                    <span className={`c-tile lg ${d.card ? "c-tc2" : "c-tc3"}`}><Icon aria-hidden /></span>
                    <div className="g">
                      <div className="p">{d.card ? `${t("Card due", "Hạn thẻ")} ${d.title}` : d.title}</div>
                      <div className="s">{dm(d.date)} · {formatVND(d.amount)}{d.card ? ` · ${t("balance owed", "dư nợ")}` : ""}</div>
                    </div>
                    <span className={`ov-pill ${d.days < 0 ? "bad" : ""}`}>
                      {d.days < 0
                        ? t(`${en(-d.days, "day")} overdue`, `Quá hạn ${-d.days} ngày`)
                        : d.days === 0
                          ? t("Due today", "Hôm nay")
                          : t(`${en(d.days, "day")} left`, `Còn ${d.days} ngày`)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </GlassCard>
      </div>

      {/* Tài liệu bỏ quên: không có ô riêng trong bento, nên chỉ là một dòng khi có */}
      {staleDocs > 0 && (
        <button type="button" className="ov-note" onClick={go("/knowledge")}>
          <BookOpen aria-hidden />
          <span>{t(`${staleDocs} documents untouched for 30+ days`, `${staleDocs} tài liệu bỏ quên trên 30 ngày`)}</span>
          <ChevronRight aria-hidden />
        </button>
      )}
    </>
  );
}
