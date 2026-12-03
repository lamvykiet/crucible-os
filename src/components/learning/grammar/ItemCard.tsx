"use client";

import { useEffect, useRef, useState } from "react";
import { Check, X, Lightbulb, Eye, BookOpen, Send, RotateCcw } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { speak } from "@/lib/speech";
import {
  gradeChoice, gradeGap, gradeTyped, fillGap, hasGap, maskFrame,
  type CourseCard, type CourseItem, type ItemResult,
} from "@/lib/grammar/course";
import { DiffLine, SpeakButton } from "./ui";

/**
 * Một câu luyện. Bốn kiểu nhập:
 *   choice            chọn phương án (phím 1–4), tối đa 2 lần
 *   gap + chip        chạm chữ điền vào chỗ trống, tối đa 2 lần (1 lần nếu chỉ 2 chip)
 *   gap gõ / transform gõ câu, tối đa 3 lần: sai lần 1 → gợi ý + quy tắc,
 *                     sai lần 2 → khung đáp án (che chữ cái xen kẽ), sai lần 3 → lộ đáp án
 *   fix               ô gõ điền sẵn câu sai, sửa rồi gửi — cùng nấc gợi ý như gõ
 * `oneShot` (kiểm tra cuối): một lần, không gợi ý. `hints` tắt (bộ không gợi ý,
 * ôn tập): nút lộ đáp án đổi thành "Bỏ qua", không hiện gợi ý.
 */
