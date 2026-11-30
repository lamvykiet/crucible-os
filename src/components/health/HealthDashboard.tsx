"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { VIZ } from "@/lib/viz";
import { StatTile } from "@/components/charts/ChartCard";
import { CardHead, GlassCard } from "@/components/charts/GlassCard";
import {
  METRICS, bmiClass, bpCategory, computeRecords, daysBetween, fatToLose, fmt, fmtSigned,
  readMetric, toneVar, weeklyRatePct,
  type MetricKey, type Tone,
} from "@/lib/health";
import { useHealth } from "@/components/health/HealthContext";
import HealthShell from "@/components/health/HealthShell";
import MeasurementModal from "@/components/health/MeasurementModal";
import WorkoutModal, { newWorkoutDraft } from "@/components/health/WorkoutModal";
import { StatusChip } from "@/components/health/parts";
import { HealthHero, PrCard, SetsCard, TrendCard, WorkoutsCard } from "@/components/health/HealthCards";
import { fmtDate, type Measurement, type WorkoutDraft } from "@/components/health/types";

/** Chỉ số được soi để đưa vào mục "Cần chú ý". Cân nặng/điểm đã có chỗ riêng. */
const WATCH: MetricKey[] = [
  "pbf", "fatMassKg", "visceralFat", "whr", "heartRate", "smmKg", "leanMassKg", "smi",
  "musclePct", "proteinPct", "proteinKg", "mineralKg", "waterPct", "waterL",
];

const TONE_RANK: Record<Tone, number> = { bad: 0, warn: 1, neutral: 2, good: 3 };

/**
 * Tổng quan sức khoẻ của MỘT người (view `suckhoe` của demo Apple Glass): khối đặc
 * lần đo gần nhất, xu hướng, hiệp mỗi nhóm cơ 7 ngày, buổi tập gần đây, kỷ lục mới.
 * Phía dưới giữ "Cần chú ý" (chỉ số ngoài ngưỡng) và mục tiêu cân nặng của bản cũ.
 *
 * Số liệu THẬT từ `HealthContext` (`api/health/measurements`, `api/health/workouts`,
 * `api/health/profiles`); kỷ lục/1RM/hiệp mỗi nhóm cơ/sai số chỉ tính ở `src/lib/health.ts`.
 * Chưa có số nào thì khối đó nói rõ việc cần làm, không bịa.
 */
export default function HealthDashboard() {
  const { t } = useLanguage();
  const { profile, measurements, workouts, reloadData } = useHealth();
  const [measureModal, setMeasureModal] = useState(false);
  const [workoutDraft, setWorkoutDraft] = useState<WorkoutDraft | null>(null);
  // Mốc "bây giờ" cố định cho một lần mở trang — tính tuần này / 7 ngày qua.
  const [now] = useState(() => Date.now());

  const list = useMemo(() => measurements ?? [], [measurements]);
  const latest = list[list.length - 1] ?? null;
  const prev = list[list.length - 2] ?? null;
  const first = list[0] ?? null;
  const sex = profile?.sex ?? "male";
  const ws = useMemo(() => workouts ?? [], [workouts]);
  const records = useMemo(() => computeRecords(ws), [ws]);

  const loading = measurements === null || workouts === null;
  const openWorkout = () => setWorkoutDraft(newWorkoutDraft());

  return (
    <HealthShell datePill>
      {loading ? (
        <div className="c-card h-40 grid place-content-center text-[var(--color-text-muted)]">
          <Loader2 size={20} className="animate-spin" />
        </div>
      ) : (
        <>
          <div className="hl-grid">
            <HealthHero name={profile?.name ?? ""} latest={latest} prev={prev} now={now} onImport={() => setMeasureModal(true)} />
            <TrendCard list={list} target={profile?.targetWeightKg ?? latest?.targetWeightKg ?? null} sex={sex} />
            {ws.length > 0 && <SetsCard workouts={ws} now={now} />}
            <WorkoutsCard workouts={ws} now={now} onLog={openWorkout} />
            {ws.length > 0 && <PrCard workouts={ws} prs={records.prs} now={now} />}
          </div>

          {latest && (
            <div className="hl-more">
              <AttentionCard latest={latest} sex={sex} />
              <GoalCard latest={latest} first={first} list={list} />
              <p className="hb-note">
                {t(
                  "For reference only — device readings are estimates and do not replace a medical diagnosis.",
                  "Chỉ để tham khảo — số của máy đo là ước lượng, không thay cho chẩn đoán y khoa."
                )}{" "}
                <Link href="/health/body" className="underline">
                  {t("All measurements", "Xem mọi lần đo")}
                </Link>
              </p>
            </div>
          )}
        </>
      )}

      {measureModal && profile && (
        <MeasurementModal
          measurement={null}
          startWithImport
          onClose={() => setMeasureModal(false)}
          onSaved={() => {
            setMeasureModal(false);
            reloadData();
          }}
        />
      )}
      {workoutDraft && (
        <WorkoutModal
          draft={workoutDraft}
          onClose={() => setWorkoutDraft(null)}
          onSaved={() => {
            setWorkoutDraft(null);
            reloadData();
          }}
        />
      )}
    </HealthShell>
  );
}

