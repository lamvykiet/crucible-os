# Đưa Apple Glass vào code

Chủ dự án chốt final ngày 30/11/2026. Nguồn sự thật duy nhất là
`thiet-ke/apple-glass/demo.html` cùng các ảnh cạnh nó. Mở demo, chép đúng giá trị
(màu, độ đục kính, blur, bo góc, cỡ chữ, khoảng cách, thông số lò xo). Đừng tự suy
diễn.

Nhánh `ui/apple-glass-code`, worktree `.claude/worktrees/apple-glass-code`.
Nhánh này tách từ `origin/main`. Chỉ push hay deploy khi chủ dự án bảo.

## Những gì đã chốt

**Nền và kính**
- Nền là mesh gradient đậm, cố định (`position: fixed`), dựng từ 5 màu:
  Mulled Wine `#842C35`, Nordic Pine `#354F46`, Raw Linen `#EADCC9`,
  Gingerbread `#B28C72`, Spiced Clay `#A3655B`.
- Thẻ nội dung là kính một lớp. Lớp mờ đặt ở `::before`, không đặt
  `backdrop-filter` trên chính thẻ (xem `AGENTS.md`).
- Mỗi trang có đúng một khối màu đặc. Theme sáng dùng Pine, theme tối dùng Linen
  với chữ mực.

**Màu theo nghĩa**
- Tốt là Pine, xấu là Wine.
- Màu nhóm biểu đồ là bộ OKLCH của bước 5C, xem `thiet-ke/apple-glass/bang-mau.png`.

**Chữ**
- Tiêu đề trang và câu kết luận ở đầu thẻ dùng Cormorant Garamond 600 nghiêng,
  cỡ ≥ 26px.
- Số, nhãn, nút và thân bài dùng font hệ thống: SF, dự phòng `system-ui`.
- Khu ngôn ngữ (các màn Tiếng Anh) dùng Lexend + Nunito. Đây là ngoại lệ có chủ ý,
  chỉ trong khu đó.

**Biểu đồ** giữ họ Kính: vòng cung rời có icon, cột "Heart rate", cánh hoa, vòng
tiến độ nhỏ. Chỉ đổi màu theo token mới.

**Vỏ ứng dụng**
- Sidebar kính nổi: rộng 264px khi mở, 76px khi thu.
- Ô tìm kiếm mở bảng lệnh ⌘K.
- Tab con của function lấy từ `src/lib/modules.tsx`.
- Đáy sidebar có thẻ ngữ cảnh, ưu tiên theo thứ tự: hoá đơn chờ duyệt, thẻ ôn đến
  hạn, nợ ≤ 3 ngày, xong.
- Menu avatar chứa Cài đặt, Trợ giúp, Đăng xuất.
- Bảng lệnh ⌘K vừa để tìm và đi tới trang, vừa để ghi nhanh bằng một câu. Câu ghi
  nhanh chỉ vào hàng chờ duyệt (`DraftReceipt`), chưa ghi sổ. Thẻ chỉ được gán khi
  người dùng gọi tên thẻ.
- Điện thoại:
  - tab bar kính, mục thường chỉ có icon, mục đang chọn là viên icon + nhãn 13px;
  - tab bar thu nhỏ khi lướt;
  - nút "+" tròn tách riêng;
  - tiêu đề lớn bằng serif, thu nhỏ khi cuộn.
- Chuyển động dùng lò xo ngắt được giữa chừng, tôn trọng reduced-motion và
  reduced-transparency.

**Bố cục từng trang**
- Tổng quan: lưới bento, chỉ từ 1240px.
- Tài chính: khối đặc Chi tiêu.
- Học tập: khối "Hôm nay học gì?".
- Khu ngôn ngữ: Trang Tiếng Anh, Lộ trình, Gõ câu theo AIO, dựng bằng kính. Giữ mục
  "Kỹ năng thi IELTS". Điện thoại không có tiêu đề serif lớn. Theme tối phủ đậm hơn.
