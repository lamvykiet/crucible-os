import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { VIDEO_CHANNELS } from "@/lib/videoChannels";

export const runtime = "nodejs";

/**
 * Thư viện video: video mới nhất của các kênh trong `VIDEO_CHANNELS`, đọc từ RSS
 * công khai của YouTube (mỗi kênh ~15 video). Không gọi AI, không ghi DB —
 * người học bấm một video thì màn Video thêm nó như dán link (lúc đó mới tốn
 * lượt AI chép phụ đề).
 *
 * RSS được Next lưu đệm 6 giờ, nên mở trang nhiều lần không bắn lại YouTube.
 * Bỏ Shorts: dưới một phút, không đủ để chép chính tả hay nói nhại.
 */

const REVALIDATE_SECONDS = 6 * 3600;

interface LibraryVideo {
  youtubeId: string;
  title: string;
  published: string;
  channelId: string;
}

const unescape = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

async function channelVideos(channelId: string): Promise<LibraryVideo[]> {
  const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, {
    next: { revalidate: REVALIDATE_SECONDS },
  });
  if (!res.ok) return [];
  const xml = await res.text();
  const out: LibraryVideo[] = [];
  for (const entry of xml.split("<entry>").slice(1)) {
    const id = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1];
    const link = entry.match(/<link rel="alternate" href="([^"]+)"/)?.[1] ?? "";
    if (!id || link.includes("/shorts/")) continue;
    out.push({
      youtubeId: id,
      title: unescape(entry.match(/<title>([^<]*)<\/title>/)?.[1] ?? ""),
      published: entry.match(/<published>([^<]+)<\/published>/)?.[1] ?? "",
      channelId,
    });
  }
  return out;
}

export async function GET() {
  const { user, response } = await requireUser();
  if (!user) return response;

  const results = await Promise.allSettled(VIDEO_CHANNELS.map((c) => channelVideos(c.id)));
  const videos = results
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .sort((a, b) => b.published.localeCompare(a.published));
  const failed = results.filter((r) => r.status === "rejected").length;

  return NextResponse.json({ success: true, channels: VIDEO_CHANNELS, videos, failedChannels: failed });
}