// ---------------------------------------------------------------------------

/** Chỉ số nằm ngoài ngưỡng ở lần đo mới nhất, xấu nhất trước. */
function AttentionCard({ latest, sex }: { latest: Measurement; sex: "male" | "female" }) {
  const { t, language } = useLanguage();

  type Flag = { key: string; en: string; vi: string; value: string; range: string | null; tone: Tone; label: { en: string; vi: string } };
  const flags: Flag[] = [];

  if (latest.systolic && latest.diastolic) {
    const bp = bpCategory(latest.systolic, latest.diastolic);
    if (bp.tone !== "good") {
      flags.push({
        key: "bp", en: "Blood pressure", vi: "Huyết áp",
        value: `${latest.systolic}/${latest.diastolic} mmHg`, range: "< 120/80", tone: bp.tone, label: bp,
      });
    }
  }
  if (latest.bmi != null) {
    const c = bmiClass(latest.bmi);
    if (c.tone !== "good") {
      flags.push({ key: "bmi", en: "BMI", vi: "BMI", value: fmt(latest.bmi, 1, language), range: `${fmt(18.5, 1, language)}–${fmt(22.9, 1, language)}`, tone: c.tone, label: c });
    }
  }
  for (const k of WATCH) {
    const r = readMetric(k, latest[k], sex, latest.ranges);
    if (!r || !r.label || (r.tone !== "bad" && r.tone !== "warn")) continue;
    const def = METRICS[k];
    flags.push({
      key: k, en: def.en, vi: def.vi,
      value: `${fmt(r.value, def.digits, language)}${def.unit ? ` ${def.unit}` : ""}`,
      range: r.range ? `${fmt(r.range[0], def.digits, language)}–${fmt(r.range[1], def.digits, language)}` : null,
      tone: r.tone, label: r.label,
    });
  }
  if (latest.bmr != null && latest.bmrLow != null && latest.bmr < latest.bmrLow) {
    flags.push({
      key: "bmr", en: "Basal metabolic rate", vi: "Trao đổi chất cơ bản",
      value: `${latest.bmr} kcal`, range: `${latest.bmrLow}–${latest.bmrHigh ?? "?"}`, tone: "warn",
      label: { en: "Below range", vi: "Dưới khuyến nghị" },
    });
  }
  flags.sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone]);

  const bad = flags.filter((f) => f.tone === "bad").length;
  const title = !flags.length
    ? t("Every measured marker is within its normal range", "Mọi chỉ số đo được đều trong ngưỡng bình thường")
    : bad
      ? t(`${flags.length} markers need attention — ${bad} clearly out of range`, `${flags.length} chỉ số cần chú ý — ${bad} chỉ số vượt ngưỡng rõ`)
      : t(`${flags.length} markers slightly out of range`, `${flags.length} chỉ số lệch nhẹ khỏi ngưỡng`);

  const highBp = latest.systolic && latest.diastolic && bpCategory(latest.systolic, latest.diastolic).tone === "bad";

  return (
    <GlassCard className="hl-attn" label={title}>
      <CardHead
        serif
        title={title}
        subtitle={t(`From the measurement on ${fmtDate(latest.measuredAt)}`, `Theo lần đo ngày ${fmtDate(latest.measuredAt)}`)}
      />
      {flags.length > 0 && (
        <div className="hl-flags">
          {flags.map((f) => (
            <div key={f.key} className="fl">
              <div className="nm">
                <span>{t(f.en, f.vi)}</span>
                {f.range && (
                  <small>
                    {t("normal", "bình thường")} {f.range}
                  </small>
                )}
              </div>
              <span className="v" style={{ color: toneVar(f.tone) }}>
                {f.value}
              </span>
              <span className="chip">
                <StatusChip tone={f.tone} label={t(f.label.en, f.label.vi)} />
              </span>
            </div>
          ))}
        </div>
      )}
      {highBp && (
        <p className="hb-note" style={{ color: toneVar("bad") }}>
          {t("Blood pressure this high is worth discussing with a doctor.", "Huyết áp ở mức này nên hỏi ý kiến bác sĩ.")}
        </p>
      )}
      <p className="hb-note">
        {t(
          "Ranges printed on the report come first; otherwise published standards. BMI uses Asian cut-offs (overweight from 23). Blood pressure: AHA 2017 — Vietnamese/ESC guidelines diagnose hypertension from 140/90; one kiosk reading is not a diagnosis, re-check at rest several times.",
          "Ưu tiên ngưỡng in trên phiếu; không có thì theo chuẩn công bố. BMI theo chuẩn châu Á (thừa cân từ 23). Huyết áp theo AHA 2017 — hướng dẫn Việt Nam/ESC chẩn đoán tăng huyết áp từ 140/90; một lần đo ở trạm chưa phải chẩn đoán, nên đo lại vài lần lúc nghỉ."
        )}
      </p>
    </GlassCard>
  );
}

