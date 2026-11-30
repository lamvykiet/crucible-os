"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, BookX, ClipboardCheck, Flame, Headphones, Mic, PenLine, Play, Check } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import type { PathView } from "@/lib/pathServer";
import type { ExtraKind, LessonKind } from "@/lib/learningPath";
import { KIND_LABEL, lessonHref, extraHref } from "@/components/learning/path/links";
import PathSetup from "@/components/learning/path/PathSetup";
import { LangCrumb } from "./LangCrumb";
import { ART } from "./art";

type Ready = Extract<PathView, { available: true }>;

interface SkillBand { band: number | null; basis: number }
interface Bands { listening: SkillBand; reading: SkillBand; writing: SkillBand; speaking: SkillBand }
interface Counts {
  path: { level: string | null; lessons: number | null };
  sentences: number;
  aiDecks: number;
  cards: number;
  grammar: number;
  readings: number;
  videos: number;
  mistakes: number;
  mistakesClearedWeek: number;
}

/** Một dòng ngắn nói việc xoay vòng là gì — ghép sau tên chức năng ("Nghe · một bài đúng cấp"). */
const EXTRA_SHORT: Record<ExtraKind, [string, string]> = {
  listening: ["one passage at your level", "một bài đúng cấp"],
  reading: ["one passage at your level", "một bài đúng cấp"],
  speaking: ["one spoken answer", "trả lời một câu"],
  writing: ["one short task", "một bài ngắn"],
  readTranslate: ["one bilingual paragraph", "một đoạn song ngữ"],
  video: ["dictation or shadowing", "chép chính tả hoặc nói nhại"],
  mistakes: ["this week's mistakes", "các câu đã sai"],
  vocab: ["today's words", "từ của hôm nay"],
};

/**
 * Trang Tiếng Anh theo mẫu AIO dựng bằng kính (bước 7 của demo Apple Glass):
 * hero chồng lệch ("hôm nay học <bài>", chip cấp, hai nút) + thẻ Kế hoạch hôm
 * nay, bảy thẻ chế độ học có băng dính, Kỹ năng thi IELTS + Sổ lỗi sai.
 *
 * Số liệu THẬT, mỗi ô một nguồn:
 *   hero, kế hoạch  → GET /api/learning/path  (level, pref.targetBand, next, nextChapter, plan, today)
 *   chip 7 thẻ      → GET /api/learning/hub   (counts.*)
 *   vòng band       → GET /api/learning/ielts-bands
 *   Sổ lỗi sai      → hub counts.mistakes / mistakesClearedWeek
 *   chuỗi ngày      → `streak` do trang cha lấy từ /api/learning/languages
 * Thiếu số nào thì để trống có hướng dẫn, không bịa. `pref = null` ⇒ chưa thiết
 * lập lộ trình: hero mời chọn cấp, không hiện 0%.
 */
