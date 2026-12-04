"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Gamepad2, ChevronLeft, ChevronRight, Eye, EyeOff } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import Crumbs from "@/components/learning/Crumbs";
import { vocabPaths, readingLabels, CJK_FONT, langAttr, SpeakBtn, WordModal, cardLabel, meaning, type Word } from "./shared";

interface SetData {
  language: { id: string; code: string; name: string };
  path: { id: string; title: string; group: string; level: string; setCount: number };
  set: { index: number; deckId: string | null; added: number; learned: number; mastered: number; due: number };
  words: Word[];
}

/**
 * Một bộ từ: bảng từ (chữ · cách đọc · Hán-Việt · nghĩa), bấm một dòng mở thẻ chi tiết.
 * "Học bộ này" tạo bộ thẻ rồi vào thẳng phần chơi; bộ đã thêm thì nút đổi thành "Luyện".
 * Nút che nghĩa để tự kiểm tra nhanh trước khi chơi.
 */
export default function CjkSetView({ languageId, pathId, setNumber }: { languageId: string; pathId: string; setNumber: number }) {
  const { t } = useLanguage();
  const router = useRouter();
  const [data, setData] = useState<SetData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Word | null>(null);
  const [busy, setBusy] = useState(false);
  const [hide, setHide] = useState(false);
  const links = vocabPaths(languageId);
  const setIndex = setNumber - 1;

  const load = useCallback(
    (signal?: AbortSignal) =>
      fetch(`/api/learning/cjk?lang=${languageId}&path=${encodeURIComponent(pathId)}&set=${setIndex}`, { signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("load"))))
        .then(setData),
    [languageId, pathId, setIndex]
  );

  useEffect(() => {
    const c = new AbortController();
    load(c.signal).catch((e) => e?.name !== "AbortError" && setError(t("Set not found.", "Không tìm thấy bộ này.")));
    return () => c.abort();
  }, [load, t]);

  const start = async () => {
    if (!data) return;
    if (data.set.deckId) {
      router.push(links.playDeck(data.set.deckId));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/learning/cjk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang: languageId, path: pathId, set: setIndex }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      router.push(links.playDeck(json.deckId));
    } catch {
      setError(t("Could not add this set. Try again.", "Chưa thêm được bộ này. Thử lại nhé."));
      setBusy(false);
    }
  };

  if (error && !data) return <p className="c-alert c-alert-error">{error}</p>;
  if (!data) return <div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div>;

  const code = data.language.code;
  const labels = readingLabels(code);
  const showHv = data.words.some((w) => w.hv);

  return (
    <div className="space-y-6">
      <Crumbs
        items={[
          { label: t("Vocabulary", "Từ vựng"), href: links.home },
          { label: data.path.title, href: links.path(data.path.id) },
          { label: t(`Set ${setNumber}`, `Bộ ${setNumber}`) },
        ]}
      />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="c-kicker">{data.path.title}</p>
          <h1 className="c-h1">{t(`Set ${setNumber}`, `Bộ ${setNumber}`)}</h1>
          <p className="c-card-body mt-1">
            {data.set.deckId
              ? t(`${data.set.mastered}/${data.words.length} known · ${data.set.due} due`, `Thuộc ${data.set.mastered}/${data.words.length} · ${data.set.due} cần ôn`)
              : t(`${data.words.length} words`, `${data.words.length} từ`)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="c-btn c-btn-secondary" onClick={() => setHide((h) => !h)}>
            {hide ? <Eye size={16} /> : <EyeOff size={16} />} {hide ? t("Show meanings", "Hiện nghĩa") : t("Hide meanings", "Che nghĩa")}
          </button>
          <button className="c-btn c-btn-primary" onClick={start} disabled={busy}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : data.set.deckId ? <Gamepad2 size={16} /> : <Plus size={16} />}
            {data.set.deckId ? t("Practise", "Luyện bộ này") : t("Learn this set", "Học bộ này")}
          </button>
        </div>
      </div>
      {error && <p className="c-alert c-alert-error">{error}</p>}

      <div className="c-card p-0 overflow-hidden">
        <ul className="divide-y divide-[var(--color-border)]">
          {data.words.map((w, i) => {
            const lab = cardLabel(w.card, t);
            return (
              <li key={w.w + i}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setOpen(w)}
                  onKeyDown={(e) => e.key === "Enter" && setOpen(w)}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-[var(--color-surface-2)] cursor-pointer"
                >
                  <span className="w-6 text-right c-help tabular-nums">{i + 1}</span>
                  <span lang={langAttr(code)} style={CJK_FONT} className="text-2xl font-medium min-w-[3.5rem]">{w.w}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-[var(--color-text-muted)] truncate">
                      {[w.r, w.p].filter(Boolean).join(" · ")}
                      {showHv && w.hv ? <span className="ml-2 uppercase tracking-wide text-[11px]">{w.hv}</span> : null}
                    </p>
                    <p className={`truncate ${hide ? "blur-sm select-none" : ""}`}>{meaning(w)}</p>
                  </div>
                  {lab && <span className={`c-chip ${lab.cls} hidden sm:inline-flex`}>{lab.text}</span>}
                  <SpeakBtn text={w.w} code={code} />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="c-help">
        {labels.r && `${labels.r}`}{labels.r && labels.p ? " · " : ""}{labels.p}
        {showHv ? t(" · small caps = Sino-Vietnamese reading", " · chữ in nhỏ = âm Hán-Việt") : ""}
      </p>

      <div className="flex justify-between">
        {setIndex > 0 ? (
          <Link href={links.set(data.path.id, setIndex - 1)} className="c-btn c-btn-tertiary"><ChevronLeft size={16} /> {t(`Set ${setNumber - 1}`, `Bộ ${setNumber - 1}`)}</Link>
        ) : <span />}
        {setIndex + 1 < data.path.setCount && (
          <Link href={links.set(data.path.id, setIndex + 1)} className="c-btn c-btn-tertiary">{t(`Set ${setNumber + 1}`, `Bộ ${setNumber + 1}`)} <ChevronRight size={16} /></Link>
        )}
      </div>

      {open && <WordModal word={open} code={code} onClose={() => setOpen(null)} />}
    </div>
  );
}
