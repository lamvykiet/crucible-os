# VERIFY · Finance v2

24/12/2026 · nhánh `feat/finance-v2`. Kiểm trên database giả chạy trong máy (321
giao dịch, 4 tài khoản, 2 khoản nợ). **Chưa chạy với dữ liệu thật.**

## Theo tiêu chí ở SPEC

| Mã | Kết quả | Bằng chứng |
|---|---|---|
| F1 | Đạt | `test-*.mjs` cho lịch đến hạn; hai khoản nợ hiện hai dòng trên trang chủ |
| F2 | Đạt | PUT chỉ đổi ghi chú một kỳ nợ: `source=debt`, tài khoản, cách trả còn nguyên |
| F3 | Đạt | Ngày 24/12: cả hai thẻ 767.000 ₫ (đã trừ hoàn 200.000 ₫) |
| F4 | Đạt | Lùi 2 ngày, thêm khoản 11.000 ₫, vẫn đứng ở 22/12 và thấy khoản đó |
| F5 | Đạt | Tổng theo bộ lọc, gom theo ngày. API trả đủ 121 dòng của tháng 12 |
| F6 | Đạt | Ở 375px: gõ số tiền, chạm nơi chi, chạm Lưu. Nút Lưu luôn thấy |
| F7 | Đạt | Lượt đầu và hai lượt cuối: các lỗi nêu ra đã sửa, trừ mục "Để lại" |
| G1 | Đạt | File tải thử có 64 bảng, `complete: true`; test so danh sách với schema |
| G2 | Đạt một phần | Đã báo lỗi và tải lại số thật; chưa thử cắt mạng giữa chừng |
| G3 | Đạt một phần | `npm test` chạy hết. Workflow GitHub chưa chạy lần nào vì chưa push |

## Kiểm chung

- `tsc` sạch, eslint 35 vấn đề có sẵn (trước 38), `npm test` 94/94, `next build` đạt.
- 9 tab Finance, trang chủ, Thói quen, Cài đặt, Knowledge ở 375px: không tràn
  ngang, không có màn báo lỗi. Tổng quan xem thêm ở 1280px, sáng và tối.
- Lịch sử, form ghi/sửa: xem ở theme sáng và tối. Các tab còn lại ở theme tối chỉ
  chụp, không soi kỹ.

- Sửa một kỳ nợ đã trả có món hàng, ảnh, nhóm tự đặt và phân bổ dự án 50%: tất cả
  còn nguyên, phân bổ tính lại theo số mới; bỏ "đã trả" thì sổ cái dự án bù về 0.

## Chưa kiểm

- Dữ liệu thật, điện thoại thật, Safari.
- Quét và duyệt hoá đơn trên trình duyệt (cần Gemini và Drive). Phần gợi ý tài khoản
  mới có test hàm.
- Chưa ai soát kỹ: phần dưới của `DashboardTab`, thân `IncomeTab`, route Dự án.

## Để lại

- Người dùng sửa "Nơi chi" bằng tay (không chọn gợi ý) thì nhóm và tài khoản đã điền
  vẫn giữ. Form có ghi rõ là điền theo nơi nào.
- Mật khẩu database vẫn nằm trong lịch sử git, xoá khỏi file là chưa đủ.
