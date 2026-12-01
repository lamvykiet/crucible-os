import type { MetadataRoute } from "next";

// Cho phép "Thêm vào Màn hình chính" (iPhone) / "Cài đặt ứng dụng" (Android,
// Chrome) mở Crucible như một app riêng, có icon. Ảnh icon nằm ở
// public/icons/ (Android) và src/app/apple-icon.png (iPhone) — sinh từ cùng
// một ảnh gốc 1024px của chủ dự án (01/12/2026).
// `/manifest.webmanifest` phải nằm ngoài proxy đăng nhập (xem matcher trong
// src/proxy.ts): trình duyệt tải manifest KHÔNG kèm cookie.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Crucible OS",
    short_name: "Crucible",
    description: "Personal Second Brain & Financial OS",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F3EDE8",
    theme_color: "#CDB8A0",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
