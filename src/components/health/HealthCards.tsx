"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dumbbell, FileUp, Trophy } from "lucide-react";
import { CardHead, GlassCard, Segmented } from "@/components/charts/GlassCard";
import PillBars from "@/components/charts/PillBars";
import TrendArea from "@/components/charts/TrendArea";
import { useLanguage } from "@/lib/LanguageContext";
import {
  MUSCLES, PR_LABELS, REMEASURE_DAYS, WEEKLY_SETS_TARGET, change, daysBetween, e1rm, exerciseKey, fmt, fmtDuration,
  fmtSet, fmtSigned, muscleLabel, rangeFor, setsByMuscle, weekStartOf, workoutSets, workoutVolume,
  type MetricKey, type PrType, type SetPr,
} from "@/lib/health";
import { fmtDate, type Measurement, type Workout } from "@/components/health/types";

const DAY_MS = 86_400_000;
const dm = (iso: string | Date) => fmtDate(iso).slice(0, 5);

function joinList(a: string[], and: string) {
  return a.length > 1 ? `${a.slice(0, -1).join(", ")} ${and} ${a[a.length - 1]}` : (a[0] ?? "");
}

/* ───────────────────────────── Khối đặc: lần đo gần nhất ───────────────────────────── */

/**
 * Khối đặc duy nhất của trang. Cân nặng lớn, so với lần đo trước; mỡ % và cơ xương ở
 * hàng dưới. Chênh lệch nhỏ hơn `METRICS[k].noise` là sai số máy → ghi "trong sai số",
 * KHÔNG tô xanh/đỏ (cân nặng không có hướng tốt/xấu cố định nên cũng không tô).
 */
