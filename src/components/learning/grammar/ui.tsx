"use client";

import { useEffect, useState } from "react";
import { Volume2 } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { speak } from "@/lib/speech";
import { RUNG_NAMES, wordDiff, type CourseCard, type WorkedExample } from "@/lib/grammar/course";

/** Các mảnh giao diện dùng chung của phần ngữ pháp theo bậc. */

const CEFR_NAMES: Record<string, { en: string; vi: string }> = {
  A1: { en: "Beginner", vi: "Khởi đầu" },
  A2: { en: "Elementary", vi: "Sơ cấp" },
  B1: { en: "Intermediate", vi: "Trung cấp" },
  B2: { en: "Upper-intermediate", vi: "Trung cao cấp" },
  C1: { en: "Advanced", vi: "Cao cấp" },
  C2: { en: "Proficient", vi: "Thành thạo" },
};

export function useLevelName() {
  const { t } = useLanguage();
  return (level: string) => (CEFR_NAMES[level] ? t(CEFR_NAMES[level].en, CEFR_NAMES[level].vi) : "");
}

export function useRungName() {
  const { t } = useLanguage();
  return (rung: number, known = false) =>
    known ? t("Already known", "Đã biết") : t(RUNG_NAMES[rung]?.en ?? "", RUNG_NAMES[rung]?.vi ?? "");
}

/** Thước 3 nấc: bậc 1 Làm quen · 2 Đã nắm · 3 Thuần thục. `open` = đang dở bài hướng dẫn. */
export function RungMeter({ rung, open = false, label }: { rung: number; open?: boolean; label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 flex-none" role="img" aria-label={label ?? `${rung}/3`}>
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className="h-1.5 w-4 rounded-full"
          style={{
            background:
              rung >= n ? "var(--acc)" : n === 1 && open ? "color-mix(in srgb, var(--acc) 40%, transparent)" : "var(--bar2)",
          }}
        />
      ))}
    </span>
  );
}

/** Tô chữ `focus` trong câu ví dụ. */
export function Focus({ text, focus }: { text: string; focus?: string }) {
  if (!focus) return <>{text}</>;
  const i = text.toLowerCase().indexOf(focus.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <strong className="font-semibold text-[var(--acc)]">{text.slice(i, i + focus.length)}</strong>
      {text.slice(i + focus.length)}
    </>
  );
}

export function SpeakButton({ text, langCode, size = 15 }: { text: string; langCode: string; size?: number }) {
  const { t } = useLanguage();
  return (
    <button
      type="button"
      onClick={() => speak(text, langCode, 0.95)}
      className="c-btn c-btn-tertiary c-btn-sm c-btn-icon flex-none"
      aria-label={t(`Listen: ${text}`, `Nghe: ${text}`)}
    >
      <Volume2 size={size} />
    </button>
  );
}

/** Thân thẻ: dòng thường là đoạn dẫn, dòng "- " là gạch đầu dòng, **đậm** được giữ. */
export function CardBody({ body }: { body: string }) {
  const lines = body.split("\n").map((l) => l.trim()).filter(Boolean);
  const bold = (s: string) =>
    s.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>
    );
  const blocks: React.ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) {
      blocks.push(
        <ul key={`u${blocks.length}`} className="list-disc pl-5 space-y-1">
          {bullets.map((b, i) => <li key={i}>{bold(b)}</li>)}
        </ul>
      );
      bullets = [];
    }
  };
  for (const l of lines) {
    if (/^[-•]\s+/.test(l)) bullets.push(l.replace(/^[-•]\s+/, ""));
    else {
      flush();
      blocks.push(<p key={`p${blocks.length}`}>{bold(l)}</p>);
    }
  }
  flush();
  return <div className="space-y-2 leading-relaxed">{blocks}</div>;
}

export function useCardKicker() {
  const { t } = useLanguage();
  return (card: CourseCard, ruleIndex?: number, ruleTotal?: number) =>
    card.kind === "intro"
      ? t("Definition", "Định nghĩa")
      : card.kind === "recap"
        ? t("Summary", "Tổng kết")
        : card.kind === "mistake"
          ? t("Common mistake", "Lỗi hay mắc")
          : ruleIndex
            ? t(`Rule ${ruleIndex}/${ruleTotal}`, `Quy tắc ${ruleIndex}/${ruleTotal}`)
            : t("Rule", "Quy tắc");
}

