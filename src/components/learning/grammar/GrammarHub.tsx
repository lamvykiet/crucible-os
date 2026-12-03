"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, AlertCircle, Check, RotateCcw, PlayCircle, Search, ChevronDown, BookOpen } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { dueSet } from "@/lib/grammar/course";
import { tenseGridFor, TENSE_TIMES, TENSE_ASPECTS } from "@/lib/grammar/tenseGrid";
import type { PointProgress } from "@/lib/grammar/progressServer";
import { grammarPaths, useGrammarHub, type PointInfo } from "./useGrammarHub";
import { RungMeter, useLevelName } from "./ui";

type Tab = "path" | "core";

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

/**
 * Trang chính phần Ngữ pháp, theo cách tổ chức của aioenglish.com/ngu-phap:
 *   - "X/Y điểm đã nắm" (bậc ≥ 2) và nút "Học tiếp" / "Tiếp tục"
 *   - tab Theo lộ trình: cấp → chương (họ ngữ pháp) → điểm, mỗi điểm có câu ví
 *     dụ, thước 3 bậc và nhãn Đang học / Cần ôn / Đã biết; các cấp khác mở tự do
 *   - tab Ngữ pháp cốt lõi: bảng 12 thì + các chủ đề (nhóm) học A→Z
 */