- Thói quen: gộp "Hôm nay" và báo cáo vào một trang.
- Sức khoẻ: hồ sơ Chồng / Vợ, "trong sai số", 1RM Epley, tên bài tiếng Anh nguyên văn.

**Không dữ liệu giả.** Demo dùng số mẫu, còn code chỉ đọc API thật. Chỗ nào chưa có
số thì hiện trạng thái trống.

## Giai đoạn (mỗi giai đoạn: commit, tsc sạch, eslint không thêm lỗi, soát 375/1280 sáng/tối)

| GĐ | Việc | Trạng thái |
|---|---|---|
| P1 | Nền tảng: token màu/kính/nền mesh sáng-tối trong `globals.css` (tên demo + alias cho tên cũ), font (Cormorant 600 nghiêng + hệ thống; Lexend/Nunito chỉ khu ngôn ngữ, nạp ở P4), `.c-solid`, `.c-serif`, `.c-gl`, `.c-thick`, `.c-tile`, bộ máy lò xo `src/lib/spring.ts`, màu biểu đồ, cập nhật `AGENTS.md` + `docs/huong-thiet-ke-2026.md` + `docs/bieu-do.md` | **xong** (30/11) |
| P2 | Vỏ: Sidebar, TopBar, ⌘K, tab bar + nút + điện thoại, thẻ ngữ cảnh (số thật), menu avatar; bỏ QuickDock khỏi khung | **xong** (30/11) |
| P3 | Tổng quan (bento) + Tài chính | **xong** (30/11) — Tổng quan bento từ 1240px (tài sản ròng đọc `api/finance/networth`); Tài chính › Tổng quan có công tắc Tháng/Quý/Năm (Quý tính từ `ytdSeries`, Năm từ `api/finance/compare?period=year`; chưa có ngân sách theo quý/năm nên ô thứ hai là "Trung bình mỗi tháng"). Các tab con và phần Hôm nay/Tuần này/Tháng này phía dưới giữ nguyên (chỉ nhận token). Công tắc "Tháng 11/Tháng 12" trong thẻ cánh hoa của demo chưa làm — đổi tháng bằng ô chọn tháng ở đầu trang |
| P4 | Học tập + khu ngôn ngữ (phối hợp luồng hoc-tieng: tính năng/API là của họ) | **xong** (30/11) — Trang Tiếng Anh, Lộ trình, Gõ câu, Học tập; Lexend + Nunito nạp ở `languages/[id]/layout.tsx`. Chưa có API phút học theo ngày / phút theo kỹ năng theo tuần (Học tập hiện dùng số thẻ đã ôn mỗi ngày và band ước lượng) |
| P5 | Thói quen (gộp) + Sức khoẻ | **xong** (30/11) — Thói quen: một trang gộp Hôm nay + tỷ lệ 30 ngày + bản đồ nhiệt 14 tuần (nguồn: `api/habits`, `api/habits/reports?range=last&n=` — thêm `range=last` vào route báo cáo, công thức vẫn `completionRate`). Tab Báo cáo (tuần/tháng/năm, tâm trạng, lưới từng thói quen), Lịch tuần, Nhật ký, Bấm giờ giữ nguyên là tab con. Bản đồ nhiệt chỉ gồm thói quen theo ngày. Sức khoẻ: khối đặc + xu hướng (`TrendArea`) + hiệp mỗi nhóm cơ + buổi tập + kỷ lục; `computeRecords` trả thêm `prev` (mức trước kỷ lục). Giữ "Cần chú ý" và mục tiêu cân nặng. Cơ thể / Buổi tập chỉ nhận hàng chọn hồ sơ mới, nội dung giữ nguyên (P6) |
| P6 | Rà các trang còn lại tự nhận token (Knowledge, Cài đặt, Đăng nhập, modal), soát toàn bộ trên Dia | chờ |
