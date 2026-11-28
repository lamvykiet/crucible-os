"use client";

import { useState } from "react";
import { Volume2, BookmarkPlus, Check, Loader2 } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import { speak } from "@/lib/speech";
import type { DictEntry, DictPair } from "@/lib/dictionaryEntry";

/**
 * Một mục từ điển đầy đủ: phiên âm Anh/Mỹ có nút nghe, cấp CEFR, các nghĩa kèm
 * ví dụ, collocation, đồng nghĩa và trái nghĩa.
 *
 * Dùng chung cho màn Từ điển và ô tra nhanh. `compact` cho ô tra nhanh: bỏ
 * collocation và rút còn hai nghĩa, để hộp nổi không che hết đoạn đang đọc.
 *
 * Bấm vào một từ đồng/trái nghĩa hay collocation là tra tiếp từ đó (`onLookup`).
 */
export default function DictionaryEntryView({
  entry,
  languageId,
  onLookup,
  compact = false,
}: {
  entry: DictEntry;
  languageId: string;
  onLookup?: (term: string) => void;
  compact?: boolean;
}) {
  const { t } = useLanguage();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const senses = compact ? entry.senses.slice(0, 2) : entry.senses;

  // Lưu vào kho thẻ — đi qua đúng API mà ô tra nhanh cũ dùng, để thẻ vào FSRS.
  const save = async () => {
    if (saving || saved) return;
    setSaving(true);
    setError(null);
    try {
      const first = entry.senses[0];
      const res = await fetch("/api/learning/dictionary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          term: entry.term,
          definition: entry.senses.map((s) => `(${s.pos}) ${s.meaning}`).join("; "),
          phonetic: entry.ipaUk || entry.ipaUs,
          example: first?.example ?? "",
          exampleTranslation: first?.exampleTranslation ?? "",
          domain: "Language",
          tags: entry.cefr ? [entry.cefr] : [],
          languageId,
          createFlashcard: true,
        }),
      });
      const json = await res.json();
      if (!json?.success) throw new Error(json?.error || t("Could not save", "Không lưu được"));
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const pairs = (title: string, list: DictPair[]) =>
    list.length > 0 && (
      <div className="space-y-2">
        <p className="c-card-kicker">{title}</p>
        <div className="flex flex-wrap gap-2">
          {list.map((p) => (
            <button
              key={p.text}
              onClick={() => onLookup?.(p.text)}
              disabled={!onLookup}
              className="c-chip c-chip-outline text-left"
              title={p.meaning}
            >
              <span className="font-semibold">{p.text}</span>
              <span className="text-[var(--color-text-muted)]">· {p.meaning}</span>
            </button>
          ))}
        </div>
      </div>
    );

  return (
    <div className={compact ? "space-y-4" : "space-y-6"}>
      <div className="space-y-2">
        <div className="flex items-start gap-3 flex-wrap">
          <h2 className={compact ? "c-h3" : "c-h1"}>{entry.term}</h2>
          {entry.cefr && (
            <span
              className="c-chip c-chip-outline mt-1"
              title={
                entry.cefrFromList
                  ? t("Level from the CEFR-J word list", "Cấp theo danh sách CEFR-J")
                  : t("Estimated level", "Cấp ước lượng")
              }
            >
              {entry.cefr}
              {!entry.cefrFromList && <span className="text-[var(--color-text-faint)]"> ~</span>}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {(
            [
              ["UK", entry.ipaUk, "en-GB"],
              ["US", entry.ipaUs, "en-US"],
            ] as const
          ).map(
            ([label, ipa, voice]) =>
              ipa && (
                <button
                  key={label}
                  onClick={() => speak(entry.term, voice)}
                  className="inline-flex items-center gap-1.5 text-sm hover:text-[var(--color-accent)]"
                  aria-label={t(`Listen (${label})`, `Nghe giọng ${label}`)}
                >
                  <Volume2 size={15} />
                  <span className="c-stat-label">{label}</span>
                  <span className="font-mono">/{ipa}/</span>
                </button>
              )
          )}
        </div>
        {entry.explanation && <p className="leading-relaxed text-[var(--color-text)]">{entry.explanation}</p>}
      </div>

      <ol className="space-y-3">
        {senses.map((s, i) => (
          <li key={i} className="rounded-xl p-4 bg-[var(--color-surface-2)] space-y-1.5">
            <p>
              <span className="c-stat-label mr-2">{i + 1} · {s.pos}</span>
              <span className="font-semibold">{s.meaning}</span>
            </p>
            {s.example && (
              <button
                onClick={() => speak(s.example, "en-GB", 0.95)}
                className="block text-left text-[var(--color-text)] hover:text-[var(--color-accent)]"
              >
                {s.example}
              </button>
            )}
            {s.exampleTranslation && <p className="c-help">{s.exampleTranslation}</p>}
          </li>
        ))}
      </ol>

      {!compact && pairs(t("Collocations", "Cụm từ kết hợp"), entry.collocations)}
      {pairs(t("Synonyms", "Đồng nghĩa"), entry.synonyms)}
      {pairs(t("Antonyms", "Trái nghĩa"), entry.antonyms)}

      <div className="flex items-center gap-3 flex-wrap">
        <button onClick={save} disabled={saving || saved} className="c-btn c-btn-secondary c-btn-sm">
          {saving ? <Loader2 size={14} className="animate-spin" /> : saved ? <Check size={14} /> : <BookmarkPlus size={14} />}
          {saved ? t("Saved to your cards", "Đã lưu vào kho thẻ") : t("Save to cards", "Lưu vào kho thẻ")}
        </button>
        {error && <span className="c-help">{error}</span>}
      </div>
    </div>
  );
}
