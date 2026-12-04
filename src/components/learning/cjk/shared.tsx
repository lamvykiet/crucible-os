"use client";

import { useEffect, useRef, useState } from "react";
import { X, Volume2, Play, PenLine } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { speak } from "@/lib/speech";
import { hanChars } from "@/lib/cjk/text";

/** Một từ như API trả về (xem `src/lib/cjk/vocab.ts`). */
export interface Word {
  w: string;
  a?: string;
  r?: string;
  p?: string;
  hv?: string;
  hj?: string;
  vi?: string;
  en?: string;
  pos?: string;
  mw?: string;
  card?: { id: string; state: number; reps: number; due: string } | null;
}

export const vocabPaths = (languageId: string) => ({
  home: `/learning/languages/${languageId}/vocabulary`,
  path: (p: string) => `/learning/languages/${languageId}/vocabulary/${encodeURIComponent(p)}`,
  set: (p: string, s: number) => `/learning/languages/${languageId}/vocabulary/${encodeURIComponent(p)}/${s + 1}`,
  playDeck: (deckId: string) => `/learning/languages/${languageId}/vocabulary/play?deck=${deckId}`,
  review: `/learning/languages/${languageId}/vocabulary/play?review=1`,
});

/** Nhãn hệ cách đọc chính / phụ theo thứ tiếng. */
export function readingLabels(code: string) {
  if (code === "cmn") return { r: "Pinyin", p: "" };
  if (code === "cmn-TW") return { r: "Chú âm", p: "Pinyin" };
  if (code === "ja") return { r: "Kana", p: "Romaji" };
  return { r: "", p: "Phiên âm" };
}

/** Chữ Hán có viết được (luyện nét) không: Trung, Đài, Nhật. */
export const hasStrokes = (code: string) => code === "cmn" || code === "cmn-TW" || code === "ja";

export const meaning = (w: Word) => w.vi ?? w.en ?? "";

/** Phông có đủ chữ Hán/kana/hangul — phông chính của app chỉ có bộ Latin + Việt. */
export const CJK_FONT: React.CSSProperties = {
  fontFamily: '"PingFang SC","PingFang TC","Hiragino Sans","Apple SD Gothic Neo","Noto Sans CJK SC","Noto Sans CJK JP","Noto Sans KR","Microsoft YaHei",sans-serif',
};
export const langAttr = (code: string) => (code === "cmn" ? "zh-Hans" : code === "cmn-TW" ? "zh-Hant" : code);

export function SpeakBtn({ text, code, size = 16, className = "" }: { text: string; code: string; size?: number; className?: string }) {
  const { t } = useLanguage();
  return (
    <button
      type="button"
      className={`c-btn c-btn-tertiary c-btn-icon ${className}`}
      aria-label={t("Listen", "Nghe")}
      onClick={(e) => {
        e.stopPropagation();
        speak(text, code, 1);
      }}
    >
      <Volume2 size={size} />
    </button>
  );
}

