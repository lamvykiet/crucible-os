"use client";

import { useEffect, useState } from "react";
import { Volume2, Loader2, AlertCircle, Mic, ArrowLeft, Check, PlayCircle } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { speak, speechSupported } from "@/lib/speech";
import { phonemeTarget, type Phoneme, type PhonemeGroup, type PhonemeLevel } from "@/lib/phonemes";
import PronunciationPractice from "./PronunciationPractice";

type Row = Phoneme & { attempts: number; correct: number };
type Accent = "uk" | "us";

const GROUPS: { id: PhonemeGroup; en: string; vi: string }[] = [
  { id: "vowel", en: "Vowels", vi: "Nguyên âm đơn" },
  { id: "diphthong", en: "Diphthongs", vi: "Nguyên âm đôi" },
  { id: "consonant", en: "Consonants", vi: "Phụ âm" },
  { id: "final", en: "Final sounds", vi: "Âm cuối" },
];

const LEVELS: { id: PhonemeLevel; en: string; vi: string }[] = [
  { id: "easy", en: "Easy", vi: "Dễ" },
  { id: "medium", en: "Medium", vi: "Vừa" },
  { id: "hard", en: "Hard", vi: "Khó" },
];

const ACCENT_KEY = "crucible.phonemeAccent";

/**
 * Khoá 44 âm tiếng Anh (+ 4 bài âm cuối): lưới âm theo nhóm, chọn giọng Anh/Mỹ,
 * lọc theo độ khó với người Việt, mỗi âm một trang (khẩu hình, lỗi hay mắc, từ
 * mẫu, cặp tối thiểu — bấm để nghe) và nút luyện có ghi âm.
 *
 * Phần ghi âm – chấm dùng lại `PronunciationPractice` (AI soạn 8 mục, Gemini
 * nghe và chấm từng chữ); tiến độ đọc từ cùng bảng với phần "chỗ khó".
 */
