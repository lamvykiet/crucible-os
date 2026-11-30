"use client";

import { useState, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FolderOpen, AlertCircle, CalendarDays, Timer, Palette, Boxes, BarChart3,
  BookMarked, Headphones, BookOpen, Mic, PenLine, Keyboard, Layers, Languages as LanguagesIcon,
} from "lucide-react";
import { GlassCard } from "@/components/charts/GlassCard";
import SegRing from "@/components/charts/SegRing";
import PillBars from "@/components/charts/PillBars";
import SubjectList, { type EnglishSummary } from "@/components/learning/SubjectList";
import { lessonHref } from "@/components/learning/path/links";
import { KIND_LABEL } from "@/components/learning/path/links";
import type { PathView } from "@/lib/pathServer";
import { useLanguage } from "@/lib/LanguageContext";
import DailyTasks from "@/components/learning/DailyTasks";
import StudySpace from "@/components/learning/StudySpace";
import LearningOnboarding from "@/components/learning/LearningOnboarding";
import GuidedTour, { type TourStep } from "@/components/learning/GuidedTour";
import DailyChallenge from "@/components/learning/DailyChallenge";
import DailyQuoteCard from "@/components/learning/DailyQuoteCard";
import NotificationBell from "@/components/learning/NotificationBell";
import WordSearch from "@/components/learning/WordSearch";
import type { DomainStat } from "@/lib/learningStats";
import { VIZ } from "@/lib/viz";
import { dayKey } from "@/lib/learningDay";

/** Các chặng của tour, trỏ tới phần tử qua thuộc tính `data-tour`. */
const TOUR: TourStep[] = [
  {
    target: "today",
    titleEn: "Today", titleVi: "Hôm nay",
    bodyEn: "How many cards are due right now, your streak, and how big your term bank has grown.",
    bodyVi: "Còn bao nhiêu thẻ tới hạn ngay lúc này, chuỗi ngày học, và kho thuật ngữ đã dày tới đâu.",
  },
  {
    target: "subjects",
    titleEn: "Your subjects", titleVi: "Các môn bạn học",
    bodyEn: "Open a subject to get its own desk: its decks, its cards, its documents and its mock exams.",
    bodyVi: "Mở một môn là vào bàn học riêng của môn đó: bộ thẻ, thẻ ghi nhớ, tài liệu và đề thi thử của chính nó.",
  },
  {
    target: "challenge",
    titleEn: "Streak and daily challenge", titleVi: "Chuỗi ngày và thử thách",
    bodyEn: "One mission a day with a reward and a deadline at midnight. The streak survives a quiet day, but not two.",
    bodyVi: "Mỗi ngày một nhiệm vụ, có thưởng và có hạn chót lúc nửa đêm. Chuỗi chịu được một ngày nghỉ, nhưng không chịu được hai.",
  },
  {
    target: "bell",
    titleEn: "Notifications", titleVi: "Thông báo",
    bodyEn: "Warns you when the streak is about to break or the challenge is running out of time.",
    bodyVi: "Nhắc khi chuỗi sắp đứt hoặc thử thách sắp hết giờ.",
  },
  {
    target: "tasks",
    titleEn: "Today's tasks", titleVi: "Việc hôm nay",
    bodyEn: "Progress counts itself from what you actually reviewed. Hide any task you do not care about.",
    bodyVi: "Tiến độ tự đếm từ những gì bạn thật sự đã ôn. Việc nào không quan tâm thì ẩn đi.",
  },
  {
    target: "tools",
    titleEn: "Tools across subjects", titleVi: "Công cụ dùng chung",
    bodyEn: "These span every subject: the whole card library, your history, progress, focus timer and study space.",
    bodyVi: "Những thứ này trải ngang mọi môn: toàn bộ kho thẻ, lịch sử, tiến độ, đồng hồ tập trung và không gian học.",
  },
];