/** Thẻ dạy: nhãn, tiêu đề, thân, công thức, ví dụ (bấm nghe). */
export function TeachCard({ card, kicker, langCode }: { card: CourseCard; kicker: string; langCode: string }) {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <span className="c-chip c-chip-outline">{kicker}</span>
        <h2 className="c-h3">{card.title}</h2>
      </div>
      {card.body && <CardBody body={card.body} />}
      {card.formula.length > 0 && (
        <div className="rounded-xl p-4 bg-[var(--color-surface-2)] space-y-1">
          {card.formula.map((f) => (
            <p key={f} className="font-mono text-sm">{f}</p>
          ))}
        </div>
      )}
      {card.examples.length > 0 && (
        <ul className="space-y-2">
          {card.examples.map((e) => (
            <li key={e.en} className="flex items-start gap-2">
              <SpeakButton text={e.en} langCode={langCode} />
              <div className="pt-1.5">
                <p><Focus text={e.en} focus={e.focus} /></p>
                {e.gloss && <p className="c-help">{e.gloss}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Câu sau một bước: chữ bị bỏ gạch ngang, chữ thêm vào tô màu. */
export function DiffLine({ from, to }: { from: string; to: string }) {
  return (
    <p className="leading-relaxed">
      {wordDiff(from, to).map((d, i) => (
        <span key={i}>
          {d.op === "del" ? (
            <del className="text-[var(--color-text-faint)]">{d.word}</del>
          ) : d.op === "add" ? (
            <strong className="font-semibold text-[var(--acc)]">{d.word}</strong>
          ) : (
            d.word
          )}{" "}
        </span>
      ))}
    </p>
  );
}

/** Làm mẫu: hiện từng bước cách nhau ~1,2 giây (giảm chuyển động thì hiện hết ngay). */
export function WorkedCard({
  worked,
  ruleTitle,
  nextInstruction,
  onReady,
}: {
  worked: WorkedExample;
  ruleTitle: string;
  nextInstruction: string;
  onReady?: (ready: boolean) => void;
}) {
  const { t } = useLanguage();
  const total = worked.steps.length;
  const [shown, setShown] = useState(() =>
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? total : 0
  );
  useEffect(() => {
    if (shown >= total) {
      onReady?.(true);
      return;
    }
    onReady?.(false);
    const id = setTimeout(() => setShown((n) => n + 1), shown === 0 ? 500 : 1240);
    return () => clearTimeout(id);
  }, [shown, total, onReady]);

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <span className="c-chip c-chip-outline">{t("Worked example", "Làm mẫu")}</span>
        <h2 className="c-h4">{worked.instruction || t("How to do it", "Cách làm")}</h2>
        <p className="c-help">{t(`Rule: ${ruleTitle}`, `Quy tắc: ${ruleTitle}`)}</p>
      </div>
      <div className="rounded-xl p-4 bg-[var(--color-surface-2)]">
        <p>{worked.source}</p>
      </div>
      <ol className="space-y-3">
        {worked.steps.slice(0, shown).map((s, i) => (
          <li key={i} className="space-y-1 animate-in fade-in">
            <p className="c-stat-label">{t(`Step ${i + 1}: ${s.do}`, `Bước ${i + 1}: ${s.do}`)}</p>
            <DiffLine from={i === 0 ? worked.source : worked.steps[i - 1].result} to={s.result} />
          </li>
        ))}
      </ol>
      {shown >= total && (
        <div className="space-y-2 animate-in fade-in">
          <div className="rounded-xl p-4 bg-[var(--color-surface-2)]">
            <DiffLine from={worked.source} to={worked.target} />
          </div>
          {nextInstruction && <p className="c-help">{t(`Your turn: ${nextInstruction}`, `Giờ đến lượt bạn: ${nextInstruction}`)}</p>}
        </div>
      )}
    </div>
  );
}

/** Lớp phủ đơn giản (xem lại quy tắc, hỏi "Để sau?") — nền đặc theo luật lớp nổi. */
export function Sheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: React.ReactNode; label: string }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 bg-black/30" onClick={onClose} role="dialog" aria-modal="true" aria-label={label}>
      <div
        className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-3xl p-6 bg-[var(--glass-solid)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