export default function EnglishHome({
  languageId,
  streak,
  name,
}: {
  languageId: string;
  streak: number;
  name: string;
}) {
  const { t, language } = useLanguage();
  const [path, setPath] = useState<PathView | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [bands, setBands] = useState<Bands | null>(null);

  const loadPath = useCallback(() => {
    const controller = new AbortController();
    fetch(`/api/learning/path?languageId=${encodeURIComponent(languageId)}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => { if (!controller.signal.aborted && json?.success) setPath(json.view); })
      .catch(() => {});
    return controller;
  }, [languageId]);

  useEffect(() => {
    const c = loadPath();
    return () => c.abort();
  }, [loadPath]);

  useEffect(() => {
    const controller = new AbortController();
    const q = `languageId=${encodeURIComponent(languageId)}`;
    fetch(`/api/learning/hub?${q}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => { if (!controller.signal.aborted && json?.success) setCounts(json.counts); })
      .catch(() => {});
    fetch(`/api/learning/ielts-bands?${q}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => { if (!controller.signal.aborted && json?.success) setBands(json.bands); })
      .catch(() => {});
    return () => controller.abort();
  }, [languageId]);

  const base = `/learning/languages/${languageId}`;
  const fmt = (n: number) => n.toLocaleString(language === "vi" ? "vi-VN" : "en-US");
  const ready: Ready | null = path && path.available ? path : null;
  const pref = ready?.pref ?? null;
  const loading = path === null;
  const noPath = !loading && !pref;

  const plan = ready?.plan ?? [];
  const planDone = plan.filter((p) => p.done).length;
  const firstUndone = plan.find((p) => !p.done)?.key;
  const minutes = ready?.today.minutesPlanned ?? 0;
  const next = ready?.next ?? null;
  const nextHref = next ? lessonHref(languageId, next.kind, next.pointId) : `${base}/path/test`;

  const planRow = (p: Ready["plan"][number]) => {
    const label = KIND_LABEL[p.kind as LessonKind | ExtraKind];
    const extra = EXTRA_SHORT[p.kind as ExtraKind];
    const sub = p.lesson ? p.lesson.pointTitle : extra ? t(extra[0], extra[1]) : "";
    const href = p.lesson ? lessonHref(languageId, p.lesson.kind, p.lesson.pointId) : extraHref(languageId, p.kind as ExtraKind);
    const isCur = p.key === firstUndone;
    const text = `${t(label[0], label[1])}${sub ? ` · ${sub}` : ""}`;
    return (
      <li key={p.key} className={p.done ? "done" : isCur ? "cur" : ""}>
        {p.done ? (
          <span className="ln-chk ok" aria-hidden><Check /></span>
        ) : isCur ? (
          <span className="ln-chk go" aria-hidden><Play /></span>
        ) : (
          <span className="ln-chk no" aria-hidden />
        )}
        <Link href={href} className="ln-stretch t" aria-label={`${text}, ${t(`${p.minutes} min`, `${p.minutes} phút`)}${p.done ? t(", done", ", đã xong") : ""}`}>
          {text}
        </Link>
        <span className="m">{t(`${p.minutes} min`, `${p.minutes} phút`)}</span>
      </li>
    );
  };

  const feats = [
    {
      key: "path", cls: "f-path", href: `${base}/path`, art: "path",
      chip: counts ? (counts.path.level ? t(`${fmt(counts.path.lessons ?? 0)} lessons · ${counts.path.level}`, `${fmt(counts.path.lessons ?? 0)} bài · ${counts.path.level}`) : t("A1 → C1", "A1 → C1")) : null,
      title: t("Path", "Lộ trình"), blurb: t("A1 to C1, chapter by chapter", "A1 đến C1, theo từng chương"),
    },
    {
      key: "typing", cls: "f-type", href: `${base}/typing`, art: "type",
      chip: counts ? t(`${fmt(counts.sentences)} sentences`, `${fmt(counts.sentences)} câu`) : null,
      title: t("Sentence typing", "Gõ câu"), blurb: t("Type model sentences, fix what you miss", "Gõ lại câu mẫu, sai đâu sửa đó"),
    },
    {
      key: "vocab", cls: "f-vocab", href: `${base}/vocabulary`, art: "vocab",
      chip: counts ? t(`${fmt(counts.cards)} cards`, `${fmt(counts.cards)} thẻ`) : null,
      title: t("Vocabulary", "Từ vựng"), blurb: t("New words, reviewed just before you forget", "Học từ mới, ôn khi sắp quên"),
    },
    {
      key: "grammar", cls: "f-gram", href: `${base}/grammar`, art: "gram",
      chip: counts ? t(`${fmt(counts.grammar)} points`, `${fmt(counts.grammar)} điểm`) : null,
      title: t("Grammar", "Ngữ pháp"), blurb: t("Step by step, every level", "Học từng bước, đủ mọi cấp"),
    },
    {
      key: "read", cls: "f-read", href: `${base}/read-translate`, art: "read",
      chip: counts ? t(`${fmt(counts.readings)} texts`, `${fmt(counts.readings)} bài`) : null,
      title: t("Read & translate", "Đọc & dịch"), blurb: t("Bilingual texts, translations graded", "Bài song ngữ, dịch có chấm điểm"),
    },
    {
      key: "video", cls: "f-video", href: `${base}/video`, art: "video",
      chip: counts ? t(`${fmt(counts.videos)} videos`, `${fmt(counts.videos)} video`) : null,
      title: t("Video", "Video"), blurb: t("One video, three ways to learn", "Một video, ba cách học"),
    },
    {
      key: "dict", cls: "f-dict", href: `${base}/dictionary`, art: "dict",
      chip: t("Look anything up", "Tra mọi từ"),
      title: t("Dictionary", "Từ điển"), blurb: t("Meaning, pronunciation, examples", "Nghĩa, cách đọc và ví dụ"),
    },
  ];

  const bandCard = (
    key: "listening" | "reading" | "speaking" | "writing",
    href: string,
    Icon: typeof Headphones,
    tile: string,
    color: string,
    title: string,
  ) => {
    const b = bands?.[key];
    const has = b?.band != null;
    const val = has ? (b!.band as number).toFixed(1) : "";
    return (
      <Link key={key} href={href} className="ln-card ln-skill">
        <div className="top">
          <span className={`ln-tile ${tile}`}><Icon aria-hidden /></span>
          <span
            className="ln-ring"
            style={{ "--p": has ? ((b!.band as number) / 9) * 100 : 0, "--c": color } as CSSProperties}
            data-v={bands ? val || "–" : ""}
            role="img"
            aria-label={has ? t(`${title} ${val}`, `${title} ${val}`) : t(`${title}: no practice yet`, `${title}: chưa luyện bài nào`)}
          />
        </div>
        <div>
          <h4>{title}</h4>
          <p className="sub">
            {!bands ? "…" : has ? t(`${val} estimated`, `${val} ước lượng`) : t("not practised yet", "chưa luyện bài nào")}
          </p>
        </div>
      </Link>
    );
  };

  const open = counts?.mistakes ?? 0;
  const cleared = counts?.mistakesClearedWeek ?? 0;
  const clearedPct = open + cleared > 0 ? (cleared / (open + cleared)) * 100 : 0;

  return (
    <div className="ln">
      <div className="ln-top">
        <LangCrumb items={[{ label: t("Learning", "Học tập"), href: "/learning" }, { label: name }]} />
        {streak > 0 && (
          <span className="ln-streak">
            <Flame aria-hidden />
            {t(`${streak}-day streak`, `Chuỗi ${streak} ngày`)}
          </span>
        )}
      </div>

      <section className="ln-card ln-hero ln-stack" aria-labelledby="lnH1">
        <div className="ln-herogrid">
          <div>
            <span className="ln-kick">
              <span className="ln-dots" aria-hidden><b /><b /><b /><b /></span>
              {loading ? (
                <span className="ln-skel" aria-hidden />
              ) : pref ? (
                <span>{t(`Level ${ready!.level} · IELTS ${pref.targetBand} goal`, `Cấp ${ready!.level} · mục tiêu IELTS ${pref.targetBand}`)}</span>
              ) : (
                <span>{t("Path not set up", "Chưa thiết lập lộ trình")}</span>
              )}
            </span>

            {noPath ? (
              <>
                <h1 className="ln-h1" id="lnH1">
                  {t("Hello,", "Chào bạn,")}<br />
                  <em>{t("pick a level", "chọn cấp độ")}</em> {t("to begin.", "để bắt đầu.")}
                </h1>
                <p className="ln-lead">
                  {t(
                    "Pick your level and an IELTS goal, and Crucible plans your study each day. It takes about a minute.",
                    "Chọn cấp hiện tại và mục tiêu IELTS, Crucible sẽ xếp kế hoạch học mỗi ngày cho bạn. Thiết lập mất khoảng một phút."
                  )}
                </p>
                <div className="ln-acts">
                  <Link href={`${base}/typing`} className="ln-btn ghost">{t("Try Sentence typing", "Học thử Gõ câu")}</Link>
                </div>
              </>
            ) : (
              <>
                <h1 className="ln-h1" id="lnH1">
                  {t("Hello,", "Chào bạn,")}<br />
                  {loading ? (
                    <span className="ln-skel" style={{ width: "6ch" }} aria-hidden />
                  ) : next ? (
                    <>{t("today's lesson: ", "hôm nay học ")}<em>{next.pointTitle}</em>.</>
                  ) : (
                    <><em>{t("take the level-up test", "làm bài kiểm tra lên cấp")}</em>.</>
                  )}
                </h1>
                {ready && (
                  <p className="ln-lead">
                    {ready.nextChapter ? (
                      <>
                        {t("Only ", "Còn ")}<b>{t(`${ready.nextChapter.remaining} lessons`, `${ready.nextChapter.remaining} bài`)}</b>
                        {t(" left in the chapter ", " nữa là xong chương ")}<b>{ready.nextChapter.title}</b>.{" "}
                      </>
                    ) : (
                      <>{t(`You have finished every ${ready.level} lesson. `, `Bạn đã xong mọi bài cấp ${ready.level}. `)}</>
                    )}
                    {plan.length > 0 && (
                      <>
                        {t("Today's plan is about ", "Kế hoạch hôm nay khoảng ")}<b>{t(`${minutes} minutes`, `${minutes} phút`)}</b>
                        {t(`, ${planDone}/${plan.length} done.`, `, bạn đã làm được ${planDone}/${plan.length} việc.`)}
                      </>
                    )}
                  </p>
                )}
                {ready && (
                  <div className="ln-acts">
                    <Link href={nextHref} className="ln-btn wine">
                      {next ? t("Continue", "Học tiếp") : t("Take the test", "Làm bài kiểm tra")}
                      <ArrowRight aria-hidden />
                    </Link>
                    <Link href={`${base}/path`} className="ln-btn ghost">{t("View path", "Xem lộ trình")}</Link>
                  </div>
                )}
              </>
            )}
          </div>

          <div>
            {noPath ? (
              <PathSetup languageId={languageId} onSaved={() => void loadPath()} />
            ) : (
              <div className="ln-next">
                <div className="ln-next-top">
                  <span className="ln-ico" style={{ color: "var(--lw)" }}><ClipboardCheck aria-hidden /></span>
                  <div>
                    <h4>{t("Today's plan", "Kế hoạch hôm nay")}</h4>
                    <p>
                      {ready && plan.length > 0
                        ? t(`${planDone}/${plan.length} tasks · about ${minutes} min`, `${planDone}/${plan.length} việc · khoảng ${minutes} phút`)
                        : loading ? "…" : t("No tasks yet", "Chưa có việc nào")}
                    </p>
                  </div>
                </div>
                <div className="ln-next-body">
                  {plan.length > 0 ? (
                    <>
                      <div
                        className="ln-bar"
                        role="progressbar"
                        aria-valuenow={Math.round((planDone / plan.length) * 100)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={t("Today's plan", "Kế hoạch hôm nay")}
                      >
                        <i style={{ width: `${(planDone / plan.length) * 100}%` }} />
                      </div>
                      <ul className="ln-plan">{plan.map(planRow)}</ul>
                    </>
                  ) : (
                    <p className="ln-empty">
                      {loading
                        ? t("Loading…", "Đang tải…")
                        : t("Nothing planned for today. Open the path to pick a lesson.", "Hôm nay chưa xếp việc nào. Mở lộ trình để chọn một bài.")}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="ln-sec" aria-labelledby="lnH2">
        <div className="ln-card ln-sh">
          <h2 id="lnH2">{t("What to study today?", "Hôm nay học gì?")}</h2>
          <p>
            {t(
              "Seven ways to study, all logged in one progress book. A little every day is enough.",
              "Bảy chế độ học, cùng ghi vào một sổ tiến độ. Mỗi ngày một chút, đều đặn là được."
            )}
          </p>
        </div>
        <div className="ln-feats">
          {feats.map((f) => (
            <Link key={f.key} href={f.href} className={`ln-feat ${f.cls}`}>
              <span className="ln-count">{f.chip ?? "…"}</span>
              <h3>{f.title}</h3>
              <p>{f.blurb}</p>
              <span className="ln-art">{ART[f.art]}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="ln-sec" aria-labelledby="lnH3">
        <div className="ln-card ln-sh">
          <h2 id="lnH3">{t("IELTS skills", "Kỹ năng thi IELTS")}</h2>
          <p>
            {t(
              "Band estimated from the exercises you have done. A skill with none yet gets a number after one exercise.",
              "Band ước lượng từ các bài bạn đã làm. Kỹ năng chưa có bài nào thì làm một bài là có số."
            )}
          </p>
        </div>
        <div className="ln-skills">
          {bandCard("listening", `${base}/listening`, Headphones, "t-pine", "var(--lp)", t("Listening", "Nghe"))}
          {bandCard("reading", `${base}/reading`, BookOpen, "t-ginger", "var(--lgd)", t("Reading", "Đọc"))}
          {bandCard("speaking", `${base}/speaking`, Mic, "t-wine", "var(--lw)", t("Speaking", "Nói"))}
          {bandCard("writing", `${base}/writing`, PenLine, "t-clay", "var(--lc)", t("Writing", "Viết"))}
          <Link href={`${base}/mistakes`} className="ln-card ln-skill">
            <div className="top">
              <span className="ln-tile t-linen"><BookX aria-hidden /></span>
              <span
                className="ln-ring"
                style={{ "--p": clearedPct, "--c": "var(--lw)" } as CSSProperties}
                data-v={counts ? String(open) : ""}
                role="img"
                aria-label={counts ? t(`${open} to review`, `${open} câu chờ ôn`) : ""}
              />
            </div>
            <div>
              <h4>{t("Mistake book", "Sổ lỗi sai")}</h4>
              <p className="sub">
                {!counts
                  ? "…"
                  : open === 0
                    ? t("nothing to review", "chưa có câu cần ôn")
                    : t(`${open} to review`, `${open} câu chờ ôn`)}
              </p>
            </div>
          </Link>
        </div>
      </section>
    </div>
  );
}
