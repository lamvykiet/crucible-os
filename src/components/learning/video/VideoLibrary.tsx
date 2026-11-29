"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";
import type { VideoChannel } from "@/lib/videoChannels";

interface LibraryVideo {
  youtubeId: string;
  title: string;
  published: string;
  channelId: string;
}

const PAGE = 12;

/**
 * Thư viện video gợi ý — video mới của các kênh học tiếng Anh công khai, lọc
 * theo cấp và kênh. Bấm một video là thêm nó vào "Video của tôi" đúng như dán
 * link (`onPick`), nên đi tiếp luồng chép phụ đề – xem song ngữ – chép chính tả –
 * nói nhại đã có.
 */
export default function VideoLibrary({ onPick, busy }: { onPick: (url: string) => void; busy: boolean }) {
  const { t } = useLanguage();
  const [channels, setChannels] = useState<VideoChannel[]>([]);
  const [videos, setVideos] = useState<LibraryVideo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState<string>("all");
  const [channel, setChannel] = useState<string>("all");
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/learning/video-library", { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        if (controller.signal.aborted) return;
        if (!json?.success) throw new Error(json?.error || "Không tải được thư viện");
        setChannels(json.channels ?? []);
        setVideos(json.videos ?? []);
      })
      .catch((err) => err.name !== "AbortError" && setError(err.message));
    return () => controller.abort();
  }, []);

  const byId = new Map(channels.map((c) => [c.id, c]));
  const visible = (videos ?? []).filter((v) => {
    const c = byId.get(v.channelId);
    return (level === "all" || c?.level === level) && (channel === "all" || v.channelId === channel);
  });
  const levels = [...new Set(channels.map((c) => c.level))];

  return (
    <section className="space-y-3">
      <div>
        <p className="c-card-kicker">{t("Library", "Thư viện")}</p>
        <p className="c-help">
          {t(
            "New videos from English-learning channels. Pick one to add it — subtitles are written when you open it.",
            "Video mới của các kênh học tiếng Anh. Bấm một video để thêm — phụ đề được chép khi bạn mở."
          )}
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => { setLevel("all"); setShown(PAGE); }} className={`c-chip ${level === "all" ? "c-chip-solid" : "c-chip-outline"}`}>
          {t("All levels", "Mọi cấp")}
        </button>
        {levels.map((lv) => (
          <button key={lv} onClick={() => { setLevel(lv); setShown(PAGE); }} className={`c-chip ${level === lv ? "c-chip-solid" : "c-chip-outline"}`}>
            {lv}
          </button>
        ))}
        <select
          value={channel}
          onChange={(e) => { setChannel(e.target.value); setShown(PAGE); }}
          className="c-select w-auto"
          aria-label={t("Channel", "Kênh")}
        >
          <option value="all">{t("All channels", "Mọi kênh")}</option>
          {channels.map((c) => (
            <option key={c.id} value={c.id}>{c.name} · {c.level}</option>
          ))}
        </select>
      </div>

      {error ? (
        <p className="c-help">{error}</p>
      ) : !videos ? (
        <div className="flex items-center gap-2 c-help"><Loader2 size={16} className="animate-spin" />{t("Loading…", "Đang tải…")}</div>
      ) : visible.length === 0 ? (
        <p className="c-help">{t("No videos for this filter.", "Không có video nào khớp bộ lọc.")}</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {visible.slice(0, shown).map((v) => {
              const c = byId.get(v.channelId);
              return (
                <button
                  key={v.youtubeId}
                  onClick={() => onPick(`https://www.youtube.com/watch?v=${v.youtubeId}`)}
                  disabled={busy}
                  className="c-card p-0 overflow-hidden text-left hover:border-[var(--color-primary)] transition-colors"
                >
                  <span
                    className="block aspect-video bg-cover bg-center bg-[var(--color-surface-2)]"
                    style={{ backgroundImage: `url(https://i.ytimg.com/vi/${v.youtubeId}/mqdefault.jpg)` }}
                  />
                  <span className="block p-3 space-y-1">
                    <span className="block font-semibold leading-snug line-clamp-2">{v.title}</span>
                    <span className="flex items-center justify-between gap-2 c-stat-label">
                      <span className="truncate">{c?.name}</span>
                      <span className="flex-none">{c?.level}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 c-help">
                      <Plus size={12} /> {t("Add & study", "Thêm và học")}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {visible.length > shown && (
            <button onClick={() => setShown((n) => n + PAGE)} className="c-btn c-btn-secondary c-btn-sm">
              {t(`Show more (${visible.length - shown})`, `Xem thêm (${visible.length - shown})`)}
            </button>
          )}
        </>
      )}
    </section>
  );
}
