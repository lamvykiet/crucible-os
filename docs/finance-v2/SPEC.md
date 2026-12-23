# SPEC · Finance v2 (bản xem trước)

24/12/2026 · Nhánh `feat/finance-v2`, tách từ `main` `3d58e73`.
Chủ dự án giao: cải tiến Crucible theo cách làm của "Second brain", soát lại
Finance, sáng có bản để xem. **Chưa duyệt để phát hành.**

Giới hạn: không push, không deploy, không đổi schema, không ghi dữ liệu thật.
Kiểm bằng database giả chạy trong máy.

## Vấn đề và tiêu chí

| Mã | Vấn đề | Đạt khi |
|---|---|---|
| F1 | Trang chủ báo "chưa có khoản nào đến hạn" cả khi tải lỗi; hai khoản nợ trùng tên bị gộp | Lỗi một nguồn thì nói rõ nguồn nào và cho thử lại; chỉ báo trống khi cả hai nguồn đủ; trùng tên vẫn hai dòng |
| F2 | Sửa giao dịch làm `source` thành `manual`, thuế/phí/giảm giá về 0. Kỳ trả nợ mất phần trả gốc | Trường form không gửi thì giữ nguyên trong DB |
| F3 | Thẻ Ngày không trừ hoàn tiền nên lệch với thẻ so sánh cạnh nó | Hai thẻ cùng một số |
| F4 | Không lùi được ngày, tuần | Có ‹ ›, không đi quá hôm nay, đổi ngày thì cả hai thẻ đổi |
| F5 | Lịch sử: không có tổng, cắt ở 100 dòng mà không báo, ngày ISO, tên nhóm tiếng Anh | Tổng theo đúng bộ lọc, gom theo ngày kèm tổng ngày, ngày dd/mm, báo khi bị cắt, đứng thứ 2 trong dải tab |
| F6 | Ghi một khoản chi mất ~6 chạm và phải cuộn | Số tiền ở đầu, viên nhóm hay dùng, chọn nơi chi thì điền nhóm + tài khoản lần trước, phần phụ gập lại, nút Lưu luôn thấy ở 375px |
| F7 | Lỗi do người soát độc lập tìm ra | Mỗi lỗi được sửa hoặc ghi lý do để lại |
| G1 | Sao lưu ghi "toàn bộ" nhưng chỉ xuất 9/65 bảng | Xuất mọi bảng của người dùng; có bài kiểm tra bắt bảng mới bị quên |
| G2 | Ghi thói quen hỏng mà không báo | Lỗi hiện ra, thử lại được, không ghi hai lần |
| G3 | Không có kiểm tra tự động; vài bài test nằm ngoài `npm test` | `npm test` chạy hết; có workflow GitHub |

## Quyết định tạm (chủ dự án đổi được)

1. Cách trả để "Theo tài khoản": suy từ loại tài khoản (thẻ → thẻ, ngân hàng →
   chuyển khoản, tiền mặt, ví). Đây là mặc định đề xuất ở demo 20/12.
2. Tổng ở Lịch sử tính trên toàn bộ dòng khớp bộ lọc, không theo số dòng đang vẽ.
3. Viên nhóm hay dùng: bốn nhóm dùng nhiều nhất trong toàn bộ lịch sử.

Ghi nhanh bằng câu (⌘K, bot) vẫn chỉ tạo bản nháp (chốt 20/12).