export default function ItemCard({
  item,
  card,
  langCode,
  hints,
  oneShot = false,
  chips = true,
  onDone,
  onShowRule,
}: {
  item: CourseItem;
  card?: CourseCard;
  langCode: string;
  hints: boolean;
  oneShot?: boolean;
  /** Câu điền dùng chip (có gợi ý) hay phải tự gõ (không gợi ý). */
  chips?: boolean;
  onDone: (r: ItemResult & { typed: string }) => void;
  onShowRule?: () => void;
}) {
  const { t } = useLanguage();
  const pick = item.kind === "gap" && chips && item.options.length >= 2 && !oneShot;
  const typing = item.kind !== "choice" && !pick;
  const maxTries = oneShot ? 1 : item.kind === "choice" ? 2 : pick ? (item.options.length <= 2 ? 1 : 2) : 3;

  const [tries, setTries] = useState(0);
  const [hintLevel, setHintLevel] = useState(0);
  const [typed, setTyped] = useState(item.kind === "fix" ? item.source : "");
  const [wrongPicks, setWrongPicks] = useState<string[]>([]);
  const [lastWrong, setLastWrong] = useState<string | null>(null);
  const [settled, setSettled] = useState<null | { correct: boolean; solved: boolean; revealed: boolean; answer: string }>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (typing) inputRef.current?.focus();
  }, [typing]);

  useEffect(() => {
    if (settled) continueRef.current?.focus();
  }, [settled]);

  const target = item.target;
  const finish = (s: NonNullable<typeof settled>) => {
    setSettled(s);
    if (s.solved && !s.revealed) setTimeout(() => speak(target, langCode, 1), 550);
  };

  const submit = (value: string) => {
    if (settled) return;
    const v = value.trim();
    if (!v) return;
    if (item.kind === "fix" && v === item.source.trim()) return; // chưa sửa gì — không tính lượt
    const ok =
      item.kind === "choice" ? gradeChoice(item, v)
      : item.kind === "gap" ? gradeGap(item, v)
      : gradeTyped(item, v);
    const n = tries + 1;
    setTries(n);
    if (ok) {
      finish({ correct: n === 1, solved: true, revealed: false, answer: v });
      return;
    }
    setLastWrong(v);
    if (item.kind === "choice" || pick) setWrongPicks((w) => [...w, v]);
    if (n >= maxTries) {
      finish({ correct: false, solved: false, revealed: true, answer: v });
      return;
    }
    if (hints) setHintLevel((h) => Math.max(h, typing ? Math.min(n, 2) : 1));
  };

  const reveal = () => finish({ correct: false, solved: false, revealed: true, answer: typed || lastWrong || "" });

  const done = () => {
    if (!settled) return;
    onDone({ correct: settled.correct, solved: settled.solved, revealed: settled.revealed, hintUsed: hintLevel > 0, typed: settled.answer });
  };

  // Enter = tiếp tục khi đã xong; phím số chọn phương án / chip.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const inField = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
      if (settled && e.key === "Enter" && !(el && el.tagName === "BUTTON")) {
        e.preventDefault();
        done();
        return;
      }
      if (!settled && !inField && (item.kind === "choice" || pick) && /^[1-9]$/.test(e.key)) {
        const opt = item.options[Number(e.key) - 1];
        if (opt && !wrongPicks.includes(opt)) submit(opt);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Câu đề: gap/choice hiện chỗ trống, fix tô như câu sai.
  const prompt = (
    <div className={`rounded-xl p-4 ${item.kind === "fix" ? "bg-[color-mix(in_srgb,var(--color-error)_8%,transparent)]" : "bg-[var(--color-surface-2)]"}`}>
      <p className="text-lg leading-relaxed">
        {hasGap(item.source) ? (
          item.source.split(/(_{2,})/).map((part, i) =>
            /_{2,}/.test(part) ? (
              <span key={i} className="inline-block min-w-16 border-b-2 border-[var(--acc)] text-center font-semibold">
                {settled ? item.answer || "…" : " "}
              </span>
            ) : (
              <span key={i}>{part}</span>
            )
          )
        ) : (
          item.source
        )}
      </p>
      {item.gloss && <p className="c-help mt-1">{item.gloss}</p>}
    </div>
  );

  const hintBox = hintLevel > 0 && hints && !settled && (
    <div className="c-alert c-alert-info">
      <Lightbulb size={18} className="icon" />
      <div className="space-y-1">
        {item.hint && <p>{t(`Hint: ${item.hint}`, `Gợi ý: ${item.hint}`)}</p>}
        {card && <p className="c-help">{t(`Rule: ${card.title}`, `Quy tắc: ${card.title}`)}{card.formula[0] ? ` · ${card.formula[0]}` : ""}</p>}
        {hintLevel >= 2 && typing && (
          <p>
            {t("Answer frame:", "Khung đáp án:")}{" "}
            <span className="font-mono tracking-wide">{maskFrame(item.kind === "gap" ? item.answer || item.target : item.target)}</span>
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="c-card-kicker">{item.instruction || defaultInstruction(item.kind, t)}</p>
      </div>
      {prompt}

      {/* Phương án / chip */}
      {(item.kind === "choice" || pick) && (
        <div className={`grid gap-2 ${item.kind === "choice" ? "grid-cols-1" : "grid-cols-2 sm:grid-cols-3"}`}>
          {item.options.map((o, i) => {
            const isAnswer = settled && (item.kind === "choice" ? gradeChoice(item, o) : gradeGap(item, o));
            const wrong = wrongPicks.includes(o);
            return (
              <button
                key={o}
                onClick={() => submit(o)}
                disabled={Boolean(settled) || wrong}
                className={`c-btn ${isAnswer ? "c-btn-primary" : "c-btn-secondary"} justify-start text-left ${wrong ? "line-through opacity-60" : ""}`}
              >
                <span className="c-kbd">{i + 1}</span> {o}
              </button>
            );
          })}
        </div>
      )}

      {/* Gõ */}
      {typing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(typed);
          }}
          className="space-y-3"
        >
          <input
            ref={inputRef}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            disabled={Boolean(settled)}
            className="c-input w-full text-lg"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label={t("Your answer", "Câu trả lời của bạn")}
            placeholder={item.kind === "gap" ? t("Type the missing word(s)", "Gõ chữ còn thiếu") : t("Type the sentence", "Gõ câu")}
            onKeyDown={(e) => e.key === "Escape" && e.stopPropagation()}
          />
          {!settled && (
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="c-btn c-btn-primary" disabled={!typed.trim()}>
                <Send size={15} /> {lastWrong ? t("Try again", "Thử lại") : t("Submit", "Gửi")}
              </button>
              {hints && !oneShot && hintLevel < 2 && (
                <button type="button" className="c-btn c-btn-secondary" onClick={() => setHintLevel((h) => h + 1)}>
                  <Lightbulb size={15} /> {t(`Hint ${hintLevel + 1}/2`, `Gợi ý ${hintLevel + 1}/2`)}
                </button>
              )}
              {onShowRule && hints && (
                <button type="button" className="c-btn c-btn-tertiary" onClick={onShowRule}>
                  <BookOpen size={15} /> {t("Rule", "Quy tắc")}
                </button>
              )}
              {!oneShot && (
                <button type="button" className="c-btn c-btn-tertiary" onClick={reveal}>
                  <Eye size={15} /> {hints ? t("Answer", "Đáp án") : t("Skip", "Bỏ qua")}
                </button>
              )}
            </div>
          )}
        </form>
      )}

      {/* Phản hồi khi chưa xong */}
      {!settled && lastWrong && (
        <p className="c-help error flex items-center gap-1.5">
          <X size={14} />
          {hints ? t("Not quite. Check the hint and try again.", "Chưa đúng. Xem gợi ý rồi làm lại nhé.") : t("Not quite. Try again.", "Chưa đúng. Làm lại nhé.")}
        </p>
      )}
      {hintBox}

      {/* Kết quả */}
      {settled && (
        <div className="space-y-3 animate-in fade-in">
          {settled.solved ? (
            <div className="c-alert c-alert-success">
              <Check size={18} className="icon" />
              <div className="space-y-1">
                <p className="font-semibold">{t("Correct!", "Đúng rồi!")}</p>
                {item.explain && <p>{item.explain}</p>}
              </div>
            </div>
          ) : (
            <div className="c-alert c-alert-error">
              <X size={18} className="icon" />
              <div className="space-y-2 min-w-0">
                <p className="font-semibold">{t("Not quite — the answer is:", "Chưa đúng — đáp án là:")}</p>
                {typing && settled.answer && item.kind !== "gap" ? (
                  <DiffLine from={settled.answer} to={item.target} />
                ) : (
                  <p>{item.kind === "gap" ? fillGap(item.source.replace(/(_{2,})\s*\([^)]*\)/, "$1"), item.answer) : item.target}</p>
                )}
                {item.explain && <p className="c-help">{item.explain}</p>}
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button ref={continueRef} onClick={done} className="c-btn c-btn-primary">
              {t("Continue", "Tiếp tục")} <span className="c-kbd">↵</span>
            </button>
            <SpeakButton text={item.target} langCode={langCode} />
            {!settled.solved && onShowRule && (
              <button className="c-btn c-btn-tertiary c-btn-sm" onClick={onShowRule}>
                <RotateCcw size={14} /> {t("Review the rule", "Xem lại quy tắc")}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function defaultInstruction(kind: CourseItem["kind"], t: (en: string, vi: string) => string) {
  if (kind === "choice") return t("Choose the correct form", "Chọn dạng đúng");
  if (kind === "gap") return t("Fill in the correct form", "Điền dạng đúng");
  if (kind === "fix") return t("This sentence has one mistake — type it correctly", "Câu này sai một chỗ, gõ lại cho đúng");
  return t("Rewrite the sentence", "Viết lại câu");
}