interface Overview {
  displayName: string | null;
  onboarded: boolean;
  translationLanguage: string;
  totals: {
    cardCount: number;
    termCount: number;
    dueCount: number;
    newCount: number;
    reviewedToday: number;
    streak: number;
  };
  domains: DomainStat[];
  attempts: {
    id: string;
    sourceName: string;
    questionCount: number;
    correctCount: number;
    completedAt: string;
  }[];
}

/** Giờ trên máy không đổi trong lúc trang mở, nên không có gì để theo dõi. */
const noSubscribe = () => () => {};

/**
 * Giờ hiện tại theo đồng hồ của máy người dùng, hoặc `null` khi dựng trên máy chủ.
 *
 * Máy chủ chạy UTC còn trình duyệt ở giờ Việt Nam, nên render thẳng giờ ra HTML
 * là lệch hydration. `useSyncExternalStore` cho phép trả về hai ảnh chụp khác
 * nhau cho hai phía một cách hợp lệ — sạch hơn cách đọc trong `useEffect`, vốn
 * gây thêm một lượt render và bị react-hooks chặn.
 */
function useGreetingHour() {
  return useSyncExternalStore(
    noSubscribe,
    () => new Date().getHours(),
    () => null
  );
}

type Ready = Extract<PathView, { available: true }>;
interface LangLite { id: string; code: string; name: string }
interface Bands { listening: { band: number | null }; reading: { band: number | null }; writing: { band: number | null }; speaking: { band: number | null } }
interface MistakeItem { id: string; source: string; prompt: string; wrongCount: number; rightStreak: number }

const SOURCE_LABEL: Record<string, [string, string]> = {
  typing: ["Sentence typing", "Gõ câu"],
  translate: ["Translation", "Dịch câu"],
  flashcard: ["Flashcard", "Thẻ từ"],
  dictation: ["Dictation", "Chép chính tả"],
};
const SOURCE_ICON: Record<string, typeof Keyboard> = { typing: Keyboard, translate: LanguagesIcon, flashcard: Layers, dictation: Headphones };

/**
 * Trang chủ Học tập — theo view `hoctap` của demo Apple Glass: khối đặc "Hôm nay học gì?"
 * (thẻ tới hạn + bài tiếp theo + phút học), thẻ ôn theo môn, thẻ đã ôn 14 ngày, kỹ năng
 * (band ước lượng), sổ lỗi sai, danh sách môn có dòng Tiếng Anh dẫn vào khu ngôn ngữ.
 * Phía dưới giữ nguyên những gì trang đã có: việc hôm nay, thử thách, câu trích, công cụ.
 *
 * Số liệu THẬT, mỗi khối một nguồn:
 *   khối đặc     → /api/learning/overview (thẻ tới hạn/mới) + /api/learning/path (bài tiếp theo,
 *                  `today.minutesDone/minutesGoal` — ƯỚC LƯỢNG nên ghi "khoảng")
 *   thẻ ôn       → overview.domains[].dueCount
 *   thẻ đã ôn    → /api/learning/history (số lượt ôn mỗi ngày — chưa có API phút học theo ngày)
 *   kỹ năng      → /api/learning/ielts-bands
 *   sổ lỗi sai   → /api/learning/hub (counts) + /api/learning/mistakes (danh sách)
 * Thiếu số nào thì khối đó nói rõ chưa có gì, không bịa.
 */
