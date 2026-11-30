"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle, ArrowRight, BookOpen, Check, GraduationCap, Keyboard, Languages, Loader2, Pencil, Play,
} from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import {
  PATH_LEVELS, etaLabel, LESSON_MINUTES, TEST_MINUTES, TEST_PASS_SECTION, TEST_PASS_TOTAL, TEST_SECTION_SIZE,
  type LessonKind,
} from "@/lib/learningPath";
import type { PathView as View } from "@/lib/pathServer";
import { KIND_LABEL, lessonHref } from "./links";
import PathSetup, { PATH_BANDS, PATH_MINUTES } from "./PathSetup";

type Ready = Extract<View, { available: true }>;

const KIND_TILE: Record<LessonKind, { icon: typeof BookOpen; tile: string }> = {
  grammar: { icon: BookOpen, tile: "t-clay" },
  typing: { icon: Keyboard, tile: "t-wine" },
  translate: { icon: Languages, tile: "t-pine" },
};

/**
 * Lộ trình học — theo bước 7 của demo Apple Glass (kiểu aioenglish.com/lo-trinh, dựng
 * bằng kính): hero chồng lệch tint Pine (cấp, % chặng đường, số bài/số từ/phút mỗi
 * ngày), mục lục chương cạnh danh sách bài của chương đang chọn, thẻ kiểm tra lên cấp.
 * Kế hoạch hôm nay nằm ở hero Trang Tiếng Anh, không lặp ở đây.
 *
 * Số liệu: `GET /api/learning/path` (chapters, stats, percent, etaDays, test, pref).
 * `pref = null` ⇒ chưa thiết lập: hero mời chọn cấp, KHÔNG hiện 0%. Ghi cấp / band /
 * phút mỗi ngày bằng `PUT /api/learning/path` như cũ.
 */
