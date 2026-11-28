"use client";

import { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, Search, AlertCircle } from "lucide-react";
import DictionaryEntryView from "@/components/learning/DictionaryEntryView";
import { useDictionaryEntry } from "@/components/learning/useDictionaryEntry";
import { useLanguage } from "@/lib/LanguageContext";

interface Recent {
  term: string;
  meaning: string;
}

/**
 * Từ điển của khu Tiếng Anh: IPA Anh/Mỹ, cấp CEFR, nghĩa kèm ví dụ, collocation,
 * đồng/trái nghĩa. Từ đã tra được lưu lại nên tra lại không tốn lượt AI.
 *
 * Từ đang xem nằm trên URL (`?q=`) — tải lại trang hay chia sẻ link vẫn đúng từ,
 * và nút Quay lại của trình duyệt đi qua các từ vừa tra.
 */
export default function DictionaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // useSearchParams cần ranh giới Suspense, giống trang Ngữ pháp.
  return (
    <Suspense>
      <Dictionary id={id} />
    </Suspense>
  );
}

function Dictionary({ id }: { id: string }) {
  const { t } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const q = searchParams.get("q") ?? "";

  const [input, setInput] = useState(q);
  const [recent, setRecent] = useState<Recent[]>([]);
  const { entry, loading, error, lookup } = useDictionaryEntry(id);

  // Từ trên URL đổi (bấm từ đồng nghĩa, nút Quay lại) → ô nhập theo luôn. Đặt
  // ngay lúc render thay vì trong effect, để khỏi vẽ hai lượt.
  const [shownQ, setShownQ] = useState(q);
  if (q !== shownQ) {
    setShownQ(q);
    setInput(q);
  }

  useEffect(() => {
    if (q) lookup(q);
  }, [q, lookup]);

  // "Tra gần đây" nạp lại sau mỗi lượt tra xong, để từ vừa tra nổi lên đầu.
  useEffect(() => {
    if (loading) return;
    const controller = new AbortController();
    fetch(`/api/learning/dictionary/entry?languageId=${encodeURIComponent(id)}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => !controller.signal.aborted && setRecent(json?.recent ?? []))
      .catch(() => {});
    return () => controller.abort();
  }, [id, loading]);

  const go = (term: string) => {
    const cleaned = term.trim();
    if (!cleaned) return;
    router.push(`/learning/languages/${id}/dictionary?q=${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="max-w-5xl mx-auto pb-24 space-y-6">
      <Link href={`/learning/languages/${id}`} className="c-btn c-btn-tertiary c-btn-sm -ml-3">
        <ArrowLeft size={16} />
        {t("Back to language", "Về trang ngôn ngữ")}
      </Link>
      <h1 className="c-h1">{t("Dictionary", "Từ điển")}</h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(input);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-faint)]" size={16} />
          <input
            className="c-input w-full pl-9!"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t("Look up a word or phrase…", "Tra một từ hoặc cụm từ…")}
            autoFocus={!q}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>
        <button type="submit" disabled={!input.trim() || loading} className="c-btn c-btn-primary">
          {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
          {t("Look up", "Tra từ")}
        </button>
      </form>

      <p className="c-help">
        {t(
          "Tip: on any English page, select a word to look it up without leaving the page.",
          "Mẹo: ở mọi màn học tiếng Anh, bôi đen một từ là tra được ngay, không phải rời trang."
        )}
      </p>

      {error && (
        <div className="c-alert c-alert-error">
          <AlertCircle size={18} className="icon" />
          <p>{error}</p>
        </div>
      )}

      {loading && !entry ? (
        <div className="flex items-center gap-2 c-help">
          <Loader2 size={16} className="animate-spin" />
          {t("Looking up…", "Đang tra…")}
        </div>
      ) : entry ? (
        <section className="c-card p-6 md:p-8">
          <DictionaryEntryView entry={entry} languageId={id} onLookup={go} />
        </section>
      ) : null}

      {recent.length > 0 && (
        <section className="space-y-2">
          <p className="c-stat-label">{t("Recently looked up", "Tra gần đây")}</p>
          <div className="flex flex-wrap gap-2">
            {recent.map((r) => (
              <button key={r.term} onClick={() => go(r.term)} className="c-chip c-chip-outline" title={r.meaning}>
                {r.term}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