/** Còn bao xa tới cân nặng mục tiêu, và nhịp hiện tại có đúng hướng không. */
function GoalCard({
  latest,
  first,
  list,
}: {
  latest: Measurement;
  first: Measurement | null;
  list: Measurement[];
}) {
  const { t, language } = useLanguage();
  const { profile } = useHealth();
  const sex = profile?.sex ?? "male";
  const target = profile?.targetWeightKg ?? latest.targetWeightKg;
  const weight = latest.weightKg;

  if (target == null || weight == null) {
    return (
      <section className="c-card flex flex-col gap-2">
        <p className="c-h5">{t("No weight goal yet", "Chưa đặt cân nặng mục tiêu")}</p>
        <p className="c-card-body">
          {t("Set one with the pencil next to the name.", "Đặt bằng nút bút chì cạnh tên người.")}
        </p>
      </section>
    );
  }

  const remaining = weight - target;
  const losing = remaining > 0;
  const absRem = Math.abs(remaining);
  // Nhịp an toàn 0,5–1 % cân nặng mỗi tuần (giữ được cơ khi giảm).
  const fastWeeks = Math.ceil(absRem / (weight * 0.01));
  const slowWeeks = Math.ceil(absRem / (weight * 0.005));
  const fat = latest.pbf != null ? fatToLose(weight, latest.pbf, sex) : null;

  // Tốc độ thật: lần đo mới nhất so với lần gần nhất cách nó ít nhất 7 ngày.
  const base = [...list].reverse().find((m) => daysBetween(m.measuredAt, latest.measuredAt) >= 7) ?? null;
  const rate = base ? weeklyRatePct(base, latest) : null;
  let rateNote: { tone: Tone; en: string; vi: string } | null = null;
  if (rate !== null) {
    const r = `${fmtSigned(rate, 2, "en")}%`;
    const rv = `${fmtSigned(rate, 2, "vi")}%`;
    if (losing && rate > 0.05)
      rateNote = { tone: "bad", en: `Gaining ${r}/week — opposite to the goal`, vi: `Đang tăng ${rv}/tuần — ngược hướng mục tiêu` };
    else if (losing && rate < -1)
      rateNote = { tone: "warn", en: `Losing ${r}/week — faster than 1% risks muscle`, vi: `Đang giảm ${rv}/tuần — nhanh hơn 1% dễ mất cơ` };
    else if (losing && rate <= -0.5)
      rateNote = { tone: "good", en: `Losing ${r}/week — in the 0.5–1% sweet spot`, vi: `Đang giảm ${rv}/tuần — đúng nhịp 0,5–1%` };
    else if (losing)
      rateNote = { tone: "neutral", en: `${r}/week — slower than 0.5%`, vi: `${rv}/tuần — chậm hơn mức 0,5%` };
    else rateNote = { tone: "neutral", en: `${r}/week`, vi: `${rv}/tuần` };
  }

  const start = first?.weightKg ?? weight;
  const progress = start === target ? 1 : Math.max(0, Math.min(1, (start - weight) / (start - target)));

  const title =
    absRem < 0.5
      ? t(`At the ${fmt(target, 1, "en")} kg goal`, `Đã chạm mục tiêu ${fmt(target, 1, "vi")} kg`)
      : t(
          `${fmt(absRem, 1, "en")} kg to the ${fmt(target, 1, "en")} kg goal — about ${fastWeeks}–${slowWeeks} weeks at a safe pace`,
          `Còn ${fmt(absRem, 1, "vi")} kg tới mục tiêu ${fmt(target, 1, "vi")} kg — khoảng ${fastWeeks}–${slowWeeks} tuần ở nhịp an toàn`
        );

  return (
    <GlassCard className="hl-attn hl-goal" label={title}>
      <CardHead
        serif
        title={title}
        subtitle={t(
          `${profile?.targetWeightKg ? "Your goal" : "Goal suggested by the device"} · safe pace 0.5–1% of body weight per week`,
          `${profile?.targetWeightKg ? "Mục tiêu tự đặt" : "Mục tiêu máy đo gợi ý"} · nhịp an toàn 0,5–1% cân nặng mỗi tuần`
        )}
      />
      <div className="flex flex-col gap-2">
        <div className="relative h-2 rounded-full bg-[var(--color-surface-2)]" aria-hidden>
          <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${progress * 100}%`, background: VIZ.accent }} />
        </div>
        <div className="grid grid-cols-3 text-[13px] text-[var(--color-text-muted)] tabular-nums [&>span:nth-child(2)]:text-center [&>span:nth-child(3)]:text-right gap-x-2">
          <span>
            {t("start", "bắt đầu")} {fmt(start, 1, language)} kg
          </span>
          <span>
            {t("now", "hiện tại")} {fmt(weight, 1, language)} kg
          </span>
          <span>
            {t("goal", "mục tiêu")} {fmt(target, 1, language)} kg
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {fat !== null && losing && (
          <StatTile
            label={t("Fat to lose (keeping lean mass)", "Mỡ cần giảm (giữ nguyên nạc)")}
            value={`${fmt(fat, 1, language)} kg`}
            note={t(`to reach ${sex === "female" ? 23 : 15}% body fat`, `để mỡ về ${sex === "female" ? 23 : 15}%`)}
          />
        )}
        {latest.maintenanceKcal != null && (
          <StatTile
            label={t("Maintenance calories", "Calo duy trì")}
            value={`${fmt(latest.maintenanceKcal, 0, language)} kcal`}
            note={t("device estimate", "máy đo ước tính")}
          />
        )}
        {rateNote && (
          <StatTile
            label={t("Current pace", "Nhịp hiện tại")}
            value={<span style={{ color: toneVar(rateNote.tone) }}>{t(rateNote.en, rateNote.vi).split(" — ")[0]}</span>}
            note={t(rateNote.en, rateNote.vi).split(" — ")[1]}
          />
        )}
      </div>
    </GlassCard>
  );
}
