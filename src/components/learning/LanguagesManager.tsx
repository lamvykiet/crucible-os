"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Loader2, AlertCircle, Trash2, Pencil, Check, Flame, ArrowRight } from "lucide-react";
import { LangCrumb } from "@/components/learning/english/LangCrumb";
import { useLanguage } from "@/lib/LanguageContext";
import type { LanguagePreset } from "@/lib/languagePresets";
import type { PhoneticSystem, Script } from "@/lib/languagePresets";

interface LanguageRow {
  id: string;
  code: string;
  name: string;
  nativeName: string | null;
  script: Script;
  phoneticSystem: PhoneticSystem;
  hasTones: boolean;
  toneCount: number;
  levelScale: string;
  active: boolean;
  deckCount: number;
  itemCount: number;
  /** Điểm tích luỹ trên mọi kỹ năng của thứ tiếng này. */
  xp: number;
  /** Đã động tới bao nhiêu kỹ năng. */
  skillsTouched: number;
  lastPracticedAt: string | null;
  /** Tên tiếng Anh của mẫu có sẵn; tiếng tự khai báo thì null. */
  nameEn: string | null;
  /** Số ngày học liên tiếp tới hôm nay (giờ VN). */
  streak: number;
  /** Chuỗi đã đứt thì đây là độ dài chuỗi tính tới lần học cuối. */
  lostStreak: number;
  /** Lần cuối có hoạt động học thứ tiếng này, trên mọi kỹ năng. */
  lastActiveAt: string | null;
}

/** Số ngày lịch từ `iso` tới hôm nay (giờ máy). */
function daysSince(iso: string): number {
  const a = new Date(iso);
  const b = new Date();
  const da = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const db = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.max(0, Math.round((db - da) / 86_400_000));
}

/**
 * "hôm nay" / "3 ngày trước" — người học cần biết "lâu chưa" chứ không cần
 * ngày chính xác. Quá hai tuần thì hiện dd/mm vì lúc đó số ngày đã mất nghĩa.
 */
function lastSeen(iso: string | null, t: (en: string, vi: string) => string) {
  if (!iso) return null;
  const days = daysSince(iso);
  if (days <= 0) return t("today", "hôm nay");
  if (days === 1) return t("yesterday", "hôm qua");
  if (days <= 14) return t(`${days} days ago`, `${days} ngày trước`);
  return ddmm(iso);
}