export default function GrammarHub({ languageId, langCode, initialTab }: { languageId: string; langCode: string; initialTab: Tab }) {
  const { t } = useLanguage();
  const router = useRouter();
  const levelName = useLevelName();
  const paths = grammarPaths(languageId);
  const { data, points, error, loading } = useGrammarHub(langCode, languageId);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [openLevel, setOpenLevel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  const progress = useMemo(() => data?.progress ?? {}, [data]);
  const rungOf = (id: string) => progress[id]?.rung ?? 0;

  // Điểm "hiện tại": bài hướng dẫn đang dở gần nhất; không có thì điểm đầu chưa nắm từ cấp của người học.
  const current = useMemo(() => {
    if (!data) return null;
    const open = Object.entries(progress)
      .filter(([id, p]) => p.inProgress && points.has(id))
      .sort(([, a], [, b]) => Date.parse(b.updatedAt ?? "0") - Date.parse(a.updatedAt ?? "0"));
    if (open.length) return { id: open[0][0], resume: true };
    const startAt = data.userLevel ? data.order.findIndex((id) => points.get(id)?.level === data.userLevel) : 0;
    const from = [...data.order.slice(Math.max(0, startAt)), ...data.order.slice(0, Math.max(0, startAt))];
    const id = from.find((x) => (progress[x]?.rung ?? 0) < 2);
    return id ? { id, resume: false } : null;
  }, [data, progress, points]);

  const due = useMemo(() => dueSet(progress, current?.id ?? null), [progress, current]);

  if (loading && !data) {
    return <div className="flex items-center gap-2 c-help"><Loader2 size={16} className="animate-spin" /> {t("Loading…", "Đang tải…")}</div>;
  }
  if (error || !data) {
    return (
      <div className="c-alert c-alert-error">
        <AlertCircle size={18} className="icon" />
        <p>{error ?? t("Couldn't load the grammar list.", "Không tải được danh sách ngữ pháp.")}</p>
      </div>
    );
  }
  if (!data.families.length) {
    return <p className="c-help">{t("Grammar for this language is still being written.", "Phần ngữ pháp cho thứ tiếng này đang được soạn.")}</p>;
  }

  const all = [...points.values()];
  const masteredAll = all.filter((p) => rungOf(p.id) >= 2).length;
  const curInfo = current ? points.get(current.id) : null;
  const level = openLevel ?? curInfo?.level ?? data.levels[0];
  const levelPoints = (lv: string) => all.filter((p) => p.level === lv);
  const masteredIn = (lv: string) => levelPoints(lv).filter((p) => rungOf(p.id) >= 2).length;

  const flagOf = (id: string) =>
    id === current?.id ? { label: t("Studying", "Đang học"), cls: "c-chip-solid" }
    : due.has(id) ? { label: t("Review due", "Cần ôn"), cls: "c-chip-warning" }
    : progress[id]?.known ? { label: t("Known", "Đã biết"), cls: "c-chip-success" }
    : null;

  const pointRow = (p: PointInfo) => {
    const pr: PointProgress | undefined = progress[p.id];
    const r = pr?.rung ?? 0;
    const flag = flagOf(p.id);
    return (
      <li key={p.id}>
        <Link
          href={paths.point(p.id)}
          aria-current={p.id === current?.id ? "step" : undefined}
          className={`flex items-start gap-2.5 rounded-xl p-2.5 -mx-1 hover:bg-[var(--color-surface-2)] ${p.id === current?.id ? "bg-[var(--color-surface-2)]" : ""}`}
        >
          <span className="w-4 flex-none pt-0.5">
            {due.has(p.id) && p.id !== current?.id ? (
              <RotateCcw size={14} className="text-[var(--color-warning)]" />
            ) : r >= 2 ? (
              <Check size={14} className="text-[var(--color-success)]" />
            ) : null}
          </span>
          <span className="flex-1 min-w-0">
            <span className="block font-medium leading-snug">{p.title}</span>
            {data.samples[p.id] && <span className="block c-help truncate">{data.samples[p.id]}</span>}
          </span>
          <span className="flex flex-col items-end gap-1 flex-none">
            {flag && <span className={`c-chip ${flag.cls} text-xs`}>{flag.label}</span>}
            <RungMeter rung={r} open={Boolean(pr?.inProgress) && r === 0} />
          </span>
        </Link>
      </li>
    );
  };

  // ── Tìm kiếm ──────────────────────────────────────────────────────────────
  const query = fold(q.trim());
  const hits = query ? all.filter((p) => fold(`${p.title} ${p.groupTitle} ${p.familyTitle}`).includes(query)).slice(0, 40) : [];

  // ── Chương của cấp đang mở: mỗi họ ngữ pháp có điểm ở cấp đó là một chương ──
  const chapters = data.families
    .map((f) => ({ id: f.id, title: f.title, items: f.groups.flatMap((g) => g.points).filter((p) => p.level === level).map((p) => points.get(p.id)!) }))
    .filter((c) => c.items.length);
  const firstIncomplete = chapters.find((c) => c.items.some((p) => rungOf(p.id) < 2))?.id;
  const isOpen = (cid: string, items: PointInfo[]) =>
    toggled[`${level}:${cid}`] ?? (cid === firstIncomplete || items.some((p) => p.id === current?.id));

  // ── Chủ đề cho tab cốt lõi ────────────────────────────────────────────────
  const topicRow = (groupId: string) => {
    for (const f of data.families) {
      for (const g of f.groups) {
        if (g.id !== groupId) continue;
        const lv = data.levels;
        const ps = [...g.points].sort((a, b) => lv.indexOf(a.level) - lv.indexOf(b.level));
        const rung = ps.length ? Math.min(...ps.map((p) => rungOf(p.id))) : 0;
        const range = ps.length ? (ps[0].level === ps.at(-1)!.level ? ps[0].level : `${ps[0].level}–${ps.at(-1)!.level}`) : "";
        return { id: g.id, title: g.title, n: ps.length, rung, range, ids: ps.map((p) => p.id) };
      }
    }
    return null;
  };
  const topicMark = (ids: string[]) =>
    ids.some((id) => due.has(id)) ? "review" : ids.some((id) => id === current?.id) ? "current" : null;

  const grid = tenseGridFor(langCode);
  const topicCount = data.families.reduce((s, f) => s + f.groups.length, 0);

  return (
    <div className="space-y-6">
      {/* Đầu trang: đã nắm + Học tiếp + cần ôn */}
      <section className="c-card p-6 md:p-8 space-y-4">
        <p className="c-stat-label tabular-nums">{t(`${masteredAll}/${all.length} points mastered`, `${masteredAll}/${all.length} điểm đã nắm`)}</p>
        {curInfo ? (
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <p className="c-card-kicker">{current?.resume ? t("Continue", "Tiếp tục") : t("Up next", "Học tiếp")} · {curInfo.level}</p>
              <h2 className="c-h3">{curInfo.title}</h2>
              {data.samples[curInfo.id] && <p className="c-help">{data.samples[curInfo.id]}</p>}
            </div>
            <Link href={paths.point(curInfo.id)} className="c-btn c-btn-primary">
              <PlayCircle size={16} /> {current?.resume ? t("Continue", "Tiếp tục") : t("Keep learning", "Học tiếp")}
            </Link>
          </div>
        ) : (
          <p>{t("You've got every point in the list. Keep them fresh with reviews.", "Bạn đã nắm mọi điểm trong danh sách. Ôn đều để giữ nhé.")}</p>
        )}
        {due.size > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => router.push(paths.review([...due].slice(0, 5)))} className="c-btn c-btn-secondary c-btn-sm">
              <RotateCcw size={14} /> {t(`Review ${Math.min(due.size, 5)} points due`, `Ôn ${Math.min(due.size, 5)} điểm cần ôn`)}
            </button>
            <span className="c-help">{t("5 questions each, no hints", "Mỗi điểm 5 câu, không gợi ý")}</span>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="c-seg" role="tablist">
          <button role="tab" aria-selected={tab === "path"} className={`c-seg-opt ${tab === "path" ? "active" : ""}`} onClick={() => { setTab("path"); router.replace(paths.hub("path"), { scroll: false }); }}>
            {t("By level", "Theo lộ trình")}
          </button>
          <button role="tab" aria-selected={tab === "core"} className={`c-seg-opt ${tab === "core" ? "active" : ""}`} onClick={() => { setTab("core"); router.replace(paths.hub("core"), { scroll: false }); }}>
            {t("Core grammar", "Ngữ pháp cốt lõi")} <span className="c-badge">{topicCount}</span>
          </button>
        </div>
        <label className="relative flex-1 min-w-[200px] max-w-sm">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-faint)]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} className="c-input w-full pl-9" placeholder={t("Search grammar points…", "Tìm điểm ngữ pháp…")} aria-label={t("Search", "Tìm")} />
        </label>
      </div>

      {query ? (
        <section className="c-card p-5 space-y-2">
          <p className="c-stat-label">{t(`${hits.length} results`, `${hits.length} kết quả`)}</p>
          <ul>{hits.map((p) => pointRow(p))}</ul>
        </section>
      ) : tab === "path" ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="c-h3">{level}{levelName(level) ? ` · ${levelName(level)}` : ""}</h2>
            <span className="c-stat-label tabular-nums">{t(`${masteredIn(level)}/${levelPoints(level).length} mastered`, `${masteredIn(level)}/${levelPoints(level).length} đã nắm`)}</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {chapters.map((c, i) => {
              const open = isOpen(c.id, c.items);
              const done = c.items.filter((p) => rungOf(p.id) >= 2).length;
              return (
                <section key={c.id} className="c-card p-5 space-y-2">
                  <button
                    className="w-full flex items-start justify-between gap-2 text-left"
                    onClick={() => setToggled((s) => ({ ...s, [`${level}:${c.id}`]: !open }))}
                    aria-expanded={open}
                  >
                    <span>
                      <span className="c-stat-label">{t(`Chapter ${i + 1}`, `Chương ${i + 1}`)} · {done}/{c.items.length}</span>
                      <span className="block font-semibold">{c.title}</span>
                    </span>
                    <ChevronDown size={16} className={`md:hidden flex-none mt-1 transition-transform ${open ? "rotate-180" : ""}`} />
                  </button>
                  <ul className={`${open ? "block" : "hidden"} md:block`}>
                    {c.items.map((p) => pointRow(p))}
                  </ul>
                </section>
              );
            })}
          </div>

          <section className="space-y-2">
            <p className="c-card-kicker">
              {data.levels.indexOf(level) === 0 ? t("Next levels.", "Các cấp tiếp theo.") : t("Other levels.", "Các cấp khác.")}
            </p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {data.levels.filter((lv) => lv !== level && levelPoints(lv).length).map((lv) => (
                <li key={lv} className="c-card p-4 flex items-center justify-between gap-3">
                  <span>
                    <span className="font-semibold">{lv}{levelName(lv) ? ` · ${levelName(lv)}` : ""}</span>
                    <span className="block c-help tabular-nums">{t(`${masteredIn(lv)}/${levelPoints(lv).length} mastered`, `${masteredIn(lv)}/${levelPoints(lv).length} đã nắm`)}</span>
                  </span>
                  <button className="c-btn c-btn-secondary c-btn-sm" onClick={() => { setOpenLevel(lv); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                    {t(`Open ${lv}`, `Mở cấp ${lv}`)}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : (
        <div className="space-y-8">
          {grid && (
            <section className="space-y-3">
              <h2 className="c-h3">{t("The 12 tenses", "Mười hai thì")}</h2>
              <div className="space-y-3">
                {TENSE_TIMES.map((time) => {
                  const row = grid[time.id];
                  return (
                    <div key={time.id} className="space-y-2">
                      <p className="c-stat-label">{t(time.en, time.vi)}</p>
                      <div className="grid gap-2 grid-cols-2 lg:grid-cols-4">
                        {TENSE_ASPECTS.map((a) => {
                          const cell = row[a.id];
                          const topic = cell?.kind === "topic" ? topicRow(cell.id) : null;
                          const pt = cell?.kind === "point" ? points.get(cell.id) : null;
                          if (!topic && !pt) {
                            return <div key={a.id} className="c-card p-4 opacity-60"><p className="font-semibold">{t(a.en, a.vi)}</p><p className="c-help">{t("No lesson yet", "Chưa có bài")}</p></div>;
                          }
                          const ids = topic ? topic.ids : [pt!.id];
                          const rung = topic ? topic.rung : rungOf(pt!.id);
                          const mark = topicMark(ids);
                          return (
                            <Link key={a.id} href={topic ? paths.topicLearn(topic.id) : paths.point(pt!.id)} className="c-card p-4 space-y-1.5 hover:ring-2 hover:ring-[var(--acc)]">
                              <p className="font-semibold leading-snug">{t(a.en, a.vi)}</p>
                              <p className="c-help">{t(`${time.en} ${a.en.toLowerCase()}`, `${time.vi} ${a.vi.toLowerCase()}`)}</p>
                              <p className="c-help">{topic ? `${topic.range} · ${t(`${topic.n} points`, `${topic.n} điểm`)}` : pt!.level}</p>
                              <span className="flex items-center justify-between gap-2">
                                <RungMeter rung={rung} />
                                {mark === "review" && <span className="c-chip c-chip-warning text-xs">{t("Review", "Cần ôn")}</span>}
                                {mark === "current" && <span className="c-chip c-chip-solid text-xs">{t("Studying", "Đang học")}</span>}
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {data.families.map((f) => (
              <section key={f.id} className="c-card p-5 space-y-2">
                <p className="font-semibold">{f.title}{data.bookFamilyIds.includes(f.id) ? ` · ${t("from your book", "từ sách")}` : ""}</p>
                <ul className="space-y-1">
                  {f.groups.map((g) => {
                    const row = topicRow(g.id)!;
                    const mark = topicMark(row.ids);
                    return (
                      <li key={g.id} className="flex items-center gap-2 rounded-xl p-2 -mx-1 hover:bg-[var(--color-surface-2)]">
                        <Link href={paths.topicLearn(g.id)} className="flex-1 min-w-0">
                          <span className="block font-medium leading-snug">{g.title}</span>
                          <span className="block c-help">{row.range} · {t(`${row.n} points`, `${row.n} điểm`)}</span>
                        </Link>
                        {mark === "review" && <span className="c-chip c-chip-warning text-xs">{t("Review", "Cần ôn")}</span>}
                        {mark === "current" && <span className="c-chip c-chip-solid text-xs">{t("Studying", "Đang học")}</span>}
                        <RungMeter rung={row.rung} />
                        <Link href={paths.topic(g.id)} className="c-btn c-btn-tertiary c-btn-sm c-btn-icon" aria-label={t(`Notes: ${g.title}`, `Tài liệu: ${g.title}`)}>
                          <BookOpen size={14} />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