export default function LearningHome() {
  const { t } = useLanguage();
  const router = useRouter();
  const hour = useGreetingHour();
  const [now] = useState(() => Date.now());

  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [en, setEn] = useState<LangLite | null>(null);
  const [path, setPath] = useState<PathView | null>(null);
  const [bands, setBands] = useState<Bands | null>(null);
  const [hub, setHub] = useState<{ mistakes: number; mistakesClearedWeek: number } | null>(null);
  const [mistakes, setMistakes] = useState<{ items: MistakeItem[]; clearStreak: number } | null>(null);
  const [days, setDays] = useState<{ date: string; reviews: number }[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/learning/overview", { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        if (!json?.success) throw new Error(json?.error || "Không tải được số liệu");
        setData(json);
      })
      .catch((err) => {
        if (err.name !== "AbortError") setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    fetch("/api/learning/history", { signal: controller.signal })
      .then((r) => r.json())
      .then((j) => { if (!controller.signal.aborted && j?.success) setDays(j.days); })
      .catch(() => {});

    // Tiếng Anh là thứ tiếng có lộ trình / band / sổ lỗi sai — các khối sau đọc từ nó.
    fetch("/api/learning/languages", { signal: controller.signal })
      .then((r) => r.json())
      .then((j) => {
        if (controller.signal.aborted || !j?.success) return;
        const e: LangLite | undefined = (j.languages as LangLite[]).find((l) => l.code === "en");
        if (!e) return;
        setEn(e);
        const q = `languageId=${encodeURIComponent(e.id)}`;
        const get = (u: string) => fetch(u, { signal: controller.signal }).then((r) => r.json());
        get(`/api/learning/path?${q}`).then((p) => { if (!controller.signal.aborted && p?.success) setPath(p.view); }).catch(() => {});
        get(`/api/learning/ielts-bands?${q}`).then((p) => { if (!controller.signal.aborted && p?.success) setBands(p.bands); }).catch(() => {});
        get(`/api/learning/hub?${q}`).then((p) => { if (!controller.signal.aborted && p?.success) setHub(p.counts); }).catch(() => {});
        get(`/api/learning/mistakes?${q}`).then((p) => { if (!controller.signal.aborted && p?.success) setMistakes({ items: p.items, clearStreak: p.clearStreak }); }).catch(() => {});
      })
      .catch(() => {});

    return () => controller.abort();
  }, [reloadKey]);

  const greeting =
    hour === null
      ? ""
      : hour < 12
        ? t("Good morning", "Chào buổi sáng")
        : hour < 18
          ? t("Good afternoon", "Chào buổi chiều")
          : t("Good evening", "Chào buổi tối");
  const timeChip =
    hour === null ? null : hour < 12 ? t("Morning", "Buổi sáng") : hour < 18 ? t("Afternoon", "Buổi chiều") : t("Evening", "Buổi tối");

  const tot = data?.totals;
  const due = tot?.dueCount ?? 0;
  const attempts = data?.attempts ?? [];

  // Chỉ còn những công cụ trải ngang MỌI môn.
  const tools = [
    { href: "/learning/inventory", icon: Boxes, label: t("Inventory", "Kho thẻ") },
    { href: "/learning/history", icon: CalendarDays, label: t("History", "Lịch sử") },
    { href: "/learning/progress", icon: BarChart3, label: t("Progress", "Tiến độ") },
    { href: "/learning/focus", icon: Timer, label: t("Focus", "Tập trung") },
    { href: "/learning/space", icon: Palette, label: t("Study space", "Không gian") },
    { href: "/knowledge", icon: FolderOpen, label: t("All documents", "Toàn bộ tài liệu") },
  ];

  // Câu kết luận đầu trang: việc học cần làm hôm nay.
  let lede: string | undefined;
  if (tot) {
    const streakTail = tot.streak > 1 ? t(` Streak: ${tot.streak} days.`, ` Chuỗi ${tot.streak} ngày liền.`) : "";
    if (tot.dueCount > 0) lede = t(`${tot.dueCount} cards due today${tot.newCount ? `, ${tot.newCount} new` : ""}.`, `${tot.dueCount} thẻ cần ôn hôm nay${tot.newCount ? `, ${tot.newCount} thẻ mới` : ""}.`) + streakTail;
    else if (tot.reviewedToday > 0) lede = t(`${tot.reviewedToday} cards reviewed today — nothing left due.`, `Đã ôn ${tot.reviewedToday} thẻ hôm nay — không còn thẻ tới hạn.`) + streakTail;
    else if (tot.cardCount === 0) lede = t("No flashcards yet — create some in a subject desk.", "Chưa có thẻ ôn nào — tạo thẻ trong bàn học của một môn.");
    else lede = t("Nothing due today.", "Hôm nay không có thẻ tới hạn.") + streakTail;
  }

  /* ── Khối đặc ───────────────────────────────────────────────────── */
  const ready: Ready | null = path && path.available ? path : null;
  const pref = ready?.pref ?? null;
  const next = ready?.next ?? null;
  const goal = pref ? ready!.today.minutesGoal : 0;
  const done = ready?.today.minutesDone ?? 0;
  const left = Math.max(0, goal - done);
  const nextKind = next ? KIND_LABEL[next.kind] : null;
  const nextHref = en && next ? lessonHref(en.id, next.kind, next.pointId) : en ? `/learning/languages/${en.id}` : "/learning/languages";

  const heroTitle = !pref
    ? due > 0
      ? t(`${due} cards are due today`, `Hôm nay có ${due} thẻ cần ôn`)
      : t("No cards due today", "Hôm nay không có thẻ tới hạn")
    : left > 0
      ? t(`About ${left} minutes left to reach today's goal`, `Còn khoảng ${left} phút là đủ mục tiêu hôm nay`)
      : t("Today's goal is done", "Đủ mục tiêu học hôm nay");

  /* ── Thẻ ôn theo môn ────────────────────────────────────────────── */
  const domains = (data?.domains ?? []).filter((d) => d.dueCount > 0);
  const name = (d: string) => d || t("No subject", "Chưa gắn môn");
  const top3 = domains.slice(0, 3);
  const rest = domains.slice(3).reduce((s, d) => s + d.dueCount, 0);
  const ringGroups = [
    ...top3.map((d, i) => ({ key: `d${i}`, name: name(d.domain), value: d.dueCount, color: i + 1, icon: BookMarked })),
    ...(rest > 0 ? [{ key: "rest", name: t("Other", "Khác"), value: rest, color: 4, icon: Layers }] : []),
  ];
  const topShare = due > 0 && domains[0] ? Math.round((domains[0].dueCount / due) * 100) : 0;
  const deckTitle =
    due === 0
      ? t("No cards are due today", "Hôm nay không có thẻ nào tới hạn")
      : domains.length === 1
        ? t(`All ${due} due cards belong to ${name(domains[0].domain)}`, `Cả ${due} thẻ cần ôn đều thuộc ${name(domains[0].domain)}`)
        : t(`${name(domains[0].domain)} holds ${topShare}% of the cards to review`, `${name(domains[0].domain)} chiếm ${topShare}% số thẻ cần ôn`);

  /* ── Thẻ đã ôn 14 ngày ──────────────────────────────────────────── */
  const WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  const byDate = new Map((days ?? []).map((d) => [d.date, d.reviews]));
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now - (13 - i) * 86_400_000);
    const key = dayKey(d);
    const wd = new Date(`${key}T12:00:00+07:00`).getDay();
    return { key, x: WD[wd], sx: String(Number(key.slice(8, 10))), n: byDate.get(key) ?? 0, wd, dm: `${Number(key.slice(8, 10))}/${Number(key.slice(5, 7))}` };
  });
  const maxDay = last14.reduce((m, d) => (d.n > m.n ? d : m), last14[0]);
  const total14 = last14.reduce((s, d) => s + d.n, 0);
  const avg14 = Math.round(total14 / 14);
  const WDF = [t("Sunday", "Chủ nhật"), t("Monday", "Thứ Hai"), t("Tuesday", "Thứ Ba"), t("Wednesday", "Thứ Tư"), t("Thursday", "Thứ Năm"), t("Friday", "Thứ Sáu"), t("Saturday", "Thứ Bảy")];
  const barMax = Math.max(10, Math.ceil(maxDay.n / 10) * 10);

  /* ── Kỹ năng ────────────────────────────────────────────────────── */
  const skillRows = bands && en
    ? ([
        ["listening", t("Listening", "Nghe"), Headphones, 4],
        ["speaking", t("Speaking", "Nói"), Mic, 3],
        ["reading", t("Reading", "Đọc"), BookOpen, 2],
        ["writing", t("Writing", "Viết"), PenLine, 1],
      ] as const).map(([k, label, icon, color]) => ({ k, label, icon, color, band: bands[k].band }))
    : [];
  const practised = skillRows.filter((r) => r.band !== null);
  const bestSkill = practised.reduce<(typeof practised)[number] | null>((b, r) => (!b || (r.band as number) > (b.band as number) ? r : b), null);
  const skillTitle = !bands
    ? t("Estimated IELTS band by skill", "Band IELTS ước lượng theo kỹ năng")
    : !bestSkill
      ? t("No band estimate yet — do one exercise", "Chưa có band ước lượng — làm một bài là có số")
      : t(
          `${bestSkill.label} leads at about ${(bestSkill.band as number).toFixed(1)}${practised.length < 4 ? `; ${4 - practised.length} skills not practised` : ""}`,
          `${bestSkill.label} cao nhất, khoảng ${(bestSkill.band as number).toFixed(1)}${practised.length < 4 ? `; ${4 - practised.length} kỹ năng chưa luyện` : ""}`
        );

  /* ── Sổ lỗi sai ─────────────────────────────────────────────────── */
  const open = hub?.mistakes ?? 0;
  const cleared = hub?.mistakesClearedWeek ?? 0;
  const mistakeTitle = !hub
    ? t("Mistake book", "Sổ lỗi sai")
    : open === 0
      ? cleared > 0
        ? t(`The mistake book is empty — ${cleared} cleared this week`, `Sổ lỗi sai đã trống — ${cleared} câu rời sổ tuần này`)
        : t("The mistake book is empty", "Sổ lỗi sai đang trống")
      : t(`${open} sentences waiting for review, ${cleared} cleared this week`, `${open} câu đang chờ ôn lại, ${cleared} câu đã rời sổ tuần này`);

  const english: EnglishSummary | null = en
    ? {
        id: en.id,
        path: ready && pref ? { level: ready.level, percent: ready.percent, lessonsDone: ready.stats.lessonsDone, lessonsTotal: ready.stats.lessonsTotal } : null,
      }
    : null;

  return (
    <StudySpace>
    <div className="max-w-7xl mx-auto pb-24">
      {/* Tên trang đã nằm ở thanh trên — không lặp lại bằng tiêu đề lớn; chỉ giữ lời chào + câu kết luận và chuông nhắc. */}
      <div className="lh-top">
        <p className="lh-lede">
          <b>{greeting}{timeChip ? ` · ${timeChip}` : ""}</b>
          {lede ? ` — ${lede}` : ""}
        </p>
        <div data-tour="bell"><NotificationBell /></div>
      </div>

      {error && (
        <div className="c-alert c-alert-error" style={{ marginBottom: 16 }}>
          <AlertCircle size={18} className="icon" />
          <span className="flex-1">{error}</span>
        </div>
      )}

      <div className="lh-grid">
        {/* Khối màu đặc duy nhất của trang */}
        <div className="lh-c5 flex flex-col" data-tour="today">
        <GlassCard variant="solid" className="lh-hero flex-1" label={t("What to study today", "Hôm nay học gì")}>
          <p className="lh-l">{t("What to study today?", "Hôm nay học gì?")}</p>
          <h2 className="c-serif lh-t">{loading ? "…" : heroTitle}</h2>
          <div className="lh-big">
            {loading ? "–" : due}
            <small>{t("cards due", "thẻ tới hạn")}</small>
          </div>
          <p className="lh-n">
            {tot
              ? tot.newCount > 0
                ? t(`${tot.newCount} new cards`, `Có ${tot.newCount} thẻ mới`)
                : tot.reviewedToday > 0
                  ? t(`${tot.reviewedToday} cards reviewed today`, `Đã ôn ${tot.reviewedToday} thẻ hôm nay`)
                  : t("No new cards", "Không có thẻ mới")
              : ""}
          </p>
          <div className="lh-hsplit">
            <div>
              <div className="l">{t("Next lesson", "Bài tiếp theo")}</div>
              {next ? (
                <>
                  <div className="v">{next.pointTitle}</div>
                  <div className="d">{t(`English · level ${ready!.level} · ${nextKind![0]}`, `Tiếng Anh · cấp ${ready!.level} · ${nextKind![1]}`)}</div>
                </>
              ) : en && path && !pref ? (
                <>
                  <div className="v">{t("No path yet", "Chưa có lộ trình")}</div>
                  <div className="d">{t("English · pick a level so Crucible suggests lessons", "Tiếng Anh · chọn cấp để Crucible gợi ý bài")}</div>
                </>
              ) : (
                <div className="v">{en ? "–" : t("No language yet", "Chưa có thứ tiếng nào")}</div>
              )}
            </div>
            <div>
              <div className="l">{t("Studied today", "Đã học hôm nay")}</div>
              {pref ? (
                <>
                  <div className="v">{t(`about ${done} / ${goal} min`, `khoảng ${done} / ${goal} phút`)}</div>
                  <div className="d">{t("estimated from finished tasks", "ước lượng theo việc đã xong")}</div>
                </>
              ) : (
                <div className="v">–</div>
              )}
            </div>
          </div>
          <div className="lh-foot">
            {pref && (
              <>
                <div className="lh-bar" role="progressbar" aria-valuenow={Math.min(100, Math.round((done / goal) * 100))} aria-valuemin={0} aria-valuemax={100} aria-label={t("Study goal today", "Mục tiêu học hôm nay")}>
                  <i style={{ width: `${Math.min(100, (done / goal) * 100)}%` }} />
                </div>
                <p className="lh-cap">{t(`Goal: ${goal} minutes a day`, `Mục tiêu ${goal} phút mỗi ngày`)}</p>
              </>
            )}
            <div className="lh-btns">
              <Link href="/learning/flashcards" className="c-btn c-btn-primary c-btn-lg">
                {due > 0 ? t("Start review", "Bắt đầu ôn thẻ") : t("Review anyway", "Ôn thêm")}
              </Link>
              {en && (
                <Link href={pref ? nextHref : `/learning/languages/${en.id}`} className="c-btn c-btn-secondary c-btn-lg">
                  {pref ? t("Continue lesson", "Tiếp bài học") : t("Set up path", "Thiết lập lộ trình")}
                </Link>
              )}
            </div>
          </div>
        </GlassCard>
        </div>

        <GlassCard className="lh-c7" onOpen={() => router.push("/learning/flashcards")} label={deckTitle}>
          <h3 className="c-serif lh-h">{deckTitle}</h3>
          <p className="lh-sub">{t("Cards due today, by subject", "Thẻ tới hạn ôn hôm nay, chia theo môn")}</p>
          {due === 0 ? (
            <p className="lh-empty" style={{ marginTop: 16 }}>
              {loading ? t("Loading…", "Đang tải…") : t("Nothing to review right now. Open a deck to study ahead.", "Chưa có thẻ nào cần ôn lúc này. Mở một bộ thẻ để học trước.")}
            </p>
          ) : (
            <div className="c-split" style={{ marginBottom: "auto" }}>
              <SegRing
                small
                groups={ringGroups}
                total={due}
                centerNum={String(topShare)}
                centerUnit="%"
                caption={name(domains[0].domain)}
                ariaLabel={t("Due cards by subject: ", "Thẻ tới hạn theo môn: ") + ringGroups.map((g) => `${g.name} ${g.value}`).join(", ")}
              />
              <div className="c-glist">
                {ringGroups.map((g) => (
                  <div key={g.key} className="gr" style={{ ["--rg-c" as string]: `var(--rg-${g.color})` }}>
                    <i />
                    <span>{g.name}</span>
                    <span className="a">{t(`${g.value} cards`, `${g.value} thẻ`)}</span>
                    <span className="pc">{Math.round((g.value / due) * 100)}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </GlassCard>

        <GlassCard className="lh-c7" onOpen={() => router.push("/learning/history")} label={t("Cards reviewed in 14 days", "Thẻ đã ôn 14 ngày")}>
          <h3 className="c-serif lh-h">
            {days === null
              ? t("Cards reviewed in the last 14 days", "Thẻ đã ôn trong 14 ngày qua")
              : total14 === 0
                ? t("No cards reviewed in the last 14 days", "Chưa ôn thẻ nào trong 14 ngày qua")
                : t(`${WDF[maxDay.wd]} ${maxDay.dm} reviewed the most: ${maxDay.n} cards`, `${WDF[maxDay.wd]} ${maxDay.dm} ôn nhiều nhất: ${maxDay.n} thẻ`)}
          </h3>
          <p className="lh-sub">{t("Cards reviewed each day, 14 days to today", "Số thẻ đã ôn mỗi ngày, 14 ngày tới hôm nay")}</p>
          {days !== null && total14 > 0 ? (
            <div style={{ marginTop: 16 }}>
              <PillBars
                data={last14.map((d) => ({ key: d.key, x: d.x, sx: d.sx, v: d.n > 0 ? d.n : null, lab: String(d.n), accent: d === maxDay }))}
                max={barMax}
                refLine={avg14 > 0 ? { value: avg14, label: t(`Avg ${avg14}`, `TB ${avg14}`) } : undefined}
                height={220}
                ariaLabel={t("Cards reviewed per day: ", "Thẻ đã ôn mỗi ngày: ") + last14.map((d) => `${d.dm} ${d.n}`).join("; ")}
              />
              <p className="lh-sub" style={{ marginTop: 8 }}>{t(`Dashed line: average ${avg14} cards a day`, `Vạch nét đứt: trung bình ${avg14} thẻ mỗi ngày`)}</p>
            </div>
          ) : (
            <p className="lh-empty" style={{ marginTop: 16 }}>
              {days === null ? t("Loading…", "Đang tải…") : t("Review a few cards and the daily bars appear here.", "Ôn vài thẻ, cột theo ngày sẽ hiện ở đây.")}
            </p>
          )}
        </GlassCard>

        {english && (
          <GlassCard className="lh-c5" label={skillTitle}>
            <h3 className="c-serif lh-h">{skillTitle}</h3>
            <p className="lh-sub">{t("IELTS band estimated from the exercises you did (English)", "Band IELTS ước lượng từ các bài đã làm (Tiếng Anh)")}</p>
            <div className="lh-rows">
              {skillRows.map((r) => {
                const Icon = r.icon;
                const v = r.band !== null ? r.band.toFixed(1) : "";
                return (
                  <Link key={r.k} href={`/learning/languages/${english.id}/${r.k}`} className="lh-row">
                    <span className={`c-tile lg c-tc${r.color}`}><Icon aria-hidden /></span>
                    <div className="g">
                      <div className="p">{r.label}</div>
                      <div className="s">{r.band !== null ? t(`${v} estimated`, `${v} ước lượng`) : t("not practised yet", "chưa luyện bài nào")}</div>
                    </div>
                    <span className="lh-ring" style={{ ["--p" as string]: r.band !== null ? (r.band / 9) * 100 : 0, ["--c" as string]: `var(--rg-${r.color})` }} data-v={v || "–"} role="img" aria-label={r.band !== null ? `${r.label} ${v}` : t(`${r.label}: not practised`, `${r.label}: chưa luyện`)} />
                  </Link>
                );
              })}
            </div>
          </GlassCard>
        )}

        {english && (
          <GlassCard className="lh-c7" onOpen={() => router.push(`/learning/languages/${english.id}/mistakes`)} label={mistakeTitle}>
            <h3 className="c-serif lh-h">{mistakeTitle}</h3>
            <p className="lh-sub">{t("Sentences missed in typing, translation, flashcards and dictation. Right twice in a row and it leaves the book.", "Câu đã làm sai ở Gõ câu, Dịch câu, thẻ từ và chép chính tả. Đúng 2 lần liên tiếp thì câu rời sổ.")}</p>
            {mistakes && mistakes.items.length > 0 ? (
              <div className="lh-rows">
                {mistakes.items.slice(0, 4).map((m) => {
                  const Icon = SOURCE_ICON[m.source] ?? Keyboard;
                  const lab = SOURCE_LABEL[m.source] ?? ["Practice", "Luyện tập"];
                  return (
                    <div key={m.id} className="lh-row">
                      <span className="c-tile lg c-tc3"><Icon aria-hidden /></span>
                      <div className="g">
                        <div className="p">{m.prompt}</div>
                        <div className="s">{t(`${lab[0]} · wrong ${m.wrongCount}×`, `${lab[1]} · sai ${m.wrongCount} lần`)}</div>
                      </div>
                      <span className="lh-pill">{t(`Right ${m.rightStreak}/${mistakes.clearStreak}`, `Đúng ${m.rightStreak}/${mistakes.clearStreak}`)}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="lh-empty" style={{ marginTop: 16 }}>
                {mistakes === null ? t("Loading…", "Đang tải…") : t("Nothing here yet. A sentence you needed help with lands here.", "Chưa có câu nào. Câu nào phải nhờ gợi ý hoặc xem đáp án sẽ vào đây.")}
              </p>
            )}
          </GlassCard>
        )}

        <div className="lh-c5 flex flex-col" data-tour="subjects">
          <SubjectList english={english} />
        </div>
      </div>

      {/* Phần giữ nguyên của trang: thử thách, việc hôm nay, câu trích, công cụ, thi thử */}
      <div className="lh-more space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-1" data-tour="challenge">
            <DailyChallenge streak={tot?.streak ?? 0} />
          </div>
          <div className="lg:col-span-2" data-tour="tasks">
            <DailyTasks />
          </div>
        </div>

        <DailyQuoteCard />

        <nav data-tour="tools" className="space-y-3">
          <p className="c-card-kicker">{t("Across all subjects", "Dùng chung mọi môn")}</p>
          <div className="flex flex-wrap gap-3">
            {tools.map(({ href, icon: Icon, label }) => (
              <Link key={href} href={href} className="c-btn c-btn-secondary c-btn-pill">
                <Icon size={16} />
                {label}
              </Link>
            ))}
          </div>
        </nav>

        {attempts.length > 0 && (
          <section className="space-y-4">
            <h2 className="c-h2">{t("Recent mock exams", "Bài thi thử gần đây")}</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {attempts.map((a, i) => {
                const pct = a.questionCount ? Math.round((a.correctCount / a.questionCount) * 100) : 0;
                return (
                  <div key={a.id} className="c-card p-5">
                    <p className="c-card-title truncate" title={a.sourceName}>{a.sourceName}</p>
                    <p className="c-stat-label mb-3">{a.correctCount}/{a.questionCount} {t("correct", "câu đúng")}</p>
                    <div className="c-progress">
                      <span style={{ width: `${pct}%`, background: i === 0 ? VIZ.accent : VIZ.muted }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>

      {/* Lần đầu mở Hub: chọn ngôn ngữ dịch nghĩa và các tiếng sẽ học. */}
      {!loading && data && !data.onboarded && (
        <LearningOnboarding initialCode={data.translationLanguage} onDone={() => setReloadKey((k) => k + 1)} />
      )}

      {/* Tour chỉ chạy sau khi đã qua màn khởi đầu. */}
      {!loading && data?.onboarded && <GuidedTour steps={TOUR} storageKey="learning-tour-v2" />}

      {/* Tra từ nhanh — nút nổi, mở được bằng Ctrl+K ở bất cứ đâu trong Hub */}
      <WordSearch />
    </StudySpace>
  );
}
