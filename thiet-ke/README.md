# Thiết kế giao diện Crucible — các phiên bản đang giữ

Mỗi phong cách là MỘT thư mục, đặt theo tên phong cách. Trong đó chỉ có
`demo.html` (một file tự chứa, dữ liệu mẫu) và vài ảnh chụp. Sửa một phong cách
thì ghi đè trong thư mục của nó; mỗi vòng sửa là một commit, nên bản trước vẫn xem
lại được bằng `git log -- thiet-ke/<tên>/`.

| Thư mục | Trạng thái |
|---|---|
| `apple-glass/` | **Đang chạy trong code (chốt 30/11/2026; P1–P6 xong trên nhánh `ui/apple-glass-code`, chờ merge)** — nguồn sự thật của `src/app/globals.css`; kế hoạch `docs/apple-glass-vao-code.md`. Lịch sử các bước demo: (26/11/2026): chữ SF, kính chỉ ở lớp điều hướng, thẻ nền đặc, chuyển động lò xo kiểu Apple. Bước 1 (27/11): sidebar nổi thu/mở, biểu đồ kiểu Kính. Bước 2 (28/11): sidebar Kính chính thức, thử 3 xu hướng. Bước 3 (28/11): bảng màu 5 màu do chủ dự án chọn (Mulled Wine `#842C35`, Nordic Pine `#354F46`, Raw Linen `#EADCC9`, Gingerbread `#B28C72`, Spiced Clay `#A3655B`; nhấn/tốt = Pine, xấu = Wine, Gingerbread và Clay chỉ cho mảng màu); ba xu hướng thành chính thức (bảng lệnh ⌘K, lưới bento ≥1240px, thẻ ngữ cảnh đáy sidebar) nên bỏ công tắc; bỏ nút chọn màu nhấn; nút ✦ chỉ còn để xem thử các trạng thái thẻ ngữ cảnh. Bước 4 (28/11): thẻ nội dung trở lại là kính một lớp (blur ở `::before`) trên nền mesh đậm cố định từ 5 màu, ô Dòng tiền là mảng Pine đặc duy nhất, tiêu đề trang + câu kết luận của thẻ dùng serif nghiêng (Cormorant Garamond, đổi bằng `?serif=fraunces\|playfair`), lượt unslop bớt chữ phụ/icon thừa, màu nhóm biểu đồ đổi để Mulled Wine chỉ còn nghĩa "xấu". Bước 5 (28/11): chốt Cormorant Garamond 600 nghiêng làm serif duy nhất (bỏ `?serif=`, chỉ tải một font, serif nhỏ nhất 26px); 5A trang Tài chính theo ngôn ngữ Tổng quan (hero Chi tiêu là mảng Pine đặc duy nhất, câu kết luận serif, bỏ số lặp và cột trạng thái); 5B điện thoại 375px (banner thẻ ngữ cảnh đầu Tổng quan, thẻ xếp theo độ quan trọng, tiêu đề thu nhỏ bằng serif, sheet kính dày); 5C theme tối có chiều sâu (mesh wine/pine/clay + quầng sáng, kính tối sáng hơn nền, khối đặc là Linen) và bộ màu nhóm phối lại theo OKLCH (xem `bang-mau.png`). Bước 6 (28/11): tab bar điện thoại chỉ icon (mục chọn là viên icon + nhãn 13px, trượt và giãn bằng lò xo; xem `tabbar-375.png`), đo lại tương phản lớp nổi (⌘K, sheet, popover, menu, tooltip, toast, tab bar; sáng + tối đều đạt) và tăng độ đục tint ở chỗ chưa đạt; dựng thêm ba trang: Học tập (`?view=hoctap`), Thói quen (`?view=thoiquen`), Sức khoẻ (`?view=suckhoe`, `&person=vo`), sidebar có tab con cho cả bốn function, điện thoại vào Sức khoẻ bằng nút tim. Ảnh: `hoctap-*`, `thoiquen-*`, `suckhoe-*`. Bước 7 (30/11): **khu ngôn ngữ theo AIO dựng bằng kính** — vào từ Học tập › Ngôn ngữ (hoặc hàng Tiếng Anh ở Học tập), ba màn `?view=tienganh` / `lotrinh` / `gocau`, `&path=none` = chưa thiết lập lộ trình. Giữ từ AIO: Lexend + Nunito (chỉ trong khu này), hero bo 36px có lớp chồng lệch, chip cấp độ, nút viên có gờ dưới, kế hoạch hôm nay, 7 thẻ chế độ pastel có băng dính, Lộ trình và Gõ câu. Đổi sang kính: khối giấy = kính một lớp (blur ở `::before`), lớp chồng lệch = tấm kính thứ hai ở `::after`, thẻ pastel = kính + tint 30%, băng dính = mảnh kính đục hơn; tối có lớp phủ tối để chữ đạt 4,5:1. Số liệu trang Học tập đã khớp (cấp A2, 14 câu chờ ôn, bài Used to). Ảnh: `tienganh-*`, `lotrinh-1280`, `gocau-*`, `tienganh-chua-thiet-lap-1280`. |
| `finance-2027/` | **Chờ duyệt (25/12/2026)** — thay cho `finance-thu-chi/`. Ba tab Tài chính theo đúng ngôn ngữ Apple Glass đã duyệt (khối Pine đặc, vòng cung, cánh hoa, cột viên số, tile icon màu), thêm đồng hồ vạch, mã vạch, dòng tiền, bong bóng, lịch bong bóng, cột viên xếp chồng, chấm 1%. Phân tích đa chiều = một sân khấu, năm kiểu nhìn, các hạt icon trượt sang vị trí mới khi đổi kiểu. Số liệu mẫu. Đánh giá: `docs/trends/2026-12-25-finance-bieu-do.md`. |
| `finance-thu-chi/` | **Chủ dự án KHÔNG chấp nhận (25/12/2026)**: xấu, thay biểu đồ theo xu hướng bằng thanh ngang đơn thuần. Đang nằm trong code nhánh `feat/finance-v2` (chưa push) cho tới khi `finance-2027/` được duyệt; phần tính số (`src/lib/explore.ts`) giữ lại. |

Khi một phương án được duyệt và đưa vào code, thư mục của bản bị thay thế bị xoá
(lịch sử vẫn ở git) và bảng này cập nhật.

## Đã xoá khỏi cây (xem lại bằng git)

| Phong cách | Commit cuối còn file | Đường dẫn cũ |
|---|---|---|
| v3 "Mật ong & Bạch đàn" (19/10/2026) | `79a783d` | `1991-new-design/SKILL.md`, `crucible-v3.css`, `demo/index.html` |
| "Sương sớm" (17/11/2026, bỏ) | `79a783d` | `1991-new-design/demo/suong-som/`, `.claude/skills/suong-som-design/` |
| Kính + chuyển động Apple (26/11/2026, bị thay bởi `apple-glass/`) | `79a783d` | `1991-new-design/demo/apple/` |
| Hệ "Function · Kính" (17/11/2026, bị Apple Glass thay; xoá ở P6) | `d467be9` | `thiet-ke/kinh/demo.html`, `taichinh-1280.png`, `tongquan-1280.png`, `tongquan-375.png` |

Ví dụ: `git show 79a783d:1991-new-design/demo/apple/demo.html > /tmp/apple.html`, hoặc `git show d467be9:thiet-ke/kinh/demo.html > /tmp/kinh.html`.