export function HealthHero({
  name, latest, prev, now, onImport,
}: {
  name: string;
  latest: Measurement | null;
  prev: Measurement | null;
  now: number;
  onImport: () => void;
}) {
  const { t, language } = useLanguage();
  const f = (v: number | null | undefined, d = 1) => fmt(v, d, language);
  const sg = (v: number, d = 1) => fmtSigned(v, d, language);
  const arrow = (v: number) => (Math.abs(v) < 0.05 ? "" : v < 0 ? "▼ " : "▲ ");

  if (!latest) {
    return (
      <GlassCard variant="solid" className="hl-hero" label={t("Latest measurement", "Lần đo gần nhất")}>
        <p className="hb-l">{name}</p>
        <h2 className="c-serif hb-t">{t("No measurement yet", "Chưa có lần đo nào")}</h2>
        <p className="hb-n">{t("Import a body-composition report or enter one by hand to start the trend.", "Nhập phiếu đo cơ thể hoặc nhập tay lần đầu để bắt đầu có xu hướng.")}</p>
        <div className="hb-foot">
          <div className="hb-btns">
            <button type="button" className="c-btn c-btn-primary c-btn-lg" onClick={onImport}><FileUp size={16} />{t("Import report", "Nhập phiếu đo")}</button>
          </div>
        </div>
      </GlassCard>
    );
  }

  const w = change("weightKg", prev, latest);
  const fat = change("fatMassKg", prev, latest);
  const lean = change("leanMassKg", prev, latest) ?? change("smmKg", prev, latest);
  const pbf = change("pbf", prev, latest);
  const smm = change("smmKg", prev, latest);

  let lede: string;
  if (!prev) lede = t("First measurement — nothing to compare yet", "Lần đo đầu tiên — chưa có gì để so");
  else {
    const d = w?.diff ?? 0;
    const move = !w || Math.abs(d) < 0.05 ? t("is unchanged", "giữ nguyên") : Math.abs(d) < 1 ? (d < 0 ? t("edged down", "nhích xuống") : t("edged up", "nhích lên")) : d < 0 ? t("dropped", "giảm") : t("rose", "tăng");
    const tail = fat && lean
      ? fat.withinNoise && lean.withinNoise
        ? t("fat and lean mass moved less than the device's error", "mỡ và nạc chưa vượt sai số của máy")
        : t(`fat ${sg(fat.diff)} kg, lean ${sg(lean.diff)} kg`, `mỡ ${sg(fat.diff)} kg, nạc ${sg(lean.diff)} kg`)
      : "";
    lede = `${t("Weight", "Cân nặng")} ${move}${tail ? `, ${tail}` : ""}`;
  }

  const sinceDays = daysBetween(latest.measuredAt, new Date(now));
  const nextAt = new Date(new Date(latest.measuredAt).getTime() + REMEASURE_DAYS * DAY_MS);
  const remeasure =
    sinceDays >= REMEASURE_DAYS
      ? t(`${sinceDays} days since the last check — time to measure again (every ${REMEASURE_DAYS} days)`, `Đã ${sinceDays} ngày kể từ lần đo, nên đo lại (mỗi ${REMEASURE_DAYS} ngày)`)
      : t(`Next check around ${fmtDate(nextAt)} (every ${REMEASURE_DAYS} days)`, `Lần đo tới khoảng ${fmtDate(nextAt)} (mỗi ${REMEASURE_DAYS} ngày)`);

  return (
    <GlassCard variant="solid" className="hl-hero" label={t("Latest measurement", "Lần đo gần nhất")}>
      <p className="hb-l">{t(`Measured ${dm(latest.measuredAt)}`, `Lần đo ${dm(latest.measuredAt)}`)}</p>
      <h2 className="c-serif hb-t">{lede}</h2>
      <div className="hb-big">{f(latest.weightKg)}<small>kg</small></div>
      <p className="hb-n">
        {prev && w
          ? Math.abs(w.diff) < 0.05
            ? t(`Unchanged since the ${dm(prev.measuredAt)} check`, `Không đổi so với lần đo ${dm(prev.measuredAt)}`)
            : t(`${arrow(w.diff)}${sg(w.diff)} kg since the ${dm(prev.measuredAt)} check`, `${arrow(w.diff)}${sg(w.diff)} kg so với lần đo ${dm(prev.measuredAt)}`)
          : ""}
      </p>
      <div className="hl-split">
        <div>
          <div className="l">{t("Body fat", "Tỷ lệ mỡ")}</div>
          <div className="v">{latest.pbf != null ? `${f(latest.pbf)} %` : "—"}</div>
          <div className="d">{pbf ? (pbf.withinNoise ? `${sg(pbf.diff)} · ${t("within error", "trong sai số")}` : `${arrow(pbf.diff)}${sg(pbf.diff)}`) : ""}</div>
        </div>
        <div>
          <div className="l">{t("Skeletal muscle", "Cơ xương")}</div>
          <div className="v">{latest.smmKg != null ? `${f(latest.smmKg)} kg` : "—"}</div>
          <div className="d">{smm ? `${arrow(smm.diff)}${sg(smm.diff)} kg` : ""}</div>
        </div>
      </div>
      <div className="hb-foot">
        <p className="hb-n" style={{ marginTop: 0 }}>{remeasure}</p>
        <div className="hb-btns">
          <button type="button" className="c-btn c-btn-primary c-btn-lg" onClick={onImport}>{t("Import report", "Nhập phiếu đo")}</button>
        </div>
      </div>
    </GlassCard>
  );
}

/* ───────────────────────────── Xu hướng ───────────────────────────── */

const STEP: Partial<Record<MetricKey, number>> = { weightKg: 4, pbf: 2, smmKg: 2 };
const TREND_KEYS: MetricKey[] = ["weightKg", "pbf", "smmKg"];