/** Mức thuộc của một thẻ — nhãn ngắn hiện trong bảng từ. */
export function cardLabel(card: Word["card"], t: (en: string, vi: string) => string) {
  if (!card) return null;
  if (card.state === 2) return { text: t("Known", "Đã thuộc"), cls: "c-chip-success" };
  if (card.reps > 0) return { text: t("Learning", "Đang học"), cls: "c-chip-warning" };
  return { text: t("New", "Mới"), cls: "c-chip-outline" };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type HanziWriterLib = { create: (el: HTMLElement, ch: string, opts: Record<string, unknown>) => any };
let writerLib: Promise<HanziWriterLib> | null = null;
/**
 * Nạp hanzi-writer (MIT) từ jsdelivr một lần. Không đưa vào package.json: thư viện chỉ
 * cần ở trang có chữ Hán, và dữ liệu nét của nó vốn cũng tải từ jsdelivr.
 */
function loadHanziWriter(): Promise<HanziWriterLib> {
  if (writerLib) return writerLib;
  writerLib = new Promise((resolve, reject) => {
    const w = window as unknown as { HanziWriter?: HanziWriterLib };
    if (w.HanziWriter) return resolve(w.HanziWriter);
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/hanzi-writer@3.7.3/dist/hanzi-writer.min.js";
    s.async = true;
    s.onload = () => (w.HanziWriter ? resolve(w.HanziWriter) : reject(new Error("hanzi-writer")));
    s.onerror = () => {
      writerLib = null;
      reject(new Error("hanzi-writer"));
    };
    document.head.appendChild(s);
  });
  return writerLib;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/**
 * Thứ tự nét bằng hanzi-writer. Dữ liệu nét của từng chữ tải từ CDN jsdelivr
 * (gói `hanzi-writer-data`, nguồn Make Me a Hanzi) — không nằm trong bundle.
 * Chữ nào không có dữ liệu (kana, chữ hiếm) thì im lặng bỏ qua.
 *
 * `quiz` = người học tự viết, sai nét thì nhấp nháy gợi ý; xong gọi `onQuizDone`.
 */
export function StrokeChar({
  char, size = 140, quiz = false, onQuizDone,
}: { char: string; size?: number; quiz?: boolean; onQuizDone?: (mistakes: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const writerRef = useRef<{ animateCharacter: () => void; quiz: (o: object) => void } | null>(null);
  const [failed, setFailed] = useState(false);
  const doneRef = useRef(onQuizDone);
  useEffect(() => {
    doneRef.current = onQuizDone;
  });

  useEffect(() => {
    let cancelled = false;
    const el = ref.current;
    if (!el) return;
    el.innerHTML = "";
    loadHanziWriter().then((HanziWriter) => {
      if (cancelled || !ref.current) return;
      const writer = HanziWriter.create(ref.current, char, {
        width: size,
        height: size,
        padding: 6,
        showOutline: true,
        showCharacter: !quiz,
        strokeAnimationSpeed: 1.2,
        delayBetweenStrokes: 180,
        strokeColor: "#2a2b2f",
        radicalColor: "#b05a36",
        outlineColor: "rgba(42,43,47,0.14)",
        drawingColor: "#2a2b2f",
        highlightColor: "#b05a36",
        onLoadCharDataError: () => !cancelled && setFailed(true),
      });
      writerRef.current = writer;
      if (quiz) {
        writer.quiz({
          showHintAfterMisses: 2,
          onComplete: (s: { totalMistakes: number }) => doneRef.current?.(s.totalMistakes),
        });
      }
    }).catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      writerRef.current = null;
    };
  }, [char, size, quiz]);

  if (failed) {
    return (
      <div style={{ width: size, height: size, ...CJK_FONT }} className="flex items-center justify-center text-5xl rounded-2xl bg-[var(--color-surface-2)]">
        {char}
      </div>
    );
  }
  return (
    <div className="relative inline-block">
      <div ref={ref} style={{ width: size, height: size }} className="rounded-2xl bg-[var(--color-surface-2)]" />
      {!quiz && (
        <button
          type="button"
          className="c-btn c-btn-tertiary c-btn-icon absolute right-1 bottom-1"
          aria-label="Play"
          onClick={() => writerRef.current?.animateCharacter()}
        >
          <Play size={14} />
        </button>
      )}
    </div>
  );
}

/** Thẻ chi tiết một từ: chữ lớn, cách đọc, Hán-Việt, nghĩa, thứ tự nét. */
export function WordModal({ word, code, onClose }: { word: Word; code: string; onClose: () => void }) {
  const { t } = useLanguage();
  const labels = readingLabels(code);
  const chars = hasStrokes(code) ? hanChars(word.w) : [];
  const [showStrokes, setShowStrokes] = useState(chars.length > 0 && chars.length <= 4);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const rows: [string, string | undefined][] = [
    [labels.r, word.r],
    [labels.p, word.p],
    [t("Sino-Vietnamese", "Hán-Việt"), word.hv],
    [code === "cmn" ? t("Traditional", "Phồn thể") : code === "cmn-TW" ? t("Simplified", "Giản thể") : "", word.a],
    ["Hanja", word.hj],
    [t("Measure word", "Lượng từ"), word.mw],
    [t("Part of speech", "Từ loại"), word.pos],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--glass-solid)] p-6 space-y-5 shadow-xl">
        <button className="c-btn c-btn-tertiary c-btn-icon absolute right-3 top-3" onClick={onClose} aria-label={t("Close", "Đóng")}>
          <X size={18} />
        </button>
        <div className="flex items-center gap-3 pr-10">
          <span lang={langAttr(code)} style={CJK_FONT} className="text-5xl font-semibold leading-tight">{word.w}</span>
          <SpeakBtn text={word.w} code={code} size={20} />
        </div>
        <div className="space-y-1">
          <p className="text-lg font-medium">{word.vi ?? word.en}</p>
          {word.vi && word.en && <p className="c-help">{word.en}</p>}
          {!word.vi && word.en && <p className="c-help">{t("English meaning (no Vietnamese source yet)", "Nghĩa tiếng Anh — nguồn chưa có nghĩa tiếng Việt")}</p>}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {rows.filter(([k, v]) => k && v).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="c-help">{k}</dt>
              <dd lang={k === "Hanja" || k.includes("thể") || k.includes("Lượng") ? langAttr(code) : undefined} style={k === labels.r || k === "Hanja" ? CJK_FONT : undefined} className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {chars.length > 0 && (
          <div className="space-y-2">
            <button className="c-btn c-btn-secondary c-btn-sm" onClick={() => setShowStrokes((s) => !s)}>
              <PenLine size={14} /> {showStrokes ? t("Hide stroke order", "Ẩn thứ tự nét") : t("Stroke order", "Thứ tự nét")}
            </button>
            {showStrokes && (
              <div className="flex flex-wrap gap-3">
                {chars.slice(0, 6).map((c) => <StrokeChar key={c} char={c} size={120} />)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
