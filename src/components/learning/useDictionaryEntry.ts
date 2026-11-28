"use client";

import { useCallback, useRef, useState } from "react";
import type { DictEntry } from "@/lib/dictionaryEntry";

/**
 * Gọi `api/learning/dictionary/entry` cho một từ, dùng chung cho màn Từ điển và
 * ô tra nhanh. Lượt tra mới huỷ lượt cũ đang chờ, để bấm liên tiếp hai từ không
 * bị kết quả của từ trước đè lên.
 */
export function useDictionaryEntry(languageId: string) {
  const [entry, setEntry] = useState<DictEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<AbortController | null>(null);

  const lookup = useCallback(
    async (term: string) => {
      const cleaned = term.trim();
      if (!cleaned) return;
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/learning/dictionary/entry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ term: cleaned, languageId }),
          signal: controller.signal,
        });
        const json = await res.json();
        if (controller.signal.aborted) return;
        if (!json?.success) throw new Error(json?.error || "Không tra được");
        setEntry(json.entry);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setError((err as Error).message);
        setEntry(null);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [languageId]
  );

  return { entry, loading, error, lookup };
}