export function TrendCard({ list, target, sex }: { list: Measurement[]; target: number | null; sex: "male" | "female" }) {
  const { t, language } = useLanguage();
  const [metric, setMetric] = useState<MetricKey>("weightKg");
  const f = (v: number, d = 1) => fmt(v, d, language);

  const series = (k: MetricKey) => list.filter((m) => m[k] != null).slice(-12);
  const avail = TREND_KEYS.filter((k) => series(k).length >= 2);
  if (avail.length === 0) return null;
  const k = avail.includes(metric) ? metric : avail[0];
  const rows = series(k);
  const v = rows.map((m) => m[k] as number);
  const dates = rows.map((m) => dm(m.measuredAt));
  const latest = list[list.length - 1];
  const step = STEP[k] ?? 2;

  const ref = k === "weightKg" ? target : k === "pbf" ? (rangeFor("pbf", sex, latest?.ranges)?.[1] ?? null) : null;
  const mn = Math.min(...v, ref ?? Infinity), mx = Math.max(...v, ref ?? -Infinity);
  const lo = Math.floor(mn / step) * step - step * 0.4, hi = Math.ceil(mx / step) * step + step * 0.4;
  const grid: number[] = [];
  for (let g = Math.ceil(lo / step) * step; g <= hi; g += step) grid.push(+g.toFixed(2));

  const days = daysBetween(rows[0].measuredAt, rows[rows.length - 1].measuredAt);
  const span = days >= 60 ? t(`${Math.round(days / 30)} months`, `${Math.round(days / 30)} tháng`) : t(`${days} days`, `${days} ngày`);
  const first = v[0], last = v[v.length - 1], d = first - last;
  let title: string;
  if (k === "weightKg") {
    title = Math.abs(d) < 0.05
      ? t(`Weight unchanged over ${span}`, `Cân nặng chưa đổi sau ${span}`)
      : t(`Weight ${d >= 0 ? "down" : "up"} ${f(Math.abs(d))} kg over ${span}`, `Cân nặng ${d >= 0 ? "giảm" : "tăng"} ${f(Math.abs(d))} kg sau ${span}`);
    if (ref != null) title += last > ref ? t(`, ${f(last - ref)} kg from the goal`, `, còn cách mục tiêu ${f(last - ref)} kg`) : t(", at the goal", ", đã tới mục tiêu");
  } else if (k === "pbf") {
    const noise = 2.8; // METRICS.pbf.noise
    title = Math.abs(d) < noise
      ? t(`Body fat has not clearly moved: ${f(first)}% then ${f(last)}%, less than the device error (${f(noise)} pts)`, `Tỷ lệ mỡ chưa đổi rõ: ${f(first)}% rồi ${f(last)}%, nhỏ hơn sai số của máy (${f(noise)} điểm)`)
      : t(`Body fat ${d > 0 ? "down" : "up"} from ${f(first)}% to ${f(last)}%`, `Tỷ lệ mỡ ${d > 0 ? "giảm từ" : "tăng từ"} ${f(first)}% ${d > 0 ? "xuống" : "lên"} ${f(last)}%`);
    if (Math.abs(d) >= noise && ref != null && last > ref) title += t(`, ${f(last - ref)} pts to the ${f(ref, 0)}% limit`, `, còn ${f(last - ref)} điểm nữa tới ngưỡng ${f(ref, 0)}%`);
  } else {
    title = Math.abs(d) < 0.05
      ? t(`Skeletal muscle unchanged over ${span}`, `Cơ xương chưa đổi sau ${span}`)
      : t(`Skeletal muscle ${d <= 0 ? "up" : "down"} ${f(Math.abs(d))} kg over ${span}`, `Cơ xương ${d <= 0 ? "tăng" : "giảm"} ${f(Math.abs(d))} kg sau ${span}`);
  }

  const unit = k === "pbf" ? "%" : "kg";
  const tick = (x: number) => f(x, k === "smmKg" && hi - lo < 3 ? 1 : 0);
  const names: Record<string, [string, string]> = { weightKg: ["Weight", "Cân nặng"], pbf: ["Body fat %", "Mỡ %"], smmKg: ["Muscle", "Cơ xương"] };

  return (
    <GlassCard className="hl-trend" label={title}>
      <CardHead
        serif
        wrap
        title={title}
        actions={
          <Segmented<MetricKey>
            value={k}
            onChange={setMetric}
            label={t("Metric", "Chỉ số")}
            options={avail.map((m) => ({ value: m, label: t(names[m][0], names[m][1]) }))}
          />
        }
      />
      <TrendArea
        values={v}
        dates={dates}
        lo={lo}
        hi={hi}
        grid={grid}
        goal={ref != null ? { value: ref, label: k === "weightKg" ? t(`Goal ${f(ref)} kg`, `Mục tiêu ${f(ref)} kg`) : t(`Limit ${f(ref, 0)}%`, `Ngưỡng ${f(ref, 0)}%`) } : undefined}
        unit={unit}
        fmt={(x) => f(x, 1)}
        tick={tick}
        ariaLabel={title}
      />
    </GlassCard>
  );
}

/* ───────────────────────────── Hiệp mỗi nhóm cơ ───────────────────────────── */

