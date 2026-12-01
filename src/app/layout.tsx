import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/lib/LanguageContext";
import { ThemeProvider } from "@/lib/ThemeContext";
import MainLayoutWrapper from "@/components/MainLayoutWrapper";

// Font nạp bằng next/font chứ không phải `@import url(fonts.googleapis.com)`:
// CSS @import chặn render — trình duyệt phải tải xong stylesheet của Google rồi
// mới vẽ. next/font tự host file font và nội tuyến @font-face, bỏ được một
// round-trip sang domain khác.

// Quyết định 30/11/2026 của chủ dự án (nguồn: thiet-ke/apple-glass/demo.html):
// - THÂN BÀI, số, nhãn, nút: font HỆ THỐNG (SF trên Apple, `system-ui` nơi khác;
//   chuỗi đầy đủ ở `--font-sans` trong globals.css). Không nạp gì — dấu tiếng
//   Việt do hệ điều hành vẽ.
// - TIÊU ĐỀ trang và câu kết luận ở đầu thẻ: Cormorant Garamond 600 NGHIÊNG, từ
//   26px trở lên (`.c-serif`, `.c-page-title`, `.c-h1`). Chỉ nạp đúng một kiểu
//   (600 italic): không có bản đứng, nên đừng dùng `font-family: var(--font-serif)`
//   mà không có `font-style: italic`. Subset `vietnamese` chỉ chứa phần dấu; chữ
//   Latin cơ bản ở `latin`, nên phải khai cả hai. Số lining bật ở CSS
//   (`font-feature-settings: "lnum"`).
// - Khu ngôn ngữ (các màn Tiếng Anh) sẽ dùng Lexend + Nunito — ngoại lệ có chủ ý,
//   chỉ trong khu đó. CHƯA nạp ở đây: P4 nạp riêng cho layout của khu ngôn ngữ để
//   các trang khác không tải thừa.
const serif = Cormorant_Garamond({
  subsets: ["vietnamese", "latin"],
  weight: ["600"],
  style: ["italic"],
  variable: "--font-serif-src",
  display: "swap",
});

// Chỉ còn dùng cho IPA, mã và bảng cú pháp (`font-mono` trong JSX). Không dùng
// cho giao diện.
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  weight: ["400"],
  variable: "--font-mono-src",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Crucible OS",
  description: "Personal Second Brain & Financial OS",
  // Tên + kiểu mở khi "Thêm vào Màn hình chính" trên iPhone. Icon do
  // src/app/apple-icon.png lo; manifest ở src/app/manifest.ts.
  appleWebApp: {
    capable: true,
    title: "Crucible",
    statusBarStyle: "default",
  },
};

// Next tự chèn thẻ viewport mặc định, nhưng mặc định đó KHÔNG có
// viewport-fit=cover. Thiếu nó thì env(safe-area-inset-*) luôn trả 0, và thanh
// nav dưới cùng nằm lọt dưới vạch home indicator của iPhone.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#CDB8A0" },
    { media: "(prefers-color-scheme: dark)", color: "#151312" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Theme sáng là mặc định của hệ, và nó do `:root` trong globals.css áp ngay
    // lúc trình duyệt phân tích CSS — không nháy màu, không cần script khởi
    // tạo. ThemeProvider chỉ đặt data-theme khi người dùng chọn tay.
    <html
      lang="vi"
      className={`${serif.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body suppressHydrationWarning>
        <ThemeProvider>
          <LanguageProvider>
            <MainLayoutWrapper>{children}</MainLayoutWrapper>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