export default function PhonemeCourse({ languageId }: { languageId: string }) {
  const { t } = useLanguage();
  const [rows, setRows] = useState<Row[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState<PhonemeLevel | "all">("all");
  const [accent, setAccent] = useState<Accent>(() => {
    try {
      return localStorage.getItem(ACCENT_KEY) === "us" ? "us" : "uk";
    } catch {
      return "uk";
    }
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [practicing, setPracticing] = useState(false);

  const key = `${languageId}:${reload}`;
  const loading = loadedFor !== key;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/learning/pronunciation?languageId=${encodeURIComponent(languageId)}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        if (!json?.success) throw new Error(json?.error || "Không đọc được khoá âm");
        setRows(json.phonemes ?? []);
        setError(null);
      })
      .catch((err) => err.name !== "AbortError" && setError(err.message))
      .finally(() => !controller.signal.aborted && setLoadedFor(key));
    return () => controller.abort();
  }, [languageId, key]);

  const chooseAccent = (a: Accent) => {
    setAccent(a);
    try {
      localStorage.setItem(ACCENT_KEY, a);
    } catch {}
  };

  const voice = accent === "us" ? "en-US" : "en-GB";
  const hear = (text: string) => speak(text, voice, 0.9);
  const sym = (p: Phoneme) => (accent === "us" && p.us ? p.us : p.symbol);
  const canHear = speechSupported();

  const visible = rows.filter((r) => level === "all" || r.level === level);
  const done = rows.filter((r) => r.attempts > 0).length;
  const next = rows.find((r) => r.attempts === 0) ?? null;
  const current = rows.find((r) => r.id === selected) ?? null;

  if (loading && !rows.length) {
    return (
      <div className="flex items-center gap-2 c-help">
        <Loader2 size={16} className="animate-spin" />
        {t("Loading…", "Đang tải…")}
      </div>
    );
  }

  // ── Đang luyện có ghi âm ──────────────────────────────────────────────────
  if (current && practicing) {
    return (
      <PronunciationPractice
        key={current.id}
        languageId={languageId}
        startWith={{ ...phonemeTarget(current), attempts: current.attempts, correct: current.correct }}
        onExit={() => {
          setPracticing(false);
          setReload((n) => n + 1);
        }}
      />
    );
  }

  // ── Trang một âm ──────────────────────────────────────────────────────────
  if (current) {
    const rate = current.attempts > 0 ? Math.round((current.correct / current.attempts) * 100) : null;
    return (
      <div className="space-y-6">
        <button onClick={() => setSelected(null)} className="c-btn c-btn-tertiary c-btn-sm -ml-3">
          <ArrowLeft size={16} />
          {t("All sounds", "Tất cả các âm")}
        </button>

        <section className="c-card p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-end gap-6">
            <button
              onClick={() => hear(current.keyword)}
              disabled={!canHear}
              className="text-left"
              aria-label={t(`Listen: ${current.keyword}`, `Nghe: ${current.keyword}`)}
            >
              <span className="c-display font-mono block">/{sym(current)}/</span>
              <span className="inline-flex items-center gap-1.5 mt-1 text-[var(--color-text-muted)]">
                <Volume2 size={16} /> {current.keyword}
              </span>
            </button>
            <div className="space-y-1 pb-2">
              <span className="c-chip c-chip-outline">
                {t(LEVELS.find((l) => l.id === current.level)!.en, LEVELS.find((l) => l.id === current.level)!.vi)}
              </span>
              {current.us && (
                <p className="c-help">
                  {accent === "us"
                    ? t(`British: /${current.symbol}/`, `Giọng Anh: /${current.symbol}/`)
                    : t(`American: /${current.us}/`, `Giọng Mỹ: /${current.us}/`)}
                </p>
              )}
              {rate !== null && (
                <p className="c-stat-label tabular-nums">
                  {t(`${rate}% correct over ${current.attempts} tries`, `Đúng ${rate}% trên ${current.attempts} lượt`)}
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl p-5 bg-[var(--color-surface-2)] space-y-1">
            <p className="c-card-kicker">{t("How to make it", "Cách phát âm")}</p>
            <p className="leading-relaxed">{t(current.howEn, current.how)}</p>
          </div>
          <div className="rounded-xl p-5 bg-[var(--color-surface-2)] space-y-1">
            <p className="c-card-kicker">{t("Common mistake", "Lỗi người Việt hay mắc")}</p>
            <p className="leading-relaxed">{t(current.pitfallEn, current.pitfall)}</p>
          </div>

          <div className="space-y-2">
            <p className="c-card-kicker">{t("Words to hear", "Từ mẫu — bấm để nghe")}</p>
            <div className="flex flex-wrap gap-2">
              {current.words.map((w) => (
                <button key={w} onClick={() => hear(w)} disabled={!canHear} className="c-chip c-chip-outline">
                  <Volume2 size={13} /> {w}
                </button>
              ))}
            </div>
          </div>

          {current.pairs.length > 0 && (
            <div className="space-y-2">
              <p className="c-card-kicker">{t("Minimal pairs", "Cặp tối thiểu — nghe ra khác biệt")}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {current.pairs.map(([a, b]) => (
                  <div key={a + b} className="flex items-center gap-2 rounded-xl p-3 bg-[var(--color-surface-2)]">
                    <button onClick={() => hear(a)} disabled={!canHear} className="c-chip c-chip-outline font-semibold">
                      {a}
                    </button>
                    <span className="c-help">↔</span>
                    <button onClick={() => hear(b)} disabled={!canHear} className="c-chip c-chip-outline">
                      {b}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!canHear && (
            <p className="c-help">
              {t("This browser has no English voice, so listening is off.", "Trình duyệt này không có giọng tiếng Anh, nên tạm không nghe mẫu được.")}
            </p>
          )}

          <button onClick={() => setPracticing(true)} className="c-btn c-btn-primary">
            <Mic size={16} />
            {t("Practise with recording", "Luyện có ghi âm")}
          </button>
        </section>
      </div>
    );
  }

  // ── Lưới các âm ───────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {error && (
        <div className="c-alert c-alert-error">
          <AlertCircle size={18} className="icon" />
          <p>{error}</p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 justify-between">
        <p className="c-stat-label tabular-nums">
          {t(`${done}/${rows.length} sounds practised`, `Đã luyện ${done}/${rows.length} âm`)}
        </p>
        <div className="c-seg">
          <button className={`c-seg-opt ${accent === "uk" ? "active" : ""}`} onClick={() => chooseAccent("uk")}>
            {t("British", "Anh-Anh")}
          </button>
          <button className={`c-seg-opt ${accent === "us" ? "active" : ""}`} onClick={() => chooseAccent("us")}>
            {t("American", "Anh-Mỹ")}
          </button>
        </div>
      </div>

      {next && (
        <button onClick={() => setSelected(next.id)} className="c-btn c-btn-primary">
          <PlayCircle size={16} />
          {t(`Continue: /${sym(next)}/ ${next.keyword}`, `Luyện tiếp: /${sym(next)}/ ${next.keyword}`)}
        </button>
      )}

      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => setLevel("all")} className={`c-chip ${level === "all" ? "c-chip-solid" : "c-chip-outline"}`}>
          {t("All", "Tất cả")}
        </button>
        {LEVELS.map((l) => (
          <button
            key={l.id}
            onClick={() => setLevel(l.id)}
            className={`c-chip ${level === l.id ? "c-chip-solid" : "c-chip-outline"}`}
          >
            {t(l.en, l.vi)} ({rows.filter((r) => r.level === l.id).length})
          </button>
        ))}
      </div>

      {GROUPS.map((g) => {
        const items = visible.filter((r) => r.group === g.id);
        if (!items.length) return null;
        return (
          <section key={g.id} className="space-y-2">
            <p className="c-stat-label">
              {t(g.en, g.vi)} · {items.length}
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
              {items.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setSelected(r.id)}
                  className="c-card p-3 text-left space-y-1 hover:border-[var(--color-primary)] transition-colors"
                >
                  <span className="flex items-start justify-between gap-1">
                    <span className="font-mono font-bold text-lg leading-tight">{sym(r)}</span>
                    {r.attempts > 0 && (
                      <Check size={14} className="text-[var(--color-success)] flex-none mt-1" aria-label={t("practised", "đã luyện")} />
                    )}
                  </span>
                  <span className="block text-sm text-[var(--color-text-muted)] truncate">{r.keyword}</span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
