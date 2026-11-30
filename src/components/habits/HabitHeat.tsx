"use client";

import { useRouter } from "next/navigation";
import { CardHead, GlassCard } from "@/components/charts/GlassCard";
import { useLanguage } from "@/lib/LanguageContext";
import { WEEKDAY_LABELS, addDays, weekStart } from "@/lib/habits";
import type { DayFrac } from "@/components/habits/habitUi";

export const HEAT_WEEKS = 14;

/** Ngày đầu (thứ Hai) của bản đồ nhiệt: 14 tuần kết thúc ở tuần chứa hôm nay. */
export const heatStart = (today: string) => addDays(weekStart(today), -7 * (HEAT_WEEKS - 1));

const level = (f: number) => (f < 0.01 ? 0 : f < 0.4 ? 1 : f < 0.65 ? 2 : f < 0.9 ? 3 : 4);

/**
 * Bản đồ nhiệt 14 tuần (demo `.heat`): mỗi ô = tỷ lệ thói quen theo ngày đã xong,
 * hôm nay viền đậm, ngày nghỉ có ký hiệu riêng (không dựa riêng vào màu), ngày
 * chưa tới / chưa có số liệu chỉ viền mảnh. Số do `dayFractions` suy từ báo cáo.
 */
export default function HabitHeat({ today, fracs }: { today: string; fracs: Map<string, DayFrac> }) {
  const { t } = useLanguage();
  const router = useRouter();
  const start = heatStart(today);

  const cells: { iso: string; cls: string; title: string; label: string }[] = [];
  const months: string[] = [];
  for (let w = 0; w < HEAT_WEEKS; w++) {
    let lab = "";
    for (let r = 0; r < 7; r++) {
      const iso = addDays(start, w * 7 + r);
      const wd = WEEKDAY_LABELS[(r + 1) % 7];
      const nm = `${t(wd.en, wd.vi)} ${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}`;
      if (iso.slice(8) === "01" || (w === 0 && r === 0)) lab = t(`${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(iso.slice(5, 7)) - 1]}`, `T${Number(iso.slice(5, 7))}`);
      const d = fracs.get(iso);
      let cls = "hc", title: string;
      if (iso > today) { cls += " fut"; title = `${nm} · ${t("not yet", "chưa tới")}`; }
      else if (!d || (d.f === null && !d.rest)) { cls += " fut"; title = `${nm} · ${t("no data", "chưa có số liệu")}`; }
      else if (d.rest) { cls += " rest"; title = `${nm} · ${t("rest day", "ngày nghỉ")}`; }
      else { cls += ` l${level(d.f!)}`; title = `${nm} · ${t("done", "xong")} ${Math.round(d.f! * 100)}%`; }
      if (iso === today) cls += " now";
      cells.push({ iso, cls, title, label: nm });
    }
    months.push(lab);
  }

  // Câu kết luận: tháng này so với tháng trước, trung bình các ngày có số (bỏ ngày nghỉ).
  const avg = (ym: string) => {
    const xs = [...fracs.entries()].filter(([iso, d]) => iso.slice(0, 7) === ym && iso <= today && d.f !== null).map(([, d]) => d.f as number);
    return { n: xs.length, pct: xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 100) : 0 };
  };
  const ym = today.slice(0, 7);
  const py = (() => { const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5)); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; })();
  const cur = avg(ym), prev = avg(py);
  const mNow = Number(ym.slice(5)), mPrev = Number(py.slice(5));
  const title =
    cur.n === 0
      ? t("No daily-habit data yet to draw the heat map", "Chưa có số liệu thói quen theo ngày để vẽ bản đồ nhiệt")
      : cur.n < 7
        ? t(`Only ${cur.n} days of data this month: ${cur.pct}% of habits done`, `Tháng ${mNow} mới có ${cur.n} ngày số liệu: xong ${cur.pct}% thói quen`)
        : prev.n < 7
          ? t(`Month ${mNow}: ${cur.pct}% of habits done`, `Tháng ${mNow} xong ${cur.pct}% thói quen`)
          : cur.pct >= prev.pct + 2
            ? t(`Month ${mNow} is steadier than month ${mPrev}: ${cur.pct}% done, ${mPrev} was ${prev.pct}%`, `Tháng ${mNow} đều hơn tháng ${mPrev}: xong ${cur.pct}% thói quen, tháng ${mPrev} là ${prev.pct}%`)
            : cur.pct <= prev.pct - 2
              ? t(`Month ${mNow} is behind month ${mPrev}: ${cur.pct}% done, ${mPrev} was ${prev.pct}%`, `Tháng ${mNow} kém tháng ${mPrev}: xong ${cur.pct}% thói quen, tháng ${mPrev} là ${prev.pct}%`)
              : t(`Month ${mNow} matches month ${mPrev}: ${cur.pct}% done, ${mPrev} was ${prev.pct}%`, `Tháng ${mNow} ngang tháng ${mPrev}: xong ${cur.pct}% thói quen, tháng ${mPrev} là ${prev.pct}%`);

  const goReports = () => router.push("/habits/reports");
  const dayLabels = [0, 1, 2, 3, 4, 5, 6].map((r) => (r % 2 === 0 ? t(WEEKDAY_LABELS[(r + 1) % 7].en, WEEKDAY_LABELS[(r + 1) % 7].vi) : ""));

  return (
    <GlassCard className="hb-heat" onOpen={goReports} label={title}>
      <CardHead serif title={title} onOpen={goReports} />
      <div className="heat" role="img" aria-label={t("Heat map of the last 14 weeks: the darker the cell, the more habits done that day", "Bản đồ nhiệt 14 tuần: màu càng đậm là ngày càng xong nhiều thói quen")}>
        <div className="hmon">{months.map((m, i) => <span key={i}>{m}</span>)}</div>
        <div className="hdays">{dayLabels.map((l, i) => <span key={i}>{l}</span>)}</div>
        <div className="hcols">{cells.map((c) => <i key={c.iso} className={c.cls} title={c.title} />)}</div>
      </div>
      <div className="hleg">
        <span>{t("Less", "Ít")}</span><i className="hc l1" /><i className="hc l2" /><i className="hc l3" /><i className="hc l4" /><span>{t("More", "Nhiều")}</span>
        <i className="sp" /><i className="hc rest" /><span>{t("Rest day", "Ngày nghỉ")}</span>
        <i className="sp" /><i className="hc fut" /><span>{t("Not yet / no data", "Chưa tới / chưa có")}</span>
      </div>
      <p className="hb-note">{t("Rest days do not count toward the rate and never break a streak. The bold outline is today. Weekly habits are left out of the map.", "Ngày nghỉ không tính vào tỷ lệ và không phá chuỗi. Ô viền đậm là hôm nay. Thói quen theo tuần không vẽ vào bản đồ.")}</p>
    </GlassCard>
  );
}
