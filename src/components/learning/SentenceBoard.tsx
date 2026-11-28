"use client";

import { useState } from "react";
import { Check, X, Loader2, AlertCircle, PenLine } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import type { StudyCard } from "./ExerciseCard";

export interface SentenceResult {
  id: string;
  correct: boolean;
}

interface Checked {
  correct: boolean;
  corrected: string;
  feedback: string;
}

/**
 * Luyện "đặt câu với từ": mỗi thẻ một ô, người học tự viết câu dùng từ đó, nộp
 * cả lượt cho AI chấm một lần (`api/learning/sentence-check`).
 *
 * Đây là chế độ khó nhất: nhận ra nghĩa (thẻ lật) hay gõ lại từ (bài tập) chưa
 * chứng tỏ dùng được từ. Tự đặt được câu đúng nghĩa mới là biết dùng.
 *
 * Xem xong nhận xét mới bấm Tiếp — lúc đó trang luyện thẻ chấm FSRS từng thẻ:
 * câu đúng là "Tốt", câu sai là "Quên" (thẻ quay lại cuối hàng, vào Sổ lỗi sai).
 */
export default function SentenceBoard({
  cards,
  onDone,
  busy,
}: {
  cards: StudyCard[];
  onDone: (results: SentenceResult[]) => void;
  busy: boolean;
}) {
  const { t } = useLanguage();
  const [drafts, setDrafts] = useState<string[]>(() => cards.map(() => ""));
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState<Checked[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ready = drafts.every((d) => d.trim().length >= 3);

  const submit = async () => {
    if (!ready || checking) return;
    setChecking(true);
    setError(null);
    try {
      const res = await fetch("/api/learning/sentence-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          languageId: cards[0]?.language?.id ?? null,
          items: cards.map((c, i) => ({ term: c.term ?? c.front, meaning: c.back, sentence: drafts[i] })),
        }),
      });
      const json = await res.json();
      if (!json?.success) throw new Error(json?.error || t("Could not grade", "Chưa chấm được"));
      setChecked(json.results);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setChecking(false);
    }
  };

  const rightCount = checked?.filter((c) => c.correct).length ?? 0;

  return (
    <div className="c-card p-6 md:p-8 space-y-5">
      <div className="flex items-center gap-2">
        <PenLine size={18} className="text-[var(--color-text-muted)]" />
        <p className="c-card-kicker">
          {checked
            ? t(`${rightCount}/${cards.length} sentences correct`, `Đúng ${rightCount}/${cards.length} câu`)
            : t("Write one sentence with each word", "Viết một câu cho mỗi từ")}
        </p>
      </div>

      <ol className="space-y-4">
        {cards.map((card, i) => {
          const c = checked?.[i];
          return (
            <li key={card.id} className="space-y-2">
              <p>
                <span className="font-bold">{card.term ?? card.front}</span>
                {card.phonetic && <span className="font-mono text-sm text-[var(--color-text-muted)]"> /{card.phonetic}/</span>}
                <span className="c-help"> — {card.back}</span>
              </p>
              <textarea
                className="c-input w-full min-h-[64px] rounded-2xl! py-3 resize-y"
                value={drafts[i]}
                onChange={(e) => setDrafts((d) => d.map((v, j) => (j === i ? e.target.value : v)))}
                disabled={checking || Boolean(checked)}
                placeholder={t(`A sentence using “${card.term ?? card.front}”…`, `Một câu có “${card.term ?? card.front}”…`)}
                autoCapitalize="sentences"
                spellCheck={false}
              />
              {c && (
                <div className="rounded-xl p-4 bg-[var(--color-surface-2)] space-y-1.5">
                  <p className="flex items-start gap-2">
                    {c.correct ? (
                      <Check size={16} className="flex-none mt-1 text-[var(--color-success)]" aria-label={t("correct", "đúng")} />
                    ) : (
                      <X size={16} className="flex-none mt-1 text-[var(--color-error)]" aria-label={t("wrong", "sai")} />
                    )}
                    <span>{c.feedback}</span>
                  </p>
                  {c.corrected.trim() !== drafts[i].trim() && (
                    <p className="pl-6 font-medium">{c.corrected}</p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {error && (
        <div className="c-alert c-alert-error">
          <AlertCircle size={18} className="icon" />
          <p>{error}</p>
        </div>
      )}

      {checked ? (
        <button
          onClick={() => onDone(cards.map((card, i) => ({ id: card.id, correct: checked[i].correct })))}
          disabled={busy}
          className="c-btn c-btn-primary"
        >
          {busy && <Loader2 size={16} className="animate-spin" />}
          {t("Next round", "Lượt tiếp")}
        </button>
      ) : (
        <button onClick={submit} disabled={!ready || checking} className="c-btn c-btn-primary">
          {checking ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
          {checking ? t("Grading…", "Đang chấm…") : t("Check my sentences", "Chấm bài")}
        </button>
      )}
    </div>
  );
}
