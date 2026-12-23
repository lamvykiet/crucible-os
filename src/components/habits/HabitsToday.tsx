"use client";

import { useCallback, useEffect, useMemo, useState, type MouseEvent } from "react";
import {
  AlertCircle, CalendarDays, Check, ChevronLeft, ChevronRight, Flame, Loader2, Moon, Plus, RotateCcw, Zap,
} from "lucide-react";
import { GlassCard } from "@/components/charts/GlassCard";
import { en } from "@/lib/plural";
import { useLanguage } from "@/lib/LanguageContext";
import { Spring } from "@/lib/spring";
import {
  GROUPS, PERIODS, UNITS, WEEKDAY_LABELS, addDays, dayKey, elapsedParts, weekDays,
} from "@/lib/habits";
import { HabitGlyph } from "@/components/habits/icons";
import HabitFormModal from "@/components/habits/HabitFormModal";
import HabitDetailSheet from "@/components/habits/HabitDetailSheet";
import HabitHeat, { heatStart } from "@/components/habits/HabitHeat";
import HabitRates from "@/components/habits/HabitRates";
import TodoSection from "@/components/habits/TodoSection";
import { AUTO_SHORT, dayFractions, rgOf, streakUnit, type DayFrac } from "@/components/habits/habitUi";
import type { HabitRow, ReportHabit, TodayResponse } from "@/components/habits/types";