// Tự ghép dd/mm — `toLocaleDateString("vi-VN")` của Chrome cho "26-09".
function ddmm(iso: string) {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Chữ mẫu lớn trên thẻ — mỗi thứ tiếng một câu chào / chữ đặc trưng. Mã lạ thì dùng tên bản ngữ. */
const SAMPLE: Record<string, { glyph: string; tone: string }> = {
  en: { glyph: "Aa", tone: "t-pine" },
  cmn: { glyph: "你好", tone: "t-wine" },
  yue: { glyph: "廣東話", tone: "t-clay" },
  ko: { glyph: "안녕", tone: "t-slate" },
  "cmn-TW": { glyph: "華語", tone: "t-wine" },
  ja: { glyph: "日本語", tone: "t-pine" },
  fr: { glyph: "Bonjour", tone: "t-ginger" },
  de: { glyph: "Hallo", tone: "t-moss" },
};
const TONES = ["t-pine", "t-wine", "t-ginger", "t-clay", "t-slate", "t-moss"];
const PHONETIC: Record<PhoneticSystem, string> = { ipa: "IPA", pinyin: "Pinyin", jyutping: "Jyutping", romaja: "Romaja", zhuyin: "Chú âm", kana: "Kana" };

interface PathInfo { level: string; percent: number; done: number; total: number }

/** Cách đọc + số thanh điệu của một thứ tiếng: "IPA" · "Pinyin, 4 thanh điệu". */
function notation(r: Pick<LanguageRow, "phoneticSystem" | "hasTones" | "toneCount">, t: (en: string, vi: string) => string) {
  const base = PHONETIC[r.phoneticSystem] ?? "";
  return r.hasTones && r.toneCount > 0 ? `${base}, ${t(`${r.toneCount} tones`, `${r.toneCount} thanh điệu`)}` : base;
}

/**
 * Chọn và quản lý các thứ tiếng đang học.
 *
 * Không tự chèn sẵn thứ tiếng nào — chỉ gợi ý những mẫu chưa thêm, người dùng
 * bấm mới tạo. Mỗi thứ tiếng mang theo quy ước riêng (hệ phiên âm, thanh điệu,
 * kiểu chữ), và những quy ước đó quyết định các màn sau hiện ô gì, bật phần
 * luyện nào — chứ không phải viết cứng theo tiếng Anh.
 *
 * Bố cục theo bản redesign đã duyệt (thiet-ke/apple-glass/ngon-ngu-danh-sach.html):
 * hero "quay lại học" → Đang học (đã có lần học) → Chưa bắt đầu (chưa có lần học
 * hoặc mẫu chưa thêm). Chỉ hiện số có thật: cấp + % lộ trình lấy từ
 * `/api/learning/path`, chuỗi ngày từ `/api/learning/languages`.
 */
export default function LanguagesManager() {
  const { t, language } = useLanguage();
  const router = useRouter();

  /**
   * Chế độ sửa danh sách.
   *
   * Nút Xoá KHÔNG nằm sẵn trên thẻ. Thẻ là lối vào môn học, mà lối vào thì bị
   * chạm rất nhiều lần mỗi ngày — đặt một nút không hoàn tác được ngay cạnh đó
   * là sớm muộn cũng có lần bấm nhầm. Muốn bỏ một thứ tiếng thì phải bật chế độ
   * này trước, tức là một hành động có chủ ý.
   */
  const [editing, setEditing] = useState(false);

  const [languages, setLanguages] = useState<LanguageRow[]>([]);
  const [presets, setPresets] = useState<LanguagePreset[]>([]);
  const [paths, setPaths] = useState<Record<string, PathInfo>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/learning/languages", { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        if (!json?.success) throw new Error(json?.error || "Không tải được danh sách");
        setLanguages(json.languages);
        setPresets(json.presets);
        setError(null);
        // Cấp + % lộ trình chỉ có với thứ tiếng đã học và đã chọn cấp — không có thì không hiện.
        (json.languages as LanguageRow[])
          .filter((l) => l.lastActiveAt)
          .forEach((l) => {
            fetch(`/api/learning/path?languageId=${l.id}`, { signal: controller.signal })
              .then((r) => r.json())
              .then((p) => {
                const v = p?.view;
                if (controller.signal.aborted || !p?.success || !v?.available || !v.pref || !v.stats?.lessonsTotal) return;
                setPaths((prev) => ({
                  ...prev,
                  [l.id]: { level: v.level, percent: v.percent, done: v.stats.lessonsDone, total: v.stats.lessonsTotal },
                }));
              })
              .catch(() => {});
          });
      })
      .catch((err) => {
        if (err.name !== "AbortError") setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [reloadKey]);

  /** Thêm thứ tiếng từ mẫu rồi vào thẳng trang của nó. */
  const add = async (preset: LanguagePreset) => {
    setBusy(preset.code);
    setError(null);
    try {
      const res = await fetch("/api/learning/languages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: preset.code }),
      });
      const json = await res.json();
      if (!json?.success) throw new Error(json?.error || "Không thêm được");
      if (json.language?.id) router.push(`/learning/languages/${json.language.id}`);
      else setReloadKey((k) => k + 1);
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  };

  const remove = async (row: LanguageRow) => {
    const warning = row.deckCount
      ? t(
          `Remove ${row.name}? Its ${row.deckCount} decks go too — the words themselves stay in your term bank.`,
          `Bỏ ${row.name}? ${row.deckCount} bộ thẻ của nó sẽ mất theo — các từ vẫn còn trong kho thuật ngữ.`
        )
      : t(`Remove ${row.name}?`, `Bỏ ${row.name}?`);
    if (!window.confirm(warning)) return;

    setBusy(row.id);
    await fetch(`/api/learning/languages?id=${row.id}`, { method: "DELETE" }).catch(() => {});
    setBusy(null);
    setReloadKey((k) => k + 1);
  };

  const label = (r: LanguageRow) => (language === "vi" ? r.name : r.nameEn ?? r.name);
  /** Tên dùng giữa câu: "tiếng Anh" (tiếng Việt viết thường chữ đầu), "English". */
  const inline = (r: LanguageRow) => {
    const n = label(r);
    return language === "vi" ? n.charAt(0).toLowerCase() + n.slice(1) : n;
  };

  // Đang học = đã có ít nhất một lần học; gần nhất xếp trước.
  const started = languages
    .filter((l) => l.lastActiveAt)
    .sort((a, b) => (b.lastActiveAt as string).localeCompare(a.lastActiveAt as string));
  const idle = languages.filter((l) => !l.lastActiveAt);
  const notStarted = idle.length + presets.length;
  const latest = started[0] ?? null;
  const gap = latest ? daysSince(latest.lastActiveAt as string) : 0;

  const best = languages.reduce<LanguageRow | null>((m, l) => (l.streak > (m?.streak ?? 0) ? l : m), null);
  const lost = languages.reduce<LanguageRow | null>((m, l) => (l.lostStreak > (m?.lostStreak ?? 0) ? l : m), null);

  const editBtn =
    languages.length > 0 ? (
      <button
        onClick={() => setEditing((on) => !on)}
        className={`c-btn c-btn-sm ed ${editing ? "c-btn-primary" : "c-btn-tertiary"}`}
      >
        {editing ? <Check size={15} /> : <Pencil size={15} />}
        {editing ? t("Done", "Xong") : t("Edit list", "Sửa danh sách")}
      </button>
    ) : null;

  const card = (row: LanguageRow, i: number, kind: "started" | "idle") => {
    const s = SAMPLE[row.code];
    const p = paths[row.id];
    const seen = lastSeen(row.lastActiveAt, t);
    return (
      <article key={row.id} className={`ln-lg ${s?.tone ?? TONES[i % TONES.length]}`}>
        {/* Cả thẻ là lối vào (link phủ kín, HTML hợp lệ — nút Xoá không lồng trong <a>). */}
        {!editing && (
          <Link
            href={`/learning/languages/${row.id}`}
            aria-label={t(`Open ${label(row)}`, `Mở ${label(row)}`)}
            className="ln-stretch"
          />
        )}
        <div className="tp">
          <span className="gl">{s?.glyph ?? row.nativeName ?? label(row)}</span>
          {kind === "started" && p && <span className="tg">{t(`Level ${p.level}`, `Cấp ${p.level}`)}</span>}
        </div>
        <h3>{label(row)}</h3>
        <p className="sb">{[row.nativeName !== label(row) ? row.nativeName : null, notation(row, t)].filter(Boolean).join(" · ")}</p>
        {kind === "started" && p && p.done > 0 && (
          <>
            <div className="ln-bar" role="img" aria-label={`${p.percent}%`}><i style={{ width: `${p.percent}%` }} /></div>
            <p className="sb">{t(`${p.done}/${p.total} path lessons`, `${p.done}/${p.total} bài lộ trình`)}</p>
          </>
        )}
        <div className="ft">
          <span>
            {kind === "started" && seen
              ? `${t("Last studied", "Học lần cuối")} ${seen}`
              : t("Not started", "Chưa bắt đầu")}
          </span>
          {!editing && (
            <span className="go">
              {kind === "started" ? t("Continue", "Học tiếp") : t("Start", "Bắt đầu")}
              <ArrowRight size={14} aria-hidden />
            </span>
          )}
        </div>
        {/* Chỉ có trong chế độ sửa. Vùng chạm 44px. */}
        {editing && (
          <button
            onClick={() => remove(row)}
            disabled={busy === row.id}
            title={t("Remove", "Bỏ khỏi danh sách")}
            aria-label={t(`Remove ${row.name}`, `Bỏ ${row.name} khỏi danh sách`)}
            className="rm"
          >
            {busy === row.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
          </button>
        )}
      </article>
    );
  };

  const presetCard = (p: LanguagePreset, i: number) => {
    const s = SAMPLE[p.code];
    return (
      <article key={p.code} className={`ln-lg ${s?.tone ?? TONES[(i + 3) % TONES.length]}`}>
        <button
          onClick={() => add(p)}
          disabled={busy === p.code}
          aria-label={t(`Start ${p.nameEn}`, `Bắt đầu ${p.name}`)}
          className="ln-stretch"
         
        />
        <span className="gl">{s?.glyph ?? p.nativeName}</span>
        <h3>{language === "vi" ? p.name : p.nameEn}</h3>
        <p className="sb">{[p.nativeName !== (language === "vi" ? p.name : p.nameEn) ? p.nativeName : null, notation(p, t)].filter(Boolean).join(" · ")}</p>
        <div className="ft">
          <span>{t("Not started", "Chưa bắt đầu")}</span>
          <span className="go">
            {busy === p.code ? <Loader2 size={14} className="animate-spin" /> : null}
            {t("Start", "Bắt đầu")}
          </span>
        </div>
      </article>
    );
  };

  return (
    <div className="ln">
      <div className="ln-top">
        <LangCrumb items={[{ label: t("Learning", "Học tập"), href: "/learning" }, { label: t("Languages", "Ngôn ngữ") }]} />
      </div>

      {error && (
        <div className="c-alert c-alert-error" style={{ marginBottom: 16 }}>
          <AlertCircle size={18} className="icon" />
          <span className="flex-1">{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-40 gap-3 text-[var(--label2)]">
          <Loader2 size={20} className="animate-spin" />
          <span className="font-bold text-sm">{t("Loading...", "Đang tải...")}</span>
        </div>
      ) : (
        <>
          <section className="ln-card ln-hero ln-stack" aria-labelledby="lnH1">
            <div className="ln-herogrid">
              <div>
                <span className="ln-kick">
                  <span className="ln-dots" aria-hidden><b /><b /><b /><b /></span>
                  <span>
                    {started.length === 0
                      ? t("No language studied yet", "Chưa học thứ tiếng nào")
                      : t(`${started.length} studied`, `${started.length} thứ tiếng đã học`)}
                    {started.length > 0 && notStarted > 0 && ` · ${t(`${notStarted} not started`, `${notStarted} chưa bắt đầu`)}`}
                  </span>
                </span>

                {latest ? (
                  <>
                    <h1 className="ln-h1" id="lnH1">
                      {gap >= 2 ? (
                        <>{t(`${gap} days away,`, `Đã ${gap} ngày,`)}<br />{t("back to ", "quay lại với ")}<em>{inline(latest)}</em>.</>
                      ) : (
                        <>{t("Keep going with ", "Hôm nay học tiếp ")}<em>{inline(latest)}</em>{t(" today.", ".")}</>
                      )}
                    </h1>
                    <p className="ln-lead">
                      {started.slice(0, 2).map((l, i) => (
                        <span key={l.id}>
                          {i === 0
                            ? t(`You last studied ${inline(l)} on `, `Lần cuối bạn học ${inline(l)} là `)
                            : t(`, ${inline(l)} on `, `, ${inline(l)} là `)}
                          <b>{lastSeen(l.lastActiveAt, t) === t("today", "hôm nay") ? t("today", "hôm nay") : ddmm(l.lastActiveAt as string)}</b>
                        </span>
                      ))}
                      .{" "}
                      {best && best.streak > 0
                        ? t(`Your streak is ${best.streak} days — keep it going.`, `Chuỗi đang ${best.streak} ngày, giữ nhé.`)
                        : t("A short session today starts a new streak.", "Học một bài hôm nay là bắt đầu lại chuỗi ngày.")}
                    </p>
                    <div className="ln-acts">
                      <Link href={`/learning/languages/${latest.id}`} className="ln-btn wine">
                        {t(`Study ${label(latest)}`, `Học ${inline(latest)}`)}
                        <ArrowRight aria-hidden />
                      </Link>
                      {(started.length > 1 || notStarted > 0) && (
                        <a href="#lnList" className="ln-btn ghost">{t("Pick another language", "Chọn thứ tiếng khác")}</a>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <h1 className="ln-h1" id="lnH1">
                      {t("Pick your ", "Chọn ")}<em>{t("first language", "thứ tiếng đầu tiên")}</em>{t(" to begin.", " để bắt đầu.")}
                    </h1>
                    <p className="ln-lead">
                      {t(
                        "Each language brings its own writing system, reading notation and tones. Crucible sets them up for you.",
                        "Mỗi thứ tiếng có hệ chữ, cách đọc và thanh điệu riêng, Crucible tự đặt sẵn cho bạn."
                      )}
                    </p>
                    {notStarted > 0 && (
                      <div className="ln-acts">
                        <a href="#lnList" className="ln-btn wine">{t("Choose a language", "Chọn thứ tiếng")}<ArrowRight aria-hidden /></a>
                      </div>
                    )}
                  </>
                )}
              </div>

              {latest && (
                <div className="ln-sp">
                  <h4><Flame aria-hidden />{t("Study streak", "Chuỗi ngày học")}</h4>
                  {best && best.streak > 0 ? (
                    <>
                      <p className="big">{t(`${best.streak} days`, `${best.streak} ngày`)}</p>
                      <p className="sb" style={{ fontWeight: 700 }}>{t(`in ${label(best)}`, `ở ${inline(best)}`)}</p>
                      <p className="note">
                        {daysSince(best.lastActiveAt as string) === 0
                          ? t("You studied today — the streak is safe.", "Hôm nay bạn đã học, chuỗi được giữ.")
                          : t("Study one lesson today to keep it.", "Học một bài hôm nay để giữ chuỗi.")}
                      </p>
                    </>
                  ) : lost ? (
                    <p className="note">
                      {t(
                        `Your old ${lost.lostStreak}-day streak has paused. No worries — one lesson today starts a new one.`,
                        `Chuỗi cũ ${lost.lostStreak} ngày đã dừng. Không sao, học một bài hôm nay là có chuỗi mới.`
                      )}
                    </p>
                  ) : (
                    <p className="note">{t("Study one lesson today to start your first streak.", "Học một bài hôm nay để có chuỗi ngày đầu tiên.")}</p>
                  )}
                </div>
              )}
            </div>
          </section>

          <div id="lnList" />
          {started.length > 0 && (
            <section className="ln-sec" aria-labelledby="lnH2">
              <div className="ln-card ln-sh">
                <h2 id="lnH2">{t("Studying", "Đang học")}</h2>
                <p>{t("Most recent first.", "Sắp theo lần học gần nhất.")}</p>
                {editBtn}
              </div>
              <div className="ln-lgs">
                {started.map((r, i) => card(r, i, "started"))}
                {presets.length > 0 && (
                  <button type="button" className="ln-lg add" onClick={() => document.getElementById("lnNew")?.scrollIntoView({ behavior: "smooth" })}>
                    <span className="pl"><Plus aria-hidden /></span>
                    <h3>{t("Add a language", "Thêm thứ tiếng")}</h3>
                    <p className="sb">{t(`${presets.length} more available`, `Còn ${presets.length} thứ tiếng có sẵn`)}</p>
                  </button>
                )}
              </div>
            </section>
          )}

          {notStarted > 0 && (
            <section className="ln-sec" id="lnNew" aria-labelledby="lnH3">
              <div className="ln-card ln-sh">
                <h2 id="lnH3">{t("Not started", "Chưa bắt đầu")}</h2>
                <p>{t("Each language has its own script and reading notation, set up for you.", "Mỗi thứ tiếng có hệ chữ và cách đọc riêng, Crucible tự đặt sẵn.")}</p>
                {started.length === 0 && editBtn}
              </div>
              <div className="ln-lgs sm">
                {idle.map((r, i) => card(r, i, "idle"))}
                {presets.map((p, i) => presetCard(p, i))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