const BASE = ["chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings", "core"] as const;
const SHORT: Record<string, [string, string]> = {
  chest: ["Chest", "Ngực"], back: ["Back", "Lưng"], shoulders: ["Shoulders", "Vai"], biceps: ["Biceps", "Tay trước"],
  triceps: ["Triceps", "Tay sau"], core: ["Core", "Core"], quads: ["Quads", "Đùi trước"], hamstrings: ["Hams", "Đùi sau"], glutes: ["Glutes", "Mông"],
};

export function SetsCard({ workouts, now }: { workouts: Workout[]; now: number }) {
  const { t } = useLanguage();
  const [target] = WEEKLY_SETS_TARGET;
  const sets = setsByMuscle(workouts, new Date(now - 7 * DAY_MS), new Date(now + DAY_MS));
  // 8 nhóm cơ chính như demo; Mông chỉ thêm cột khi 7 ngày qua có tập (bài như Hip Thrust).
  const keys: string[] = [...BASE, ...((sets.get("glutes") ?? 0) > 0 ? ["glutes"] : [])];
  const data = keys.map((m) => ({ m, n: sets.get(m) ?? 0, name: t(SHORT[m][0], SHORT[m][1]) }));
  const total = data.reduce((s, x) => s + x.n, 0);
  const reached = data.filter((x) => x.n >= target).map((x) => x.name);
  const zero = data.filter((x) => x.n === 0).map((x) => x.name);
  const top = Math.max(...data.map((x) => x.n));
  const and = t("and", "và");
  const title =
    total === 0
      ? t("No sets logged in the last 7 days", "7 ngày qua chưa có hiệp nào")
      : reached.length === data.length
        ? t(`Every muscle group reached ${target} sets in 7 days`, `Mọi nhóm cơ đều đủ ${target} hiệp trong 7 ngày qua`)
        : reached.length
          ? t(`Only ${joinList(reached, and)} reached ${target} sets${zero.length ? `, ${joinList(zero, and)} not trained in 7 days` : " in the last 7 days"}`, `Chỉ ${joinList(reached, and)} đủ ${target} hiệp${zero.length ? `, ${joinList(zero, and)} chưa tập 7 ngày qua` : " trong 7 ngày qua"}`)
          : t(`No muscle group reached ${target} sets in the last 7 days`, `Chưa nhóm cơ nào đủ ${target} hiệp trong 7 ngày qua`);
  const max = Math.max(15, Math.ceil(top / 5) * 5);
  const other = MUSCLES.filter((m) => !keys.includes(m.value) && !["cardio", "fullbody"].includes(m.value) && (sets.get(m.value) ?? 0) > 0);

  return (
    <GlassCard className="hl-sets" label={title}>
      <CardHead serif title={title} />
      {total === 0 ? (
        <p className="lh-empty">{t("Log a workout and the sets per muscle group appear here.", "Ghi một buổi tập, số hiệp mỗi nhóm cơ sẽ hiện ở đây.")}</p>
      ) : (
        <>
          <PillBars
            data={data.map((x) => {
              const sp = x.name.split(" ");
              return { key: x.m, x: sp[0], sx: sp.slice(1).join(" ") || undefined, v: x.n, lab: String(x.n), accent: x.n === top && x.n >= target };
            })}
            max={max}
            refLine={{ value: target, label: t(`Goal ${target}`, `Mục tiêu ${target}`) }}
            height={230}
            yTicks={[5, 10, 15].filter((y) => y <= max).concat(max > 15 ? [max] : []).map((y) => ({ value: y, label: String(y) }))}
            ariaLabel={t("Hard sets per muscle group, last 7 days: ", "Hiệp mỗi nhóm cơ 7 ngày qua: ") + data.map((x) => `${x.name} ${x.n}`).join(", ")}
          />
          <p className="hb-note">
            {t(`Dashed line: goal of ${target} hard sets per muscle group per week. Warm-up sets are not counted.`, `Vạch nét đứt: mục tiêu ${target} hiệp nặng mỗi nhóm cơ mỗi tuần. Không tính hiệp khởi động.`)}
            {other.length > 0 && ` ${t("Also trained:", "Còn tập:")} ${other.map((m) => `${t(m.en, m.vi)} ${sets.get(m.value)}`).join(", ")}.`}
          </p>
        </>
      )}
    </GlassCard>
  );
}

/* ───────────────────────────── Buổi tập gần đây ───────────────────────────── */

const TILE = [1, 2, 3, 4];