/** Đồng hồ đã nhịn được của thói quen "bỏ", chạy từng giây. */
function QuitClock({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const { days, hours, minutes, seconds } = elapsedParts(since, new Date(now));
  return (
    <>
      {days > 0 && `${days}d `}
      {String(hours).padStart(2, "0")}:{String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
    </>
  );
}

/** Nảy lò xo khi bấm ô check (demo `kick`): co về 0,78 rồi bật lại, trả `transform` về rỗng. */
function kick(el: HTMLElement, from = 0.78) {
  const s = new Spring(from, { z: 0.5, r: 0.36 }, (v) => { el.style.transform = `scale(${v.toFixed(3)})`; }, 0.002);
  s.to(1, { done: () => { el.style.transform = ""; } });
}

interface RowProps {
  habit: HabitRow;
  date: string;
  today: string;
  editable: boolean;
  busy: boolean;
  onLog: (habit: HabitRow, body: Record<string, unknown>, el: HTMLElement) => void;
  onOpen: (habit: HabitRow) => void;
}

/** Một dòng thói quen: ô icon, tên, dòng phụ, chuỗi, và đúng một ô hành động 48px. */
function Row({ habit, date, today, editable, busy, onLog, onOpen }: RowProps) {
  const { t } = useLanguage();
  const unit = UNITS.find((u) => u.value === habit.unit);
  const unitTxt = t(unit?.en ?? "", unit?.vi ?? "");
  const per = PERIODS.find((p) => p.value === habit.period);
  const auto = habit.autoSource !== "manual";
  const quit = habit.kind === "quit";
  const isCheckbox = habit.target === 1 && habit.step === 1;
  const isToday = date === today;
  const su = streakUnit(habit.period);
  const risk = !quit && habit.period === "day" && habit.streak >= 3 && !habit.done && habit.scheduled && !habit.skipped && isToday;
  const num = (n: number) => n.toLocaleString("vi-VN");

  const daysLeft = habit.period === "week" ? Math.max(0, 6 - (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) : 0;
  const offDays = (habit.weekdays ?? []).map((d) => t(WEEKDAY_LABELS[d].en, WEEKDAY_LABELS[d].vi)).join(" · ");
  const periodTail = habit.period === "week" ? t(" this week", " tuần này") : habit.period === "month" ? t(" this month", " tháng này") : "";

  let sub: string;
  if (quit) sub = t("Time held off", "Đã nhịn được");
  else if (habit.skipped) sub = t("Rest day · the streak is kept", "Ngày nghỉ · chuỗi vẫn được giữ");
  else if (!habit.scheduled)
    sub = `${isToday ? t("Off the schedule today", "Ngoài lịch hôm nay") : t("Off the schedule that day", "Ngoài lịch ngày này")}${offDays ? ` (${offDays})` : ""}${habit.period !== "day" ? ` · ${num(habit.periodAmount)} / ${num(habit.target)} ${unitTxt}${periodTail}` : ""}`;
  else if (habit.period === "week")
    sub = t(`${num(habit.periodAmount)} / ${num(habit.target)} ${unitTxt} this week · ${en(daysLeft, "day")} left`, `${num(habit.periodAmount)} / ${num(habit.target)} ${unitTxt} tuần này · còn ${daysLeft} ngày`);
  else sub = `${num(habit.periodAmount)} / ${num(habit.target)} ${unitTxt} · ${t(per?.en ?? "", per?.vi ?? "")}`;

  const pct = Math.min(100, Math.round((habit.periodAmount / habit.target) * 100));
  const showBar = !quit && !habit.skipped && habit.scheduled && habit.target > 1;

  const src = AUTO_SHORT[habit.autoSource];
  const press = (e: MouseEvent<HTMLButtonElement>) => {
    if (!editable || busy) return;
    if (quit) return onOpen(habit);
    if (habit.done) return onLog(habit, { amount: 0 }, e.currentTarget);
    onLog(habit, isCheckbox ? { toggle: true } : { increment: habit.step }, e.currentTarget);
  };

  let action: React.ReactNode;
  if (quit) {
    action = (
      <button type="button" className="hck" onClick={() => onOpen(habit)} aria-label={t(`Reset the clock: ${habit.name}`, `Đặt lại đồng hồ: ${habit.name}`)}>
        <RotateCcw />
      </button>
    );
  } else if (habit.skipped) {
    action = <span className="hck off" role="img" aria-label={t("Rest day", "Ngày nghỉ")}><Moon /></span>;
  } else if (!habit.scheduled) {
    action = <span className="hck off" role="img" aria-label={t("Off the schedule", "Ngoài lịch")}><CalendarDays /></span>;
  } else if (auto) {
    action = (
      <span className={`hck auto ${habit.done ? "done" : ""}`} role="img" aria-label={t(`${habit.name}: counted automatically from ${src?.en ?? "its source"}, no need to tap`, `${habit.name}: tự đếm từ ${src?.vi ?? "nguồn của nó"}, không cần bấm`)}>
        <Zap />
      </span>
    );
  } else {
    action = (
      <button
        type="button"
        className={`hck ${habit.done ? "done" : ""}`}
        data-hb={habit.id}
        disabled={!editable || busy}
        onClick={press}
        aria-label={habit.done ? t(`Clear today: ${habit.name}`, `Xoá kết quả: ${habit.name}`) : t(`Add progress: ${habit.name}`, `Cộng tiến độ: ${habit.name}`)}
      >
        {busy ? <Loader2 className="animate-spin" /> : habit.done || isCheckbox ? <Check /> : <Plus />}
      </button>
    );
  }

  return (
    <div className={`hr ${habit.skipped || !habit.scheduled ? "dim" : ""}`}>
      <button type="button" className="hr-main" onClick={() => onOpen(habit)} aria-label={t(`Open ${habit.name}`, `Mở ${habit.name}`)}>
        <span className="c-tile hr-tile" style={{ ["--tc" as string]: `var(--rg-${rgOf(habit.color)})`, ["--ti" as string]: `var(--ri-${rgOf(habit.color)})` }}>
          <HabitGlyph icon={habit.icon} group={habit.group} size={20} />
        </span>
        <span className="hr-txt">
          <span className="hn"><b>{habit.name}</b>{auto && !quit && <span className="c-pill hb-auto"><Zap />{t("Auto", "Tự đếm")}</span>}</span>
          <span className="hs">{quit && habit.quitSince ? <><QuitClock since={habit.quitSince} /> · {sub}</> : sub}</span>
          {showBar && <span className="hbar"><i style={{ width: `${pct}%` }} /></span>}
        </span>
      </button>
      <div className="hx">
        {!quit && habit.streak > 0 && (
          <span className={`strk ${risk ? "risk" : ""}`} role="img" aria-label={t(`Streak ${habit.streak} ${su.en === "d" ? "days" : su.en === "wk" ? "weeks" : "months"}${risk ? ", about to break today" : ""}`, `Chuỗi ${habit.streak} ${su.vi}${risk ? ", sắp đứt hôm nay" : ""}`)}>
            <Flame />{habit.streak}<small>{t(su.en === "d" ? "days" : su.en === "wk" ? "wk" : "mo", su.vi)}</small>
          </span>
        )}
        {action}
      </div>
    </div>
  );
}

/**
 * Trang Thói quen — GỘP "Hôm nay" và báo cáo (view `thoiquen` của demo Apple Glass).
 *
 * Cột trái: khối đặc "Hôm nay" (n/m xong, câu kết luận, dải 7 ngày, nút nhanh) rồi
 * tỷ lệ 30 ngày. Cột phải: danh sách theo nhóm rồi bản đồ nhiệt 14 tuần. Hẹp hơn
 * 1024px xếp một cột: khối đặc, danh sách, việc cần làm, bản đồ nhiệt, tỷ lệ.
 *
 * Số liệu THẬT, mỗi khối một nguồn (không tính lại chuỗi ở đây):
 *   khối đặc + danh sách → `api/habits?date=` (chuỗi, tiến độ, n/m — `lib/habits.ts`)
 *   dải 7 ngày + bản đồ nhiệt → `api/habits/reports?range=last&n=~100` (ô lưới mỗi ngày)
 *   tỷ lệ 30 ngày → `api/habits/reports?range=last&n=30` (`completionRate`)
 * Ngày trong tương lai xem được nhưng không ghi được — ghi trước một việc chưa xảy
 * ra là tự làm hỏng số liệu của chính mình. Các màn Lịch tuần, Nhật ký, Bấm giờ và
 * Báo cáo đầy đủ (tuần/tháng/năm) vẫn là tab con riêng.
 */
export default function HabitsToday() {
  const { t, language } = useLanguage();

  const [date, setDate] = useState(() => dayKey());
  const [data, setData] = useState<TodayResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formFor, setFormFor] = useState<HabitRow | null | undefined>(undefined);
  const [sheetFor, setSheetFor] = useState<HabitRow | null>(null);
  const [heat, setHeat] = useState<{ days: string[]; habits: ReportHabit[] } | null>(null);
  const [rate, setRate] = useState<ReportHabit[] | null>(null);
  const todayNow = useMemo(() => dayKey(), []);

  const load = useCallback(() => {
    return fetch(`/api/habits?date=${date}`)
      .then((r) => r.json())
      .then((json: TodayResponse) => {
        if (!json?.success) throw new Error(json?.error || "Không tải được");
        setData(json);
        setError(null);
      })
      .catch((e) => setError(e.message));
  }, [date]);

  /** Lưới báo cáo cho dải 7 ngày, bản đồ nhiệt và tỷ lệ 30 ngày. Lỗi thì các khối đó ẩn, trang vẫn dùng được. */
  const loadReports = useCallback(() => {
    const start = heatStart(todayNow);
    const n = Math.round((new Date(`${todayNow}T00:00:00Z`).getTime() - new Date(`${start}T00:00:00Z`).getTime()) / 86_400_000) + 1;
    const get = (q: string) => fetch(`/api/habits/reports?range=last&${q}`).then((r) => r.json());
    get(`n=${n}`).then((j) => { if (j?.success) setHeat({ days: j.days, habits: j.habits }); }).catch(() => {});
    get("n=30").then((j) => { if (j?.success) setRate(j.habits); }).catch(() => {});
  }, [todayNow]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadReports(); }, [loadReports]);

  const today = data?.today ?? todayNow;
  const editable = date <= today;
  // Dữ liệu của ngày khác đang hiện = vẫn đang tải ngày này.
  const loading = data === null || data.date !== date;

  const log = async (habit: HabitRow, body: Record<string, unknown>, el: HTMLElement) => {
    kick(el);
    setBusyId(habit.id);
    // Cập nhật lạc quan để nút phản hồi tức thì; con số thật vẫn do máy chủ chốt.
    setData((d) =>
      d
        ? { ...d, habits: d.habits.map((h) => (h.id === habit.id ? { ...h, amount: typeof body.increment === "number" ? h.amount + body.increment : h.amount } : h)) }
        : d
    );
    let saved = false;
    try {
      const res = await fetch("/api/habits/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ habitId: habit.id, date, ...body }),
      });
      saved = res.ok && (await res.json())?.success !== false;
    } catch {
      saved = false;
    }
    setBusyId(null);
    // Tải lại để con số lạc quan quay về đúng thứ máy chủ có, rồi nói rõ là chưa lưu.
    // Bản cũ nuốt lỗi: số tự tụt lại mà không có lời nào.
    await load();
    if (!saved) {
      setError(t(`"${habit.name}" may not have been saved. Check the number shown, then tap again if it is wrong.`, `Có thể chưa lưu được "${habit.name}". Xem lại con số đang hiện, sai thì bấm lại.`));
    }
    loadReports();
  };

  const habits = useMemo(() => data?.habits ?? [], [data]);
  const build = habits.filter((h) => h.kind === "build");
  const quit = habits.filter((h) => h.kind === "quit");
  const isToday = date === today;
  const done = data?.doneCount ?? 0;
  const due = data?.dueCount ?? 0;
  const left = due - done;
  const atRisk = build.filter((h) => h.period === "day" && h.streak >= 3 && !h.done && h.scheduled && !h.skipped && isToday);
  const best = build.filter((h) => h.period === "day").reduce<HabitRow | null>((m, h) => (h.streak > (m?.streak ?? 0) ? h : m), null);
  const meta = useMemo(() => new Map(habits.map((h) => [h.id, h])), [habits]);
  const fracs = useMemo(() => (heat ? dayFractions(heat.days, heat.habits) : new Map<string, DayFrac>()), [heat]);

  const dateLabel = new Date(`${date}T12:00:00Z`).toLocaleDateString(language === "vi" ? "vi-VN" : "en-US", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const strip = weekDays(date);

  // Câu kết luận của khối đặc — đúng cả khi ngày nghỉ hay xem ngày khác.
  let lede = "";
  if (!loading) {
    if (date > today) lede = t("Not here yet — you can look, but not log.", "Ngày chưa tới — xem được, chưa ghi được.");
    else if (due === 0) lede = isToday ? t("A rest day, nothing is scheduled", "Hôm nay được nghỉ, không có thói quen nào tới lịch") : t("Nothing was scheduled that day", "Ngày này không có thói quen nào tới lịch");
    else if (isToday) lede = left > 0 ? t(`${en(left, "habit")} left today${atRisk.length ? `, ${en(atRisk.length, "streak")} at risk` : ""}`, `Còn ${left} thói quen hôm nay${atRisk.length ? `, ${atRisk.length} chuỗi sắp đứt` : ""}`) : t(`All ${due} habits done today`, `Xong cả ${due} thói quen hôm nay`);
    else lede = left > 0 ? t(`${en(left, "habit")} not done that day`, `Ngày này còn ${left} thói quen chưa xong`) : t(`All ${due} habits were done that day`, `Ngày này xong cả ${due} thói quen`);
  }

  // Nút nhanh: thói quen tự bấm, chưa xong, chuỗi dài nhất — chỉ khi được phép ghi.
  const quick = !editable || !isToday ? null : build.filter((h) => h.scheduled && !h.skipped && !h.done && h.autoSource === "manual").sort((a, b) => b.streak - a.streak)[0] ?? null;
  const quickLabel = quick
    ? quick.step > 1 || quick.target > 1
      ? `${quick.name} +${quick.step} ${t(UNITS.find((u) => u.value === quick.unit)?.en ?? "", UNITS.find((u) => u.value === quick.unit)?.vi ?? "")}`
      : t(`Mark ${quick.name}`, `Đánh dấu ${quick.name}`)
    : "";
  const quickGo = (e: MouseEvent<HTMLButtonElement>) => {
    if (!quick || busyId) return;
    log(quick, quick.target === 1 && quick.step === 1 ? { toggle: true } : { increment: quick.step }, e.currentTarget);
  };

  const noteLine = atRisk.length
    ? `${t("Streaks at risk", "Chuỗi sắp đứt")}: ${atRisk.map((h) => h.name).join(", ")}`
    : best && best.streak > 1
      ? t(`Longest streak: ${best.name}, ${best.streak} days`, `Chuỗi dài nhất: ${best.name}, ${best.streak} ngày`)
      : "";

  const rows = (list: HabitRow[]) =>
    list.map((habit) => (
      <Row key={habit.id} habit={habit} date={date} today={today} editable={editable} busy={busyId === habit.id} onLog={log} onOpen={setSheetFor} />
    ));

  const empty = !loading && habits.length === 0;

  return (
    <div className="hb-page pb-28">
      <div className="fin-pghd">
        <p className="fin-sub">{dateLabel}</p>
        <button type="button" onClick={() => setFormFor(null)} className="c-btn c-btn-secondary" aria-label={t("New habit", "Thói quen mới")}>
          <Plus size={16} />
          <span className="c-tl">{t("New habit", "Thói quen mới")}</span>
        </button>
      </div>

      {error && (
        <div className="c-alert c-alert-error" style={{ marginBottom: 16 }}>
          <AlertCircle size={16} className="icon" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="c-card h-40 grid place-content-center text-[var(--color-text-muted)]">
          <Loader2 size={20} className="animate-spin" />
        </div>
      ) : empty ? (
        // Việc cần làm không phụ thuộc thói quen: chưa có thói quen nào vẫn
        // phải thấy danh sách việc, nếu không việc đã ghi biến mất không lời.
        <div className="space-y-4">
          <GlassCard className="hb-empty">
            <h3 className="c-serif hb-h">{t("No habits yet", "Chưa có thói quen nào")}</h3>
            <p className="hb-sub">{t("Start with one, small enough that a bad day cannot break it.", "Bắt đầu bằng đúng một thói quen, nhỏ tới mức một ngày tệ cũng không phá được.")}</p>
            <div><button type="button" onClick={() => setFormFor(null)} className="c-btn c-btn-primary c-btn-lg"><Plus size={16} />{t("Create the first one", "Tạo thói quen đầu tiên")}</button></div>
          </GlassCard>
          <TodoSection date={date} />
        </div>
      ) : (
        <div className={`hb-grid ${loading ? "busy" : ""}`}>
          <div className="hb-col">
            {/* Khối màu đặc duy nhất của trang */}
            <GlassCard variant="solid" className="hb-hero" label={t("Today", "Hôm nay")}>
              <div className="hb-top">
                <p className="hb-l">{isToday ? t("Today", "Hôm nay") : dateLabel}</p>
                <div className="hb-nav">
                  <button type="button" onClick={() => setDate(addDays(date, -7))} aria-label={t("Previous week", "Tuần trước")}><ChevronLeft /></button>
                  <button type="button" onClick={() => setDate(addDays(date, 7))} aria-label={t("Next week", "Tuần sau")}><ChevronRight /></button>
                </div>
              </div>
              <h2 className="c-serif hb-t">{loading ? "…" : lede}</h2>
              {due > 0 && !loading && (
                <div className="hb-big">{done}<small>/ {due} {t("done", "xong")}</small></div>
              )}
              {noteLine && !loading && <p className="hb-n">{noteLine}</p>}
              <div className="hb-foot">
                <div className="wk" role="group" aria-label={t("Days of this week", "Các ngày trong tuần")}>
                  {strip.map((iso) => {
                    const wd = WEEKDAY_LABELS[new Date(`${iso}T00:00:00.000Z`).getUTCDay()];
                    const sel = iso === date;
                    const fut = iso > today;
                    // Ngày đang xem lấy từ chính khối đặc (gồm cả thói quen theo tuần); ngày khác lấy từ lưới báo cáo.
                    const f = fut ? null : sel && !loading ? (data?.percent ?? 0) : (fracs.get(iso)?.f ?? null) !== null ? Math.round((fracs.get(iso)!.f as number) * 100) : null;
                    const cls = fut ? "fut" : f !== null && f >= 100 ? "full" : "";
                    const lab = fut ? t("not yet", "chưa tới") : f === null ? t("no data", "chưa có số liệu") : t(`done ${f}%`, `xong ${f}%`);
                    return (
                      <div key={iso} className={sel ? "today" : ""}>
                        <button type="button" onClick={() => setDate(iso)} aria-current={sel ? "date" : undefined} className={`dg ${cls}`} style={{ ["--f" as string]: f ?? 0 }} aria-label={`${t(wd.en, wd.vi)} ${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}: ${lab}`}>
                          {Number(iso.slice(8))}
                        </button>
                        {t(wd.en, wd.vi)}
                      </div>
                    );
                  })}
                </div>
                {quick && !loading && (
                  <div className="hb-btns">
                    <button type="button" className="c-btn c-btn-primary c-btn-lg" onClick={quickGo} disabled={!!busyId}>{quickLabel}</button>
                  </div>
                )}
              </div>
            </GlassCard>

            <div className="hb-rate-w">{rate && <HabitRates report={rate} meta={meta} />}</div>
          </div>

          <div className="hb-col">
            <GlassCard className="hb-list" label={t("Habits", "Thói quen")}>
              {GROUPS.map((group) => {
                const list = build.filter((h) => h.group === group.value);
                if (list.length === 0) return null;
                return (
                  <div key={group.value}>
                    <div className="hgh"><span>{t(group.en, group.vi)}</span><span className="tabular-nums">{list.filter((h) => h.done).length}/{list.length}</span></div>
                    {rows(list)}
                  </div>
                );
              })}
              {quit.length > 0 && (
                <div>
                  <div className="hgh"><span>{t("Quitting", "Đang cai")}</span></div>
                  {rows(quit)}
                </div>
              )}
            </GlassCard>

            <div className="hb-todo"><TodoSection date={date} /></div>
            <div className="hb-heat-w">{heat && <HabitHeat today={todayNow} fracs={fracs} />}</div>
          </div>
        </div>
      )}

      {formFor !== undefined && (
        <HabitFormModal
          habit={formFor}
          onClose={() => setFormFor(undefined)}
          onSaved={() => {
            setFormFor(undefined);
            load();
            loadReports();
          }}
        />
      )}

      {sheetFor && (
        <HabitDetailSheet
          habit={sheetFor}
          date={date}
          onClose={() => setSheetFor(null)}
          onChanged={() => { load(); loadReports(); }}
          onEdit={() => {
            setFormFor(sheetFor);
            setSheetFor(null);
          }}
        />
      )}
    </div>
  );
}
