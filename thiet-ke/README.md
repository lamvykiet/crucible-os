# Thiết kế giao diện Crucible — các phiên bản đang giữ

Mỗi phong cách là MỘT thư mục, đặt theo tên phong cách. Trong đó chỉ có
`demo.html` (một file tự chứa, dữ liệu mẫu) và vài ảnh chụp. Sửa một phong cách
thì ghi đè trong thư mục của nó; mỗi vòng sửa là một commit, nên bản trước vẫn xem
lại được bằng `git log -- thiet-ke/<tên>/`.

| Thư mục | Trạng thái |
|---|---|
| `kinh/` | **Đang chạy** trên production (duyệt 17/11/2026). Nguồn sự thật của `src/app/globals.css`. |
| `apple-glass/` | **Chờ duyệt** (26/11/2026): chữ SF, kính chỉ ở lớp điều hướng, thẻ nền đặc, chuyển động lò xo kiểu Apple. Bước 1 (27/11): sidebar nổi thu/mở, biểu đồ trả về kiểu Kính. Bước 2 (28/11): sidebar Kính là chính thức (nền gradient 3 quầng), thử 3 xu hướng bật/tắt bằng nút ✦ trên thanh công cụ: bảng lệnh ⌘K có ghi nhanh bằng câu, lưới bento cho Tổng quan, thẻ ngữ cảnh đáy sidebar; sửa 4 lỗi (nút thu/mở, cột nhấn đặc, nút + nổi, sidebar thấp). |

Khi một phương án được duyệt và đưa vào code, thư mục của bản bị thay thế bị xoá
(lịch sử vẫn ở git) và bảng này cập nhật.

## Đã xoá khỏi cây (xem lại bằng git)

| Phong cách | Commit cuối còn file | Đường dẫn cũ |
|---|---|---|
| v3 "Mật ong & Bạch đàn" (19/10/2026) | `79a783d` | `1991-new-design/SKILL.md`, `crucible-v3.css`, `demo/index.html` |
| "Sương sớm" (17/11/2026, bỏ) | `79a783d` | `1991-new-design/demo/suong-som/`, `.claude/skills/suong-som-design/` |
| Kính + chuyển động Apple (26/11/2026, bị thay bởi `apple-glass/`) | `79a783d` | `1991-new-design/demo/apple/` |

Ví dụ: `git show 79a783d:1991-new-design/demo/apple/demo.html > /tmp/apple.html`.
