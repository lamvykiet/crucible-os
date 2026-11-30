"use client";

import { useRouter } from "next/navigation";
import { CardHead, GlassCard } from "@/components/charts/GlassCard";
import ProgressRing, { type RingTone } from "@/components/charts/ProgressRing";
import { HabitGlyph } from "@/components/habits/icons";
import { rgOf } from "@/components/habits/habitUi";
import { UNITS } from "@/lib/habits";
import { useLanguage } from "@/lib/LanguageContext";
import type { HabitRow, ReportHabit } from "@/components/habits/types";

/**
 * Tỷ lệ 30 ngày của từng thói quen (demo `#habRate`), xếp từ thấp lên để thứ cần
 * chú ý nằm trên cùng. Số lấy nguyên từ `api/habits/reports?range=last&n=30` — tức
 * `completionRate` ở `src/lib/habits.ts`: ngày nghỉ và ngày ngoài lịch không vào
 * mẫu số, thói quen theo tuần tính theo số tuần đủ chỉ tiêu. Thói quen "bỏ" và
 * thói quen chưa có lần nào theo lịch thì không có tỷ lệ nên không hiện.
 */
export default function HabitRates({ report, meta }: { report: ReportHabit[]; meta: Map<string, HabitRow> }) {
  const { t } = useLanguage();
  const router = useRouter();

  const rows = report
    .filter((h) => h.kind === "build" && h.scheduled > 0)
    .map((h) => {
      const m = meta.get(h.id);
      const unit = UNITS.find((u) => u.value === h.unit);
      const rested = h.cells.filter((c) => c === 3).length;
      const caption =
        h.period === "day"
          ? t(`${h.done} / ${h.scheduled} days${rested ? ` · ${rested} rest` : ""}`, `${h.done} / ${h.scheduled} ngày${rested ? ` · ${rested} ngày nghỉ` : ""}`)
          : h.period === "week"
            ? t(`${h.done} / ${h.scheduled} weeks with ${h.target} ${unit?.en ?? ""}`, `${h.done} / ${h.scheduled} tuần đủ ${h.target} ${unit?.vi ?? ""}`)
            : t(`${h.done} / ${h.scheduled} months on target`, `${h.done} / ${h.scheduled} tháng đủ chỉ tiêu`);
      const p = h.percent;
      const tone: RingTone = p >= 80 ? "good" : p >= 60 ? "ok" : "warn";
      const st = p >= 80 ? { cls: "g", en: "Steady", vi: "Đều" } : p >= 60 ? { cls: "", en: "Fair", vi: "Khá" } : { cls: "w", en: "Needs care", vi: "Cần chú ý" };
      return { h, m, caption, p, tone, st };
    })
    .sort((a, b) => a.p - b.p);

  if (rows.length === 0) return null;

  const low = rows[0];
  const title =
    rows.length === 1
      ? t(`${low.h.name}: ${low.p}% in the last 30 days`, `${low.h.name} đạt ${low.p}% trong 30 ngày`)
      : low.p >= 80
        ? t(`All ${rows.length} habits are at 80% or better; lowest is ${low.h.name}, ${low.p}%`, `Cả ${rows.length} thói quen đều từ 80% trở lên; thấp nhất là ${low.h.name}, ${low.p}%`)
        : t(`${low.h.name} is lowest: only ${low.p}% in 30 days`, `${low.h.name} thấp nhất: mới đạt ${low.p}% trong 30 ngày`);
  const go = () => router.push("/habits/reports");

  return (
    <GlassCard className="hb-rate" onOpen={go} label={title}>
      <CardHead serif title={title} onOpen={go} />
      <div>
        {rows.map(({ h, m, caption, p, tone, st }) => (
          <div key={h.id} className="c-bud-row">
            <span className="c-tile" style={{ ["--tc" as string]: `var(--rg-${rgOf(h.color)})`, ["--ti" as string]: `var(--ri-${rgOf(h.color)})` }}>
              <HabitGlyph icon={m?.icon ?? null} group={h.group} size={20} />
            </span>
            <div>
              <div className="c-bud-nm">{h.name}</div>
              <div className="c-bud-am hb-wrap">{caption}</div>
            </div>
            <div className="c-rg">
              <ProgressRing fraction={p / 100} tone={tone} ariaLabel={t(`${h.name}: ${p}% in 30 days`, `${h.name}: ${p}% trong 30 ngày`)} />
              <div>
                <span className="pc">{p}%</span>
                <span className={`st ${st.cls}`}><i />{t(st.en, st.vi)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="hb-note">{t("Rest days and days off the schedule do not count in the denominator. Weekly habits count weeks that hit their target.", "Ngày nghỉ và ngày ngoài lịch không tính vào mẫu số. Thói quen theo tuần tính theo số tuần đủ chỉ tiêu.")}</p>
    </GlassCard>
  );
}
