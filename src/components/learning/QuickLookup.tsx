"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X, Loader2, AlertCircle } from "lucide-react";
import DictionaryEntryView from "./DictionaryEntryView";
import { useDictionaryEntry } from "./useDictionaryEntry";
import { useLanguage } from "@/lib/LanguageContext";

/** Một từ hoặc cụm ngắn tiếng Anh (≤ 4 chữ) — thứ đáng mở từ điển. */
const LOOKUPABLE = /^[A-Za-z][A-Za-z'’-]*(?: [A-Za-z][A-Za-z'’-]*){0,3}$/;

/**
 * Tra nhanh: bôi đen một từ tiếng Anh ở bất kỳ màn học tiếng nào → hiện nút
 * "Tra" cạnh chỗ chọn → bấm thì mở mục từ điển đầy đủ mà không rời trang.
 *
 * Gắn ở layout của `/learning/languages/[id]`, nên phủ mọi màn học tiếng (đọc,
 * video, gõ câu, dịch…) mà không đụng vỏ giao diện chung. Chỉ bật cho tiếng Anh.
 *
 * Bỏ qua chữ bôi trong ô nhập: ở đó người học đang gõ, không phải đang đọc.
 * Mọi lớp nổi ở đây là `fixed` + nền `--glass-solid` đặc, KHÔNG backdrop-filter
 * (xem AGENTS.md — lớp nổi phải đặc, kẻo chữ hai lớp đọc chồng lên nhau).
 */
export default function QuickLookup({ languageId }: { languageId: string }) {
  const { t } = useLanguage();
  const [enabled, setEnabled] = useState(false);
  const [pick, setPick] = useState<{ text: string; x: number; y: number } | null>(null);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const { entry, loading, error, lookup } = useDictionaryEntry(languageId);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/learning/languages", { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        const lang = (json?.languages ?? []).find((l: { id: string; code: string }) => l.id === languageId);
        setEnabled(lang?.code === "en");
      })
      .catch(() => {});
    return () => controller.abort();
  }, [languageId]);

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const read = () => {
      const sel = window.getSelection();
      const text = sel?.toString().replace(/\s+/g, " ").trim() ?? "";
      if (!sel || sel.rangeCount === 0 || !LOOKUPABLE.test(text)) {
        setPick(null);
        return;
      }
      const anchor = sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement;
      if (anchor?.closest("input, textarea, [contenteditable='true'], [data-quick-lookup]")) {
        setPick(null);
        return;
      }
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect.width && !rect.height) return;
      setPick({
        text,
        x: Math.min(window.innerWidth - 72, Math.max(8, rect.left + rect.width / 2 - 32)),
        y: rect.bottom + 8 > window.innerHeight - 48 ? rect.top - 44 : rect.bottom + 8,
      });
    };

    // selectionchange bắn liên tục khi kéo chọn — chờ người dùng dừng tay.
    const onChange = () => {
      clearTimeout(timer);
      timer = setTimeout(read, 250);
    };
    const onScroll = () => setPick(null);
    document.addEventListener("selectionchange", onChange);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
      window.removeEventListener("scroll", onScroll);
    };
  }, [enabled]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!enabled) return null;

  const start = (term: string) => {
    setOpen(true);
    setPick(null);
    lookup(term);
    panelRef.current?.scrollTo({ top: 0 });
  };

  return (
    <>
      {pick && !open && (
        <button
          data-quick-lookup
          // mousedown chứ không click: click làm mất vùng chọn trước khi kịp đọc.
          onMouseDown={(e) => {
            e.preventDefault();
            start(pick.text);
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            start(pick.text);
          }}
          className="fixed z-50 c-btn c-btn-primary c-btn-sm shadow-xl"
          style={{ left: pick.x, top: pick.y }}
        >
          <Search size={14} />
          {t("Look up", "Tra")}
        </button>
      )}

      {open && (
        <div
          data-quick-lookup
          ref={panelRef}
          role="dialog"
          aria-label={t("Quick dictionary", "Tra nhanh")}
          className="fixed z-50 inset-x-0 bottom-0 max-h-[70vh] md:inset-x-auto md:right-6 md:bottom-6 md:w-[420px] md:max-h-[70vh] overflow-y-auto rounded-t-3xl md:rounded-3xl border border-[var(--color-border)] bg-[var(--glass-solid)] shadow-xl p-5 pb-[max(20px,env(safe-area-inset-bottom))]"
        >
          <div className="flex items-center justify-between mb-3">
            <p className="c-card-kicker">{t("Quick dictionary", "Tra nhanh")}</p>
            <button
              onClick={() => setOpen(false)}
              className="c-btn c-btn-tertiary c-btn-sm"
              aria-label={t("Close", "Đóng")}
            >
              <X size={16} />
            </button>
          </div>
          {error ? (
            <div className="c-alert c-alert-error">
              <AlertCircle size={18} className="icon" />
              <p>{error}</p>
            </div>
          ) : loading && !entry ? (
            <div className="flex items-center gap-2 c-help py-6">
              <Loader2 size={16} className="animate-spin" />
              {t("Looking up…", "Đang tra…")}
            </div>
          ) : entry ? (
            <div className={loading ? "opacity-60" : undefined}>
              <DictionaryEntryView entry={entry} languageId={languageId} onLookup={start} compact />
              <a
                href={`/learning/languages/${languageId}/dictionary?q=${encodeURIComponent(entry.term)}`}
                className="c-btn c-btn-tertiary c-btn-sm mt-3 -ml-3"
              >
                {t("Open full entry", "Mở mục từ đầy đủ")}
              </a>
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}