export default function PathView({ languageId }: { languageId: string }) {
  const { t } = useLanguage();
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chapter, setChapter] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    () =>
      fetch(`/api/learning/path?languageId=${encodeURIComponent(languageId)}`)
        .then((r) => r.json())
        .then((json) => {
          if (!json.success) throw new Error(json.error || "Không đọc được lộ trình");
          setView(json.view);
          setError(null);
        })
        .catch((err) => setError(err instanceof Error ? err.message : "Không đọc được lộ trình")),
    [languageId]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (patch: { level?: string; targetBand?: string; minutesPerDay?: number }) => {
    setSaving(true);
    try {
      const res = await fetch("/api/learning/path", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ languageId, ...patch }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Không lưu được");
      setChapter(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không lưu được");
    } finally {
      setSaving(false);
    }
  };

  if (error && !view) {
    return (
      <div className="c-alert c-alert-error">
        <AlertCircle size={18} className="icon" />
        <p className="flex-1">{error}</p>
      </div>
    );
  }
  if (!view) {
    return (
      <div className="flex items-center gap-2 c-help">
        <Loader2 size={16} className="animate-spin" />
        {t("Loading…", "Đang tải…")}
      </div>
    );
  }
  if (!view.available) {
    return <p className="ln-empty">{t("This language has no grammar syllabus yet, so there is no path.", "Thứ tiếng này chưa có khung ngữ pháp nên chưa có lộ trình.")}</p>;
  }

  /* ── Chưa thiết lập: mời chọn cấp (không hiện 0%) ───────────────────── */
  if (!view.pref) {
    return (
      <div className="ln">
        <section className="ln-card ln-hero ln-stack" aria-labelledby="lnNone">
          <div className="ln-herogrid">
            <div>
              <span className="ln-kick">
                <span className="ln-dots" aria-hidden><b /><b /><b /><b /></span>
                {t("Path not set up", "Chưa thiết lập lộ trình")}
              </span>
              <h1 className="ln-h1" id="lnNone">
                {t("Pick a level for your own ", "Chọn cấp độ để có ")}<em>{t("path", "lộ trình")}</em>{t(".", " riêng.")}
              </h1>
              <p className="ln-lead">
                {t(
                  "The path runs from A1 to C1, chapter by chapter. Pick your level and Crucible works out the next lesson and your daily plan.",
                  "Lộ trình đi từ A1 đến C1, chia theo chương ngữ pháp. Chọn cấp hiện tại, Crucible tính bài tiếp theo và kế hoạch mỗi ngày."
                )}
              </p>
              <div className="ln-levels" style={{ marginTop: 22 }} aria-label={t("Levels", "Các cấp độ")}>
                {PATH_LEVELS.map((lv) => <span key={lv} className="ln-lv">{lv}</span>)}
              </div>
            </div>
            <div>
              <PathSetup languageId={languageId} onSaved={() => void load()} />
            </div>
          </div>
        </section>
      </div>
    );
  }

  const v: Ready = view;
  const pref = view.pref;
  const nextHref = v.next ? lessonHref(languageId, v.next.kind, v.next.pointId) : `/learning/languages/${languageId}/path/test`;
  const current = chapter ?? v.next?.chapterIndex ?? 1;
  const ch = v.chapters.find((c) => c.index === current) ?? v.chapters[0];
  const chaptersDone = v.chapters.filter((c) => c.done === c.total).length;
  const levelEta = etaLabel(v.etaDays);
  const finalEta = etaLabel(v.finalEtaDays);
  const levelIdx = PATH_LEVELS.indexOf(v.level);
  const base = `/learning/languages/${languageId}`;

  const test = v.test;
  const testNote = test.cooldownUntil
    ? t(`Retake after ${new Date(test.cooldownUntil).toLocaleString()}.`, `Thi lại sau ${new Date(test.cooldownUntil).toLocaleString("vi-VN")}.`)
    : test.lastScore !== null
      ? t(`Last try: ${test.lastScore}/${TEST_SECTION_SIZE * 3}.`, `Lần gần nhất: ${test.lastScore}/${TEST_SECTION_SIZE * 3}.`)
      : v.percent < 80
        ? t(`Best taken after 80% of ${v.level} (now ${v.percent}%).`, `Nên làm khi xong 80% cấp ${v.level} (hiện ${v.percent}%).`)
        : t("You are ready to try.", "Bạn đã sẵn sàng thử.");

  return (
    <div className="ln">
      {error && (
        <div className="c-alert c-alert-error" style={{ marginBottom: 12 }}>
          <AlertCircle size={18} className="icon" />
          <p className="flex-1">{error}</p>
        </div>
      )}

      {/* ── Hero: cấp, % chặng đường, ba số ───────────────────────────── */}
      <section className="ln-card ln-hero ln-stack pine" style={{ padding: 32 }} aria-label={t(`Progress in ${v.level}`, `Tiến độ cấp ${v.level}`)}>
        <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
          <div className="ln-levels" aria-label={t("Levels", "Các cấp độ")}>
            {PATH_LEVELS.map((lv, i) =>
              i === levelIdx ? (
                <span key={lv} className="ln-lv on" aria-current="true">{lv} · {t("Current", "Đang học")}</span>
              ) : (
                <button
                  key={lv}
                  type="button"
                  disabled={saving}
                  className={`ln-lv ${i < levelIdx ? "done" : ""}`}
                  onClick={() => {
                    if (window.confirm(t(`Switch the path to ${lv}?`, `Chuyển lộ trình sang cấp ${lv}?`))) void save({ level: lv });
                  }}
                >
                  {i < levelIdx && <Check aria-hidden />}
                  {lv}
                </button>
              )
            )}
          </div>
          <Link href={nextHref} className="ln-btn pine sm">
            {v.next ? t("Continue", "Học tiếp") : t("Take the test", "Làm bài kiểm tra")}
            <ArrowRight aria-hidden />
          </Link>
        </div>

        <div className="ln-prog">
          <div className="ln-big">{v.percent}%</div>
          <div>
            <p className="l">{t(`of the way through ${v.level} (≈ IELTS ${v.levelBand})`, `chặng đường hết cấp ${v.level} (≈ IELTS ${v.levelBand})`)}</p>
            <div className="ln-bar pine" role="progressbar" aria-valuenow={v.percent} aria-valuemin={0} aria-valuemax={100} aria-label={t(`Progress in ${v.level}`, `Tiến độ cấp ${v.level}`)}>
              <i style={{ width: `${v.percent}%` }} />
            </div>
            <p className="tn">{t(`Take the level-up test once you pass 80% of ${v.level}.`, `Làm bài kiểm tra lên cấp khi xong 80% cấp ${v.level}.`)}</p>
          </div>
        </div>

        <div className="ln-stats">
          <div className="ln-stat">
            <span>{t("Lessons done", "Bài đã học")}</span>
            <b>{v.stats.lessonsDone} / {v.stats.lessonsTotal}</b>
          </div>
          <div className="ln-stat">
            <span>{t("Words learned", "Từ đã học")}</span>
            {v.stats.wordsTotal ? (
              <b>{v.stats.wordsLearned} / {v.stats.wordsTotal}</b>
            ) : (
              <Link href={`${base}/vocabulary`} className="ln-stretch" style={{ display: "block", fontWeight: 800, textDecoration: "underline", marginTop: 4 }}>
                {t(`Start the ${v.level} vocabulary course`, `Mở giáo trình từ vựng ${v.level}`)}
              </Link>
            )}
          </div>
          <div className="ln-stat" style={{ position: "relative" }}>
            <span>{t("Every day", "Mỗi ngày")}</span>
            <b>{t(`${pref.minutesPerDay} min`, `${pref.minutesPerDay} phút`)}</b>
            <span>
              {t(`${levelEta.en} to finish ${v.level}`, `${levelEta.vi} tới hết ${v.level}`)}
              {v.targetLevel !== v.level && <> · {t(`IELTS ${pref.targetBand}: ${finalEta.en}`, `đích IELTS ${pref.targetBand}: ${finalEta.vi}`)}</>}
            </span>
            <button
              type="button"
              className="ln-opt"
              style={{ position: "absolute", top: 12, right: 12, height: 30 }}
              aria-expanded={editing}
              onClick={() => setEditing((e) => !e)}
            >
              <Pencil style={{ width: 14, height: 14, marginRight: 6 }} aria-hidden />
              {t("Edit", "Sửa")}
            </button>
          </div>
        </div>

        {editing && (
          <div className="ln-edit">
            <div>
              <b>{t("Minutes a day", "Phút mỗi ngày")}</b>
              <div className="opts">
                {PATH_MINUTES.map((m) => (
                  <button key={m} type="button" disabled={saving} aria-pressed={pref.minutesPerDay === m} onClick={() => void save({ minutesPerDay: m })} className={`ln-opt ${pref.minutesPerDay === m ? "on" : ""}`}>
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <b>{t("IELTS target", "Mục tiêu IELTS")}</b>
              <div className="opts">
                {PATH_BANDS.map((b) => (
                  <button key={b} type="button" disabled={saving} aria-pressed={pref.targetBand === b} onClick={() => void save({ targetBand: b })} className={`ln-opt ${pref.targetBand === b ? "on" : ""}`}>
                    {b}
                  </button>
                ))}
              </div>
            </div>
            <p className="ln-empty">
              {t(
                "Estimate from the lessons left, assuming about 60% of your daily time goes to the path.",
                "Ước lượng từ số bài còn lại, giả định khoảng 60% thời gian mỗi ngày dành cho lộ trình."
              )}
            </p>
          </div>
        )}
      </section>

      {/* ── Mục lục + chương ─────────────────────────────────────────── */}
      <div className="ln-pgrid">
        <div className="ln-card ln-toc">
          <p className="tcap">{t(`${v.level} contents · ${chaptersDone}/${v.chapters.length} chapters done`, `Mục lục ${v.level} · xong ${chaptersDone}/${v.chapters.length} chương`)}</p>
          <div className="ln-toclist">
            {v.chapters.map((c) => {
              const active = c.index === ch.index;
              const full = c.done === c.total;
              return (
                <button key={c.id} type="button" className={active ? "on" : full ? "ok" : ""} aria-current={active ? "true" : undefined} onClick={() => setChapter(c.index)}>
                  <span className="n">{c.index}</span>
                  {c.title}
                  <span className="f">{c.done}/{c.total}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="ln-card">
          <div className="ln-chhd">
            <div>
              <p>{t(`Chapter ${ch.index} / ${v.chapters.length}`, `Chương ${ch.index} / ${v.chapters.length}`)}</p>
              <h3>{ch.title}</h3>
            </div>
            <span className="ln-tag">{t(`${ch.done}/${ch.total} lessons done`, `${ch.done}/${ch.total} bài đã học`)}</span>
          </div>
          <ul className="ln-lessons">
            {ch.lessons.map((l) => {
              const isNext = v.next?.key === l.key;
              const label = KIND_LABEL[l.kind];
              const { icon: Icon, tile } = KIND_TILE[l.kind];
              const href = lessonHref(languageId, l.kind, l.pointId);
              return (
                <li key={l.key} className={`ln-lesson ${isNext ? "cur" : ""}`}>
                  {l.done ? (
                    <span className="ln-chk ok" aria-hidden><Check /></span>
                  ) : isNext ? (
                    <span className="ln-chk go" aria-hidden><Play /></span>
                  ) : (
                    <span className="ln-chk no" aria-hidden />
                  )}
                  <span className={`ln-tile sm ${tile}`} aria-hidden><Icon /></span>
                  <div>
                    <p className="k">{t(label[0], label[1])}{isNext ? ` · ${t("up next", "tiếp theo")}` : ""}</p>
                    <Link href={href} className="ln-stretch ttl">{l.pointTitle}</Link>
                  </div>
                  {isNext ? (
                    <Link href={href} className="ln-btn wine sm" style={{ marginLeft: "auto" }}>{t("Start", "Học")}</Link>
                  ) : (
                    <span className="min">
                      {!l.done && l.total > 0 && l.cleared > 0
                        ? `${l.cleared}/${l.total}`
                        : t(`${LESSON_MINUTES[l.kind]} min`, `${LESSON_MINUTES[l.kind]} phút`)}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* ── Kiểm tra lên cấp ─────────────────────────────────────────── */}
      <section className="ln-sec">
        <div className="ln-card ln-stack ln-test">
          <span className="ln-ico" style={{ width: 56, height: 56, borderRadius: 16, color: "var(--lw)" }}>
            <GraduationCap style={{ width: 28, height: 28 }} aria-hidden />
          </span>
          <div className="tx">
            <h3>
              {v.nextLevel
                ? t(`Level-up test ${v.level} → ${v.nextLevel}`, `Bài kiểm tra lên cấp ${v.level} → ${v.nextLevel}`)
                : t("Level-up test", "Bài kiểm tra lên cấp")}
            </h3>
            <p>
              {t(
                `${TEST_SECTION_SIZE * 3} questions · ${TEST_MINUTES} minutes · pass with ${TEST_PASS_TOTAL}/${TEST_SECTION_SIZE * 3} and at least ${TEST_PASS_SECTION}/${TEST_SECTION_SIZE} in each part.`,
                `${TEST_SECTION_SIZE * 3} câu · ${TEST_MINUTES} phút · đạt khi ${TEST_PASS_TOTAL}/${TEST_SECTION_SIZE * 3} và mỗi phần ít nhất ${TEST_PASS_SECTION}/${TEST_SECTION_SIZE}.`
              )}{" "}
              {testNote}
            </p>
          </div>
          <Link href={`${base}/path/test`} className="ln-btn ghost">
            {test.openTestId ? t("Resume", "Làm tiếp") : t("Take it", "Làm bài")}
          </Link>
        </div>
      </section>
    </div>
  );
}