export function WorkoutsCard({ workouts, now, onLog }: { workouts: Workout[]; now: number; onLog: () => void }) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const weekStart = weekStartOf(new Date(now)).getTime();
  const inRange = (a: number, b: number) => workouts.filter((w) => { const x = new Date(w.startedAt).getTime(); return x >= a && x < b; }).length;
  const thisWeek = inRange(weekStart, now + DAY_MS);
  const lastWeek = inRange(weekStart - 7 * DAY_MS, weekStart);
  const title = workouts.length === 0
    ? t("No workout logged yet", "Chưa ghi buổi tập nào")
    : t(`${thisWeek === 0 ? "No workout yet this week" : `Only ${thisWeek} workout${thisWeek === 1 ? "" : "s"} so far this week`}, ${lastWeek} last week`, `${thisWeek === 0 ? "Tuần này chưa tập" : `Tuần này mới tập ${thisWeek} buổi`}, tuần trước tập ${lastWeek}`);
  const recent = workouts.slice(0, 4);
  const go = () => router.push("/health/workouts");
  const dayLabel = (iso: string) => new Date(iso).toLocaleDateString(language === "vi" ? "vi-VN" : "en-US", { weekday: "long", day: "numeric", month: "numeric" });

  return (
    <GlassCard className="hl-work" onOpen={workouts.length ? go : undefined} label={title}>
      <CardHead
        serif
        wrap
        title={title}
        onOpen={workouts.length ? go : undefined}
        actions={<button type="button" className="c-btn c-btn-secondary c-btn-sm hl-log" onClick={onLog}>{t("Log workout", "Ghi buổi tập")}</button>}
      />
      {recent.length === 0 ? (
        <p className="lh-empty">{t("Nothing here yet — log a first workout or import a Hevy screenshot.", "Chưa có gì — ghi buổi tập đầu tiên hoặc nhập từ ảnh Hevy.")}</p>
      ) : (
        <div className="ov-list hl-list">
          {recent.map((w, i) => {
            const vol = workoutVolume(w);
            const mins = w.durationSec ? Math.round(w.durationSec / 60) : null;
            return (
              <div key={w.id} className="ov-li">
                <span className="c-tile lg" style={{ ["--tc" as string]: `var(--rg-${TILE[i % 4]})` }}><Dumbbell /></span>
                <div className="g">
                  <div className="p">{w.title}</div>
                  <div className="s">{dayLabel(w.startedAt)}{mins ? ` · ${mins} ${t("min", "phút")}` : ""}</div>
                </div>
                <div className="hl-r">
                  {vol > 0 ? `${fmt(vol, 0, language)} kg` : "—"}
                  <small>{t(`${workoutSets(w)} sets`, `${workoutSets(w)} hiệp`)}</small>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </GlassCard>
  );
}

/* ───────────────────────────── Kỷ lục ───────────────────────────── */

const PRIORITY: PrType[] = ["e1rm", "weight", "reps", "duration", "setVolume", "sessionVolume"];

export function PrCard({ workouts, prs, now }: { workouts: Workout[]; prs: SetPr[]; now: number }) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const since = now - 30 * DAY_MS;
  const f = (v: number, d = 1) => fmt(v, d, language);

  const items = prs
    .map((p) => {
      const w = workouts.find((x) => (x.id ?? new Date(x.startedAt).toISOString()) === p.workoutId);
      const ex = w?.exercises[p.exerciseIndex];
      const s = ex?.sets[p.setIndex];
      if (!w || !ex || !s || new Date(w.startedAt).getTime() < since) return null;
      const type = PRIORITY.find((ty) => p.types.includes(ty)) ?? p.types[0];
      const est = e1rm(s.weightKg, s.reps);
      let value: number, text: string, gain: string;
      const before = p.prev[type] ?? 0;
      if (type === "e1rm") { value = est?.value ?? 0; text = `${f(value)} kg`; gain = `▲ +${f(value - before)} kg`; }
      else if (type === "reps") { value = s.reps ?? 0; text = t(`${value} reps`, `${value} lần`); gain = t(`▲ +${Math.round(value - before)} reps`, `▲ +${Math.round(value - before)} lần`); }
      else if (type === "duration") { value = s.durationSec ?? 0; text = fmtDuration(value); gain = `▲ +${fmtDuration(Math.max(0, value - before))}`; }
      else if (type === "weight") { value = s.weightKg ?? 0; text = `${f(value)} kg`; gain = `▲ +${f(value - before)} kg`; }
      else { value = type === "setVolume" ? (s.weightKg ?? 0) * (s.reps ?? 0) : value_session(ex.sets); text = `${f(value, 0)} kg`; gain = `▲ +${f(value - before, 0)} kg`; }
      return { p, w, ex, s, type, value, text, gain, est };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  // Một dòng cho MỖI BÀI (tên tiếng Anh nguyên văn): lấy kỷ lục ưu tiên cao nhất (1RM trước), cùng loại thì mới nhất.
  const byEx = new Map<string, (typeof items)[number]>();
  for (const x of items) {
    const key = exerciseKey(x.ex.name);
    const cur = byEx.get(key);
    const better = !cur || PRIORITY.indexOf(x.type) < PRIORITY.indexOf(cur.type) || (x.type === cur.type && x.w.startedAt > cur.w.startedAt);
    if (better) byEx.set(key, x);
  }
  const rows = [...byEx.values()].sort((a, b) => b.w.startedAt.localeCompare(a.w.startedAt));

  const best = rows.find((x) => x.type === "e1rm") ?? rows[0];
  const title = !best
    ? t("No new records in the last 30 days", "30 ngày qua chưa có kỷ lục mới")
    : t(`${rows.length} new record${rows.length === 1 ? "" : "s"} in 30 days, ${best.ex.name} hit ${best.type === "e1rm" ? "1RM " : ""}${best.text}`, `${rows.length} kỷ lục mới trong 30 ngày, ${best.ex.name} chạm ${best.type === "e1rm" ? "1RM " : ""}${best.text}`);
  const go = () => router.push("/health/workouts");

  return (
    <GlassCard className="hl-pr" onOpen={go} label={title}>
      <CardHead
        serif
        title={title}
        onOpen={go}
        subtitle={t("Beats every earlier session of the same exercise. Exercise names stay in English so a record is not split in two.", "Vượt mọi buổi trước của cùng bài tập. Tên bài giữ nguyên tiếng Anh để kỷ lục không bị tách đôi")}
      />
      {rows.length === 0 ? (
        <p className="lh-empty">{t("Beat your best on any exercise and it shows up here.", "Phá mức tốt nhất của một bài là nó hiện ở đây.")}</p>
      ) : (
        <>
          <div className="ov-list hl-list">
            {rows.slice(0, 6).map((x, i) => {
              const m = muscleLabel(x.ex.muscleGroup);
              const approx = x.type === "e1rm" && x.est && !x.est.reliable;
              return (
                <div key={`${x.p.workoutId}-${x.p.exerciseIndex}-${x.p.setIndex}`} className="ov-li">
                  <span className="c-tile lg" style={{ ["--tc" as string]: `var(--rg-${TILE[i % 4]})` }}><Trophy /></span>
                  <div className="g">
                    <div className="p">{x.ex.name}</div>
                    <div className="s">{[m ? t(m.en, m.vi) : null, x.ex.kind === "bodyweight" && !x.s.weightKg ? t("bodyweight", "thể trọng") : fmtSet(x.s, x.ex.kind, language), dm(x.w.startedAt)].filter(Boolean).join(" · ")}{approx ? ` · ${t("estimate", "ước lượng")}` : ""}</div>
                  </div>
                  <span className="ov-pill hl-ty">{t(PR_LABELS[x.type].en, PR_LABELS[x.type].vi)}</span>
                  <div className="hl-r">{x.text}<small className="good">{x.gain}</small></div>
                </div>
              );
            })}
          </div>
          <p className="hb-note">{t("1RM is estimated with Epley: kg × (1 + reps / 30), the same as Hevy. Above 12 reps it is only an estimate.", "1RM ước tính theo Epley: kg × (1 + số lần / 30), khớp với Hevy. Trên 12 lần chỉ là ước lượng.")}</p>
        </>
      )}
    </GlassCard>
  );
}

/** Khối lượng cả bài (các hiệp làm việc) — chỉ để hiện giá trị "Khối lượng buổi" của kỷ lục. */
function value_session(sets: Workout["exercises"][number]["sets"]) {
  return sets.filter((s) => !s.warmup).reduce((sum, s) => sum + (s.weightKg && s.reps ? s.weightKg * s.reps : 0), 0);
}

