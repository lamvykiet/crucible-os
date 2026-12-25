# Finance: đánh giá lại phần trình bày (25/12/2026)

Chủ dự án bác bản `finance-thu-chi`: "bản xấu quá, các biểu đồ của tôi đâu". Yêu cầu
gốc là KẾT HỢP các biểu đồ và thêm phân tích đa chiều, không phải thay chúng.

## Sai ở đâu

| Bản bị bác | Vì sao hỏng |
|---|---|
| Vòng cung, cánh hoa, cột viên số bị bỏ, thay bằng thanh ngang xám | Mất ngôn ngữ thị giác chủ dự án đã duyệt 30/11 |
| Thẻ gần như đặc, thẻ nào cũng cùng cỡ | Mất chất kính và thứ bậc, không có điểm nhìn đầu tiên |
| Mọi chiều phân tích dùng chung một kiểu thanh | Đổi chiều mà hình không đổi, không thấy thêm gì |

Phần giữ lại: cách tính (thu, chi, trả gốc, so cùng số ngày) và `src/lib/explore.ts`.
Bản cũ hơn (trước `750c242`) đẹp nhưng dài 8.400px và không bấm sâu được.

## Mẫu đã xem và phần lấy về

| Nguồn | Lấy | Không lấy |
|---|---|---|
| Pinterest "Dashboard widgets design": thẻ màu, đồng hồ vạch 78%, mã vạch | Đồng hồ vạch, thanh mã vạch ngân sách | Mỗi thẻ một màu chói |
| Pinterest: bảng xanh lá có một thẻ đặc, cột gạch chéo | Một khối đặc giữa các thẻ kính (đã có sẵn) | |
| Pinterest: widget ma trận chấm | 100 chấm, mỗi chấm 1% | Chữ LED |
| Dribbble SpendIQ | Cột 12 tháng xếp bằng các viên bo tròn | Nền xanh đen |
| Dribbble Finzely | Cánh hoa (trùng với biểu đồ đang có) | |
| Dribbble Nivo | Đồng hồ có mốc so | Ma trận chấm không đọc ra số |

Trang đã mở: https://www.pinterest.com/ideas/dashboard-widgets-design/961735217656/ ,
https://in.pinterest.com/sappykatare/dashboard-design/ ,
https://dribbble.com/search/expense-tracker-data-visualization ,
https://dribbble.com/search/bento-finance-ui . Trang tìm kiếm Pinterest đòi đăng nhập
nên chỉ xem được trang chủ đề và bảng công khai.

## Luật cho bản mới

- Mỗi biểu đồ trả lời MỘT câu hỏi; tiêu đề là câu trả lời tính từ số liệu.
- Diện tích tỷ lệ với tiền (bong bóng, cánh hoa, lịch), không phải bán kính.
- Màu đi theo nhóm ở mọi biểu đồ; Mulled Wine chỉ cho nghĩa xấu và đường trung bình.
- Phân tích đa chiều: 4 chiều × 5 kiểu nhìn × 3 mốc so, bấm để soi sâu tới từng khoản.
- Nơi chi và nhóm phụ dùng chữ cái đầu thay icon, vì đó là dữ liệu người dùng tự đặt.
