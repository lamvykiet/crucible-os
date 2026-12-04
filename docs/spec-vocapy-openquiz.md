# Spec tính năng: VocaPy + OpenQuiz (courses) → Crucible OS

> Nguồn: chỉ HTML công khai và bundle JS tĩnh (vocapy.com/assets, openquiz.ai/assets), đọc ngày 04/12/2026.
> Không gọi API nào. Tên endpoint ghi dưới đây chỉ là **bằng chứng tính năng**, lấy từ chuỗi trong code.
> Chỉ lấy **cấu trúc, luật, con số**; không chép lời giảng, câu ví dụ hay câu hỏi bài tập. Danh sách
> tiêu đề ngữ pháp ở Phụ lục A là định danh ngắn (id + tiêu đề).
>
> Ký hiệu: ✅ = đọc thấy trong code; ⚙️ = suy ra từ code (logic rõ, nhưng không có nhãn UI);
> 📚 = kiến thức chung về kỳ thi, KHÔNG lấy từ VocaPy (VocaPy tải cấu trúc đề từ API).

---

## 0. Tóm tắt kiến trúc VocaPy

- SPA React (Chakra UI). Bốn "ngôn ngữ học" chọn ở thanh trên: `zh-CN` (Trung giản thể), `zh-TW`
  (Trung phồn thể, nhãn ngắn "Đài"), `ja-JP`, `ko-KR`. Lưu `localStorage.learningLanguage`.
- Thang cấp độ theo ngôn ngữ ✅:
  - zh-CN: HSK1–HSK6 · zh-TW: TOCFL1–TOCFL6 · ja-JP: N5→N1 · ko-KR: TOPIK1–TOPIK6
  - Riêng phần **Luyện đề**: zh-TW dùng `BAND_A/B/C`, ko-KR dùng `TOPIK_I/TOPIK_II`; HSK có 2 phiên bản đề `2.0` (mặc định) và `3.0`.
- **Dữ liệu từ vựng KHÔNG đóng gói** — đến từ API (`/vocabularies`, `/categories`, `/paths/*`, `/word-sets/:id/vocabularies`).
  Không đếm được số từ mỗi cấp từ code tĩnh. Thứ duy nhất đóng gói: (a) 170 mục từ HSK sơ cấp làm gợi ý tự điền trong form
  thêm từ, (b) toàn bộ **136 bài ngữ pháp tiếng Trung HSK1–6** (`grammarLessons.js`, 1,5 MB), (c) từ điển IME pinyin.
- Một mục từ có đúng 6 trường + bộ từ (xem §3). Không có Hán-Việt riêng (khi nhập file, cột Hán-Việt bị **gộp vào ô phiên âm**),
  không có bộ thủ, không có lượng từ riêng, không có audio file — phát âm bằng TTS trình duyệt.
- Tiền ảo "coin/xu" + cửa hàng + bảng xếp hạng + lớp học là lớp gamification/xã hội (bỏ qua, xem §12).

---

## 1. Trang chủ (`/home`)

Widget ✅:
1. **Ảnh đại diện** (bấm → cửa hàng). Bỏ.
2. **Ô thống kê 2×2**: `Tổng từ` · `Đã thuộc` · `Tiến độ %` = round(learned/total·100) · ô thứ tư đổi vai:
   nếu `dueCount > 0` → hiện **"Từ đến hạn"** (tô nổi, bấm → `/practice`), ngược lại → "Đã thuộc" (totalLearned của SRS).
3. **Chuỗi ngày học**: số ngày `currentStreak` + dải 7 chấm CN→T7 của tuần này, chấm có hoạt động hiện icon lửa, chấm hôm nay viền riêng.
4. **Truy cập nhanh**: Thêm từ · Luyện tập (Flashcard & Games) · Xếp hạng · Cộng đồng.
5. **Onboarding lần đầu** (cờ theo user trong localStorage): chọn ngôn ngữ → gợi ý "Lộ trình sẵn cho người mới" (3 bước: chọn lộ trình → mở từng bộ từ → học mới rồi quay lại SRS).

**Lịch hoạt động** (`ActivityCalendar`) ✅: lưới kiểu GitHub **90 ngày** gần nhất (≥13 cột tuần), ô 16px, khe 3px,
5 mức màu `level 0–4` (server trả `{date, count, level}`), tooltip "{ngày}: {count} lần học", nhãn tháng ở đầu cột.
**Không có "mục tiêu ngày"** (daily goal) trong code. Một lần "học" = một hoạt động được log (lưu game, ôn SRS, chép chính tả…);
nhiều API có cờ `skipActivityLog` để không tính trùng.

→ Crucible: đã có heatmap ở Thói quen; dùng lại, nguồn là `ReviewLog` của học tiếng.

---

## 2. Lộ trình (`/roadmap`)

Cấu trúc ✅: **Nhóm lộ trình** (tag lọc) → **Lộ trình (path)** → **Bộ từ (word set)** → **Từ**. Không có tầng "unit/lesson" ngữ pháp
trong lộ trình — lộ trình thuần là danh sách bộ từ có thứ tự.

- Trang danh sách: tiêu đề "LỘ TRÌNH HỌC", mục **Lộ trình đã ghim** (ghim/bỏ ghim, có thứ tự), hàng tag nhóm ("Tất cả" + từng nhóm),
  thẻ lộ trình có tiến độ. Lần đầu có spotlight hướng dẫn.
- Trang lộ trình: tên, badge "{n} từ vựng", badge "{learned}/{total} đã học ({%})", thanh tiến độ, bảng xếp hạng TOP 100 theo % hoàn thành (bỏ).
- Lưới **"Các bộ từ"**: mỗi thẻ hiện tên + số từ đã thuộc. Bấm → danh sách từ của bộ (lọc Tất cả/Đã thuộc/Chưa thuộc,
  tìm kiếm, phân trang, cột Từ/Phiên âm/Loại từ/Nghĩa/Ví dụ/Ghi chú, nút "Thuộc" từng từ, "Thêm vào bộ từ của tôi") → chọn game.
- **Luật mở khoá** ✅: `isLocked(index) = !(index === 0 || isVip)` — **chỉ bộ đầu tiên của mỗi lộ trình miễn phí**, còn lại cần PRO.
  **Không có mở khoá tuần tự** theo tiến độ. (Với Crucible: không khoá gì; nếu muốn có cảm giác "chặng", mở bộ k+1 khi bộ k ≥ 80% đã thuộc — đó là đề xuất, không phải VocaPy.)
- Tiến độ lộ trình = số từ `isLearned` / tổng; cập nhật đơn lẻ hoặc hàng loạt (`/paths/:id/progress[/bulk]`).
- SRS có thể chạy **theo phạm vi một lộ trình** (`/paths/:id/srs/overview|candidates|words|update|bulk-update`), mặc định lấy 20 ứng viên.
- Chọn game trong lộ trình: Quiz, Gõ từ, Nghe viết, Ghép cặp, Viết chữ, các game đặc biệt; mỗi game có modal chọn chế độ con (§5).
- Có nút "Tạo file Luyện viết" (in PDF, §5.9).

---

## 3. Từ vựng: mục từ, bộ từ, thêm từ

### 3.1 Trường của một mục từ ✅
| Trường | Ghi chú |
|---|---|
| `word` | Từ/cụm từ. ja: dạng `kanji/hiragana` (vd "X/Y" — cả hai đều được chấp nhận khi chấm). ko: hangul. zh-TW: chữ phồn thể. |
| `pronunciation` | zh-CN & zh-TW: **pinyin có dấu thanh** (nhãn "Pinyin"; zh-TW cũng pinyin, **không có chú âm/zhuyin** ở đâu cả). ja: **romaji** (không có furigana field; prompt AI ghi rõ "pronunciation phải là romaji Latin"). ko: "Phiên âm Latin" (romaja). |
| `partOfSpeech` | Chuỗi tự do, có datalist gợi ý (danh từ, động từ, tính từ, trạng từ, cụm từ, lượng từ, phó từ…). |
| `meaning` | Nghĩa tiếng Việt; nhiều nghĩa ngăn bằng `,` `;` `/`. |
| `example` | **Một chuỗi** dạng `câu gốc (nghĩa tiếng Việt)`; có thể chèn pinyin dạng `câu (pinyin) (nghĩa)` — code tách được 3 phần. |
| `notes` | "Ghi chú mở rộng" (đồng/trái nghĩa, cách dùng…). |
| `categoryId` | Bộ từ chứa nó (bắt buộc). |
| trạng thái | `isLearned` (thuộc/chưa) + SRS `srsLevel 0–5`, `nextReviewDate`, `lastReviewedAt`. |

Không có: Hán-Việt riêng, bộ thủ, số nét, lượng từ riêng, audio thu sẵn, ảnh. Thứ tự nét chỉ xuất hiện trong game Viết (§5.8) qua
thư viện Hanzi Writer, dữ liệu nét tải từ `cdn.jsdelivr.net/npm/hanzi-writer-data` (cho cả chữ Hán và Kanji).

→ Crucible nên thêm (VocaPy thiếu, có giá trị với người Việt học Trung): `hanViet`, `measureWord`, `traditional` (khi học zh-CN muốn thấy phồn thể), `audioUrl` tuỳ chọn.

### 3.2 Bộ từ & thư mục ✅
- **Bộ từ** (`category`): tên, mô tả, biểu tượng, **ngôn ngữ của bộ từ** (bộ chỉ hiện khi đang học ngôn ngữ đó), công khai/chia sẻ link, sao chép.
- **Thư mục** (folder) chứa nhiều bộ từ; thư mục có thể chia sẻ công khai, có upvote, tab Thịnh hành/Mới nhất (cộng đồng — bỏ).
- Sao chép bộ từ: "thành bộ mới" hoặc "ghép vào bộ có sẵn (bỏ qua từ trùng)". Xuất file bộ từ.
- Trùng lặp: khi lưu hàng loạt, **từ trùng + cùng loại từ** bị loại.
- Sửa hàng loạt trong bảng (inline edit, "{n} dòng đang chờ lưu").

### 3.3 Trang Từ vựng (`/words`) ✅
Thống kê Tổng/Thuộc/Chưa; tìm; lọc Tất cả/Đã thuộc/Chưa thuộc; chọn nhiều → đánh dấu thuộc/chưa thuộc/xoá; nút phát âm.
Năm đường thêm từ:
1. **Form một từ** (WordModal) — gõ từ thì gợi ý tự điền từ từ điển nhỏ đóng gói.
2. **Thêm nhiều** (bảng nhiều dòng) + nút **"Điền đầy đủ bằng AI"**: người dùng nhập từ HOẶC nghĩa, AI điền cột thiếu (giới hạn số dòng/lượt).
3. **Paste nhanh**: mỗi dòng `word | pronunciation | partOfSpeech | meaning | example | notes`; kèm prompt mẫu để dán sang AI ngoài.
4. **Nhập Excel/CSV**: cột theo thứ tự trên, header tuỳ chọn; nhận diện header bằng bí danh (vd `pinyin/romaji/romaja/phienam`, `hanviet` → gộp vào phiên âm, `nghia/vietnamese/translation`…).
5. **"Tạo từ vựng với AI"**, 3 tab: *Nhập chủ đề* (hoặc dán đoạn văn để AI trích), *Đọc hiểu* (dán đoạn văn rồi **bôi đen** từ muốn học, tối đa 30 từ), *Ảnh/Tài liệu* (ảnh PNG/JPG/WEBP/GIF, PDF, DOCX; chọn khoảng trang, tối đa N trang/lượt). AI trả tối đa 100 từ/lần; người dùng tick chọn rồi lưu vào bộ.
Prompt AI có luật riêng theo ngôn ngữ (zh-TW: phải phồn thể + cách nói Đài Loan; ja: word kanji/hiragana, pronunciation romaji; ko: hangul + Latin; ví dụ luôn kèm nghĩa Việt trong ngoặc).

Giới hạn gói (bỏ qua cho Crucible, chỉ để biết): Free lưu 500 từ, AI 2 lượt/ngày; PRO 5.000–10.000 từ, 100 lượt/ngày.

---

## 4. SRS (ôn tập ngắt quãng)

### 4.1 Thuật toán ✅ (Leitner 6 hộp, nhị phân đúng/sai)
| Level | Ôn lại sau |
|---|---|
| 0 | Ngay (từ mới hoặc vừa sai) |
| 1 | 1 ngày |
| 2 | 3 ngày |
| 3 | 7 ngày |
| 4 | 14 ngày |
| 5 | **Cấu hình**: 0 = "Đã thuộc, không ôn nữa" (mặc định) hoặc 15 / 30 / 45 / 60 ngày |

- **Đúng → lên 1 level**; **sai → về Level 0**, ôn lại ngay. Không có nút Hard/Easy.
- Đổi chu kỳ Level 5 áp dụng cho cả từ đang ở Level 5 (server tính lại `nextReviewDate`, `recomputeSRSLevel5`).
- `isDue = level == 0 || nextReviewDate <= now`. Người dùng **có thể chỉnh tay level** của từng từ (select Lv0–Lv5) trong danh sách SRS.
- Từ vào SRS khi đã được học/đánh dấu (Level 0 = "Từ mới"; `level0ReadyCount` đếm riêng).

### 4.2 Màn "Tổng quan SRS" ✅
- Biểu đồ cột **phân bố từ theo level** (Mới, Lv1…Lv5; chiều cao tương đối, tối thiểu 8%).
- Badge "🔥 Đến hạn: n từ" / "✅ Hết từ đến hạn", "📚 Level 0: n từ", "Tổng: n từ đã học", "Lần ôn kế: {đếm ngược}".
- Danh sách từ đang học: lọc theo bộ từ, theo level hoặc "Đến hạn", phân trang; cột trạng thái: "Đã thuộc" (L5 không lịch) / "Từ mới" / "Ngay bây giờ" / đếm ngược.
- Chọn số từ cho phiên (mặc định 20, không vượt số đến hạn) → "Bắt đầu ôn tập".

### 4.3 Chọn loại câu hỏi theo level (`srsLevelGameSettings`) ✅
Mỗi **cấp chuyển** "Level k → k+1" (k = 0..4) gán **một** kiểu trong 4: `flashcard` (Thẻ) · `multiplechoice` (Quiz) · `typing` (Gõ từ) · `listening` (Nghe và viết).

Mặc định:
```
L0→1: multiplechoice   L1→2: multiplechoice   L2→3: typing   L3→4: listening   L4→5: listening
```
Luật phiên:
1. Lấy từ đến hạn → nếu **< 4 từ** → cả phiên thành **Flashcard** (thuộc/quên). Nếu **bất kỳ level nào đặt "Thẻ"** → cả phiên thành Flashcard.
2. Ngược lại chạy game **"mixed / srs_adaptive"**: với mỗi từ, đọc level hiện tại → lấy kiểu đã gán; nếu không có thì random trong `[quiz, typing, listening]`. Nếu kiểu là quiz mà tổng số từ < 4 → đổi sang typing.
3. **Level ≥ 3: tắt gợi ý** (không có nút Gợi ý trong game gõ/nghe).
4. Kết thúc phiên: mỗi từ đúng → `isCorrect=true` (lên level), sai → về 0; gửi hàng loạt.
5. Có preset nhanh "Tất cả Thẻ" / "Tất cả Quiz"; bấm game khác khi đang "Thẻ toàn bộ" thì reset về Quiz.

### 4.4 Gợi ý & điểm trong game gõ/nghe ✅
- Tối đa **3 gợi ý**/câu (Ctrl+Space): lần 1 lộ 1 ký tự ngẫu nhiên, lần 2 lộ 2 ký tự, lần 3 lộ **một nửa** số ký tự; còn lại là `_`.
- Điểm câu gõ đúng: **10 / 8 / 6 / 3** khi dùng 0 / 1 / 2 / 3 gợi ý. Quiz đúng: 10.
- Combo đúng liên tiếp: ≥3 → +2, ≥5 → +5, ≥10 → +8 mỗi câu. Sai → combo về 0.
- Xem câu ví dụ: Ctrl+E (ví dụ có che từ đích).
- Đồng hồ mỗi câu (tuỳ chọn, mặc định 30s, 15–60s bước 5s); tíc tắc khi ≤10s, gấp khi ≤5s; hết giờ = nộp đáp án đang gõ (rỗng = sai).
- Tự chuyển câu sau khi hiện đáp án (mặc định bật, 3s, chỉnh 3–10s).

### 4.5 Chấm đáp án gõ ✅ (chi tiết đáng chép)
- Chuẩn hoá: NFKC, lowercase, gộp khoảng trắng, đồng nhất gạch/nháy; **đồng nhất biến thể chữ phồn thể** (臺→台, 裏→裡, 爲→為…).
- Đáp án mẫu được tách thành nhiều dạng chấp nhận: cả chuỗi; phần ngoài ngoặc; phần trong ngoặc; tách theo `/ | 、 , ; -`.
  Với chữ CJK/Hangul, so sánh **bỏ hết khoảng trắng**.
- **Pinyin**: bỏ dấu thanh được (so cả bản có dấu và không dấu), bỏ khoảng trắng/nháy/gạch (`xue xi` = `xuéxí` = `xuexi`). Có
  phản hồi "đang đúng hướng" khi chuỗi gõ là **tiền tố** của một đáp án chấp nhận.
- **Nghĩa tiếng Việt** (chế độ gõ nghĩa): so từng nghĩa tách bởi `, ; /`, chấp nhận bản bỏ dấu tiếng Việt.
- ja: tách `kanji/kana`; bỏ đuôi `する` (ja) / `하다` (ko) khi tìm từ trong câu ví dụ để che.
- Phím Enter không nộp khi IME đang composing (`isComposing`/keyCode 229).

---

## 5. Luyện tập / Games (`/practice`, `/games`)

### 5.1 Màn thiết lập ✅
Bộ lọc: **Bộ từ** (chọn nhiều, theo thư mục) · **Bộ lọc** Chưa thuộc/Đã thuộc/Tất cả · **Thứ tự** Ngẫu nhiên/Theo thứ tự ·
**Số lượng** 10/20/50/… từ. Badge "{n} từ sẵn sàng" (xanh khi ≥4). Thống kê đấu: số game đã chơi, độ chính xác TB,
lịch sử 20 game gần nhất (localStorage).

### 5.2 Danh sách game và số từ tối thiểu ✅
| id | Tên | Mô tả / chế độ con | Tối thiểu |
|---|---|---|---|
| `flashcard` | Flashcard | Từ→Nghĩa · Nghĩa→Từ · Nghĩa→Pinyin (gõ pinyin để lật, chỉ zh). Space lật; 1/X Quên; 2/C Thuộc; ←/→. Kết quả: "{k} thuộc / {f} quên", "Ôn từ quên". | 1 |
| `multiplechoice` (quiz) | Trắc nghiệm | **Từ→Nghĩa**, **Nghĩa→Từ**, **Hỗn hợp** (random 2 chiều), **Ngữ cảnh** (câu ví dụ đã che từ, chọn từ điền). 4 đáp án (3 nhiễu lấy ngẫu nhiên trong phiên). Phím 1–4. | 4 (ngữ cảnh: 4 từ có ví dụ chứa đúng từ) |
| `typing` | Gõ từ | **Gõ từ** (nhìn nghĩa, gõ chữ gốc) · **Gõ pinyin** (nhìn chữ, gõ pinyin; chỉ zh). Đảo chiều: gõ nghĩa. | 2 |
| `listening` | Nghe viết | Nghe TTS, gõ chữ gốc · hoặc gõ pinyin (zh). Nghe lại không giới hạn. | 2 |
| `matching` | Nối từ / Ghép cặp | Nối với nghĩa · Nối với pinyin (zh). Đếm "Đã ghép m/n". | (cần ≥2) |
| `writing` | Viết chữ | **Đồ nét** (xem thứ tự nét rồi đồ) · **Viết nhớ**. ko: "Tô theo mẫu" (chữ mờ) · "Viết nhớ". Chỉ từ **1–4 chữ** (zh/ja) hoặc **1–6 âm tiết** (ko). | 1 |
| `sentence-translation` | Dịch câu | Dịch câu ví dụ hai chiều (ngôn ngữ học ↔ Việt), **chấm bằng so khớp chuỗi đã chuẩn hoá** (không AI). | 1 từ có ví dụ dạng `câu (nghĩa)` |
| `sentence` | Đặt câu với AI | Viết một câu dùng từ; AI trả **Điểm**, "Câu AI sửa", "Câu hay hơn", nhận xét (PRO). | 1 |
| `mixed` | Game Hỗn hợp (mặc định) | Random trắc nghiệm / gõ / nghe từng câu (= game SRS). | 2 |
| `flappybird`, `meteor`, `fish` | Arcade | Bay qua cột chọn nghĩa đúng; thiên thạch/cá mang nghĩa, gõ phiên âm hoặc chữ gốc để bắn; có chế độ chính tả (hiện sẵn từ). | 2 |

Ở mỗi game có xác nhận khi thoát/chơi lại giữa chừng ("tiến trình sẽ không được lưu").

### 5.3 Màn kết quả ✅
"🎉 Xuất sắc! / 👍 Tốt lắm! / 💪 Cố gắng!" + độ chính xác % + số đúng + điểm.
Hai cột **Trả lời đúng** (tick để **đánh dấu "Đã thuộc"** hàng loạt, nút "Chọn hết") và **Trả lời sai** ("Cần ôn lại").
Trong SRS: mỗi từ hiện "Cấp độ SRS" hiện tại → mới và "Ôn lại: {nhãn khoảng}".
Nút: **Làm lại câu sai ({n})** (quiz cần ≥4 câu sai) · Chơi tiếp · Chọn game khác · **Lưu & Hoàn thành**.
Dịch câu: hai cột câu đúng/sai, mỗi dòng "Bạn trả lời: ~~…~~ / Câu đúng: …" + nút nghe.

### 5.4 In file luyện viết ✅
Chọn tối đa **100 từ** → PDF A4: số hàng viết mỗi chữ, cỡ ô, hiện chữ mờ, kiểu chữ (viết tay / in), preview, tải hoặc in.

---

## 6. Ngữ pháp (`/learning/grammar…`)

- **Chỉ có tiếng Trung (zh-CN)** trong bundle: **136 bài**, HSK1 20 · HSK2 26 · HSK3 20 · HSK4 19 · HSK5 26 · HSK6 25.
  Bài gắn với giáo trình qua `source: [{book, lesson}]` (book 1–6; tiêu đề bài bắt đầu bằng "Bài N:" theo số bài giáo trình).
  ja/ko không có bài ngữ pháp đóng gói (danh sách lấy từ `/learning-content` nếu có).
- Danh sách: tab cấp độ, tìm kiếm, lọc trạng thái **Tất cả / Chưa học / Đang học / Đã thuộc**.
- **Cấu trúc một bài** (schema ✅): `id/slug`, `title`, `hanzi` (mẫu câu chữ Hán), `pinyin`, `description` (1 câu), `quickExample {hanzi,pinyin,vi}`,
  `explanation`, `structures[] {formula, note, examples[{hanzi,pinyin,vi}]}`, `usageNotes[]` (67/136 bài), `commonMistakes[]` (sai → đúng + note; 84/136 bài),
  `keywords`, `practice[]`, `source[]`, `level`. Trang bài có mục lục neo: Cấu trúc (n) · Ví dụ · Cách dùng/Lưu ý · Mở rộng · Lỗi hay gặp · Luyện tập.
  Pinyin hiển thị bằng `<ruby>` trên từng chữ Hán, **bật/tắt** được (lưu localStorage), tự sinh bằng thư viện pinyin nếu thiếu.
- **Câu luyện** ✅: tổng **3.179** câu; mỗi bài **18–33 câu** (trung vị 23). 4 kiểu:
  | type | Số câu | Cách làm / chấm |
  |---|---|---|
  | `choice` | 2.053 | Câu có chỗ trống `____` + 2–4 lựa chọn; phím 1–4; chấm theo chỉ số đáp án. |
  | `reorder` | 749 | Chạm token theo thứ tự (lên/xuống/bỏ); ghép chuỗi so với `answer` (chuẩn hoá). Dùng cả cho xếp **câu thành đoạn**. |
  | `match` | 217 | Nối `lefts[]` ↔ `rights[]`; đúng khi mọi cặp khớp `answer[]`. |
  | `text` | 160 | Gõ câu trả lời (khi không có `choices`); so chuỗi chuẩn hoá. |
  Mọi câu có `explanation` hiện sau khi trả lời ("Chính xác!/Chưa đúng!", "Đáp án đúng:", "Giải thích thêm").
- **Chia bộ** ✅: `SET = 10` câu/bộ; `sets = ceil(n/10)`, nhưng nếu phần dư **1–3 câu** thì gộp vào bộ cuối (vd 23 câu → 2 bộ: 10 + 13).
  Route `/learning/grammar/:id/practice/:setNumber`. Nút "Bắt đầu luyện tập" / "Làm tiếp bộ k" (bộ đầu tiên chưa có điểm).
- **Tiến độ** ✅: lưu **điểm tốt nhất mỗi bộ** `{correct,total}`; bài "hoàn thành" khi **mọi bộ** đều đã có điểm (lưu `completedAt, score, total`).
  Đồng bộ server (`/grammar-progress/sync`). Màn kết quả bộ: vòng tròn `đúng/tổng`; 100% "Trọn vẹn", ≥70% "Tốt lắm", còn lại "đọc lại lý thuyết";
  nút Bộ tiếp theo · Làm lại câu sai · Làm lại cả bộ · Về bài học. Thoát giữa chừng không lưu.
- Danh sách tiêu đề: **Phụ lục A**.

---

## 7. Luyện nghe / chép chính tả (`/learning/listening`, `/learning/dictation`)

- Bài nghe = **video YouTube** (IFrame API) đã **tách câu** có mốc thời gian, lời thoại, bản dịch. Danh mục: category → section (chủ đề) → lesson,
  sắp theo `topicOrder/order`; lọc cấp độ (Cơ bản/Sơ cấp/Trung cấp/Nâng cao) và chủ đề; thẻ bài hiện thời lượng + "Đã nghe x%".
- **Bài nghe của tôi** (`/learning/listening/my`) ✅: dán **link YouTube** → server tạo bài (trạng thái Đang chờ / Đang xử lý / Sẵn sàng / Lỗi;
  "hệ thống đang tách câu, chờ ít phút"); nếu video đã có trong kho thì luyện được ngay. Nhóm theo **chủ đề tự đặt** (thêm/sửa/xoá chủ đề; xoá thì bài về chủ đề mặc định).
  Free: giới hạn số video thêm mỗi ngày.
- **3 chế độ trong một màn** ✅: *Nghe chép chính tả* · *Song ngữ* (xem phụ đề + dịch, không nhập) · *Shadowing* (nói theo câu mẫu).
- **Độ khó chép chính tả** ✅: Dễ = lộ sẵn **70%** từ · Vừa = **30%** · **Khó = 0% (mặc định)** · Song ngữ = 100%, ẩn ô nhập.
  Từ chưa lộ hiện dạng mặt nạ; "Gợi ý từng từ" = chip bấm để lộ/ẩn từng từ.
- **Chấm**: đúng khi **khớp hoàn toàn** sau chuẩn hoá; nếu không → "Chưa khớp. Độ khớp {x}%" + rung; có "Xem đáp án", "Dòng sau".
  Điều khiển: Nghe lại, Lặp lại câu hiện tại, tốc độ phát, video nhỏ/lớn, kéo độ rộng vùng nhập, hiện/ẩn lời thoại; phím tắt nghe lại/hiện từ tiếp.
  Gõ tiếng Trung bằng **IME pinyin tích hợp** (§9); zh-TW cho ra chữ phồn thể.
- **Bôi đen chữ trong lời thoại** (≤30 ký tự) → popup tra nghĩa ("Gợi ý bởi AI" hoặc "Nghĩa phổ biến từ người học khác") → "Thêm vào bộ từ".
- Tiến độ lưu theo câu (`/dictation/lesson-progress`), kết quả từng chế độ giữ riêng; hết bài → bài tiếp/chủ đề tiếp.
- **Shadowing** ✅: ghi âm (MediaRecorder) + nhận dạng trực tiếp Web Speech nếu có; gửi file lên server
  (`/dictation/speaking/transcribe`, kèm `referenceText`) → trả **Điểm phát âm /10**, **Độ khớp câu mẫu %**, tô đỏ chữ nói sai/bỏ sót,
  liệt kê "Nói thừa", "Bạn đã nói: …", nghe lại giọng mình. Bản ghi quá ngắn bị từ chối.
- Bài nghe kiểu "quiz" (`/learning/listening/quiz/:id`, từ `/learning-content`): video + câu hỏi/ô trả lời, có ghi âm → transcribe.

## 8. Luyện nói với AI (`/learning/speaking`) ✅
- Danh sách **chủ đề** (lọc), hai loại: **Hội thoại có hướng dẫn** (AI hỏi, người học trả lời bằng giọng) và **Bài tập nói đoạn**
  (yêu cầu nói **30 giây – 2 phút**; <30s bị từ chối).
- Mỗi lượt AI trả: nội dung + `reading` (phiên âm) + `meaning` (nghĩa Việt) + audio; với câu của người học: **Điểm câu trả lời** (`scoreHint`),
  **Nhận xét** Từ vựng / Ngữ pháp, **Gợi ý câu trả lời** (+ phiên âm + nghĩa) + "Nghe mẫu".
- Chọn giọng đọc TTS (mặc định / tắt), xoá hội thoại, đánh dấu hoàn thành chủ đề. Endpoint: `/speaking/topics`, `/speaking/topics/:id/respond`.

## 9. Gõ tiếng Trung không cần IME hệ điều hành ✅
- Từ điển IME riêng (`pinyinImeDict`, tải lười). Gõ chữ Latin → danh sách ứng viên: **5/trang**, mở rộng tối đa **80**;
  phím **1–5 chọn, Tab xem thêm, Esc bỏ**. Ứng viên = khớp chính xác trước, rồi các khoá có cùng tiền tố (sắp theo độ dài).
- Không ra kết quả → **sửa lỗi mờ** tối đa 2 vòng thay thế cặp: `zh↔z, ch↔c, sh↔s, l↔n, ing↔in, eng↔en, ang↔an, uo↔ou, iu↔iou, ui↔uei`.
- `ü` gõ bằng `v` hoặc `u:`; chế độ phồn thể cho zh-TW. Dùng trong game gõ/nghe và chép chính tả.

---

## 10. Luyện đề (`/learning/exam…`)

Luồng ✅: Landing (chọn cấp; mỗi cấp hiện số đề, số câu, thời gian, điểm đạt; "{k} đề miễn phí, còn lại PRO") → Danh sách đề
(tab **Đề mô phỏng / Đề kỹ năng / Đề nâng cao**, lọc trạng thái, tìm, 12 đề/trang; HSK có tab phiên bản 2.0/3.0) → Giới thiệu đề
(Tổng thời gian, Số câu, Điểm tối đa, Điểm đạt, bảng **Cấu trúc đề**: Phần thi · Dạng câu · Số câu · Thời gian · Điểm; lần làm gần nhất) →
chọn chế độ → Làm bài → Kết quả → Lịch sử.

- **Chế độ** ✅: **Thi thử** (`TIMED`: đếm ngược đúng giờ thi; mỗi bài nghe chỉ nghe **`maxPlays`** lần) và **Luyện tập** (`PRACTICE`: không giới hạn giờ, đồng hồ đếm xuôi;
  chọn **cả đề hoặc một kỹ năng** Nghe/Đọc/Viết/Nói).
- **Tiết thi** ✅: đề chia section có thời lượng riêng (kiểu JLPT); hết giờ tiết tự chuyển, sang tiết sau **không quay lại** được.
  Phần Nghe chạy audio liên tục theo đoạn ("Phần Nghe · đoạn n/N"). Bài đọc có thể có giờ đọc riêng ("Đã hết giờ đọc").
- **Dạng câu (renderType)** ✅: `TRUE_FALSE`, `SINGLE_CHOICE`, `IMAGE_CHOICE`, `MATCH_FROM_POOL` (kho đáp án chung cho cả nhóm),
  `ORDER_SENTENCES` (kéo thả xếp câu), `FILL_TEXT` (điền từ/viết câu), `ESSAY` (bài viết, đếm ký tự/chữ). Câu gom theo **nhóm** (audio chung, bài đọc chung).
  Mã nhóm `kindCode` (J… = JLPT mondai, K2…/TA–TC = TOPIK/TOCFL).
- Lưu đáp án tự động liên tục ("Đang lưu… / Đã lưu / Lưu lỗi, sẽ thử lại"); thoát giữa chừng giữ tiến trình (đồng hồ vẫn chạy ở chế độ thi);
  hết giờ tự nộp; nộp có cảnh báo "{n} câu chưa trả lời tính 0 điểm".
- **Trạng thái lượt**: IN_PROGRESS · SUBMITTED · PENDING_AI (AI đang chấm phần Viết, trang tự cập nhật, có "Chấm lại") · GRADED · EXPIRED.
- **Kết quả** ✅: Đạt/Chưa đạt, điểm/tối đa, thời gian làm, số câu đúng, chế độ, **điểm sàn từng phần** ("Chưa đạt vì {phần} dưới điểm sàn"),
  bảng **theo dạng câu** và **theo phần** (tỉ lệ, điểm), xem lại từng câu với đáp án + giải thích + nhận xét AI cho ESSAY.
  Ghi chú trung thực: "Điểm tính theo tỉ lệ câu đúng; JLPT thật dùng điểm quy đổi".

Cấu trúc đề thật 📚 (để dựng dữ liệu riêng; VocaPy tải từ API):
| Kỳ thi | Phần · số câu · thời gian | Đạt |
|---|---|---|
| HSK 1 (2.0) | Nghe 20 · Đọc 20 — ~40′ | 120/200 |
| HSK 2 | Nghe 35 · Đọc 25 — ~55′ | 120/200 |
| HSK 3 | Nghe 40 · Đọc 30 · Viết 10 — ~90′ | 180/300 |
| HSK 4 | Nghe 45 · Đọc 40 · Viết 15 — ~105′ | 180/300 |
| HSK 5 | Nghe 45 · Đọc 45 · Viết 10 — ~125′ | 180/300 |
| HSK 6 | Nghe 50 · Đọc 50 · Viết 1 (tóm tắt) — ~140′ | 180/300 |
| JLPT N5/N4 | Kiến thức NN (từ vựng) · Kiến thức NN (ngữ pháp)+Đọc · Nghe — 3 tiết | N5 80/180, N4 90/180, có điểm sàn |
| JLPT N3–N1 | 2 tiết: Kiến thức NN+Đọc · Nghe | N3 95, N2 90, N1 100 /180; sàn 19 điểm/phần |
| TOPIK I | Nghe 30 · Đọc 40 — 100′ | Cấp 1 ≥80, Cấp 2 ≥140 /200 |
| TOPIK II | Nghe 50 · Viết 4 · Đọc 50 — 180′ | Cấp 3 ≥120, 4 ≥150, 5 ≥190, 6 ≥230 /300 |
| TOCFL | Band A/B/C, mỗi band Nghe 50 + Đọc 50 câu | theo band |

---

## 11. Khác biệt theo ngôn ngữ (tổng hợp)
| | zh-CN | zh-TW | ja-JP | ko-KR |
|---|---|---|---|---|
| Chữ | Giản thể | Phồn thể (đồng nhất biến thể khi chấm) | Kanji + kana (`kanji/kana`) | Hangul |
| Phiên âm | Pinyin có dấu (chấm bỏ dấu được) | Pinyin (không zhuyin) | Romaji (không furigana) | Romaja Latin |
| Game gõ pinyin / nối pinyin / flashcard Nghĩa→Pinyin | Có | Có | Không | Không |
| IME tích hợp | Pinyin→giản thể | Pinyin→phồn thể | Không | Không |
| Game Viết | Đồ nét Hanzi Writer, 1–4 chữ | như zh-CN | Đồ nét Kanji, 1–4 chữ | Tô theo mẫu, 1–6 âm tiết |
| Cấp từ vựng | HSK1–6 | TOCFL1–6 | N5–N1 | TOPIK1–6 |
| Đề thi | HSK 2.0/3.0 | TOCFL Band A/B/C | JLPT (tiết, mondai) | TOPIK I/II |
| Ngữ pháp đóng gói | 136 bài HSK1–6 | — | — | — |
| Chấm đặc biệt | — | map 20 cặp chữ biến thể | bỏ `する` khi che từ | bỏ `하다`; so khớp riêng cho hangul |

## 12. Xã hội & cửa hàng (một dòng mỗi thứ — đề xuất bỏ)
- **Xếp hạng**: bảng toàn site + chat cộng đồng + **"chuỗi chung"** với bạn (cả hai học trong ngày thì chuỗi chung +1).
- **Lớp học**: giáo viên gắn bộ từ/thư mục, giao bài có hạn chót (chọn game), xem tiến độ & xếp hạng học viên (gói trả phí).
- **Cửa hàng**: tiêu coin mua avatar/hình nền/**đóng băng streak**. Coin cuối game = thưởng theo loại game (Hỗn hợp/arcade 20, Nghe/Viết/Dịch/Đặt câu 15, Quiz 10, Flashcard 5) + 20 nếu 100% + 10/từ mới thuộc (tối đa 50 từ) − 10/từ bỏ thuộc.
- **Pricing**: Free 500 từ, 2 lượt AI/ngày, bộ đầu mỗi lộ trình; PRO 3/6/12 tháng.

---

## 13. OpenQuiz — Courses và thứ VocaPy không có

Nguồn: `openquiz.ai/courses` (HTML) + `Courses`, `CourseLesson`, `studyAlgorithm`, `RepetitionStudy`, `termUsage` chunks.

### 13.1 Course là gì ✅
- Khoá học theo **CEFR**, cho nhiều ngôn ngữ (Anh, Hàn, Nhật, Trung giản/phồn, Đức, Pháp, Việt, Tây Ban Nha, Thái; nhiều cái "Sắp ra mắt").
  Cấp: A1 (200 từ) · A2 (250) · B1 · B2.1 · B2.2 · C1 · C2 (300 từ mỗi cấp). **Mỗi cấp = 6 Part × 5 Lesson = 30 bài.**
  Có biến thể IELTS (band 3–4 → 5–5.5). Mỗi khoá có **trình độ đầu vào / đầu ra** mô tả bằng câu "can-do".
- **Phương pháp** (vòng lặp mỗi bài): **nói trước → học từ mới → nói lại với vốn từ giàu hơn → hội thoại tình huống thật**.
- Bài = danh sách **instruction (bước)** tuần tự, trạng thái `completed / current / locked` (mở tuần tự). URL `/courses/:level/part/:p/lesson/:l?step=i&phase=video`.
- **4 loại bước** (`activity`):
  1. `explain` — video/giải thích (phase video).
  2. `learn_words` — một gói **từ + điểm ngữ pháp** (`words[].type = word | grammar`) học qua các mode chọn trong
     `flashcards`, `writing`, `multiple_choice`, `fill_blank`, `dictation_pronunciation` (nghe & nói).
  3. `speaking_answer` — một câu hỏi, người học trả lời bằng giọng; AI kiểm tra **có dùng từ đích không** + phát âm + ngữ pháp.
  4. `conversation` — hội thoại AI theo `prompt` tình huống.
- Sổ từ của khoá ("Vocab Notebook"), vòng tiến độ bài (progress ring), form phản hồi cuối khoá.

### 13.2 Thuật toán "Study" (học bộ thẻ, không phải SRS) ✅
- Trạng thái thẻ: `not-started → learning → mastered`. **Đúng 1 lần**: not-started→learning; **đúng lần 2** (đang learning) → mastered và **loại khỏi phiên**.
  Sai: learning→not-started; mastered→learning (nếu ban đầu đã mastered) hoặc not-started.
- Chia phiên thành **đoạn (segment)**: số đoạn = `ceil(n/7·2)`; cỡ đoạn **7** thẻ, giảm còn **5** nếu >50% đã mastered, **4** nếu >70%.
  Đoạn sau trộn: ≤4 thẻ vừa sai + ≤3 thẻ mới + thẻ "đang learning" bù cho đủ.
- Thứ tự: mới → learning → mastered; nếu mastered >30% thì chèn ~15% thẻ mastered vào giữa để ôn.
- Câu hỏi: hướng trả lời random trong `definition | term | synonym | pronunciation` (bỏ hướng nếu thẻ thiếu dữ liệu); kiểu `multiple-choice` (4 lựa chọn) hoặc `fill-in`.
- **Chấm mờ cho câu gõ nghĩa**: khớp chính xác → đúng; chứa đáp án / khớp một phần sau khi tách `, ; / | ( )` → "đúng một phần";
  với hướng definition: trùng token >65% hoặc trùng một bigram → "đúng một phần". (VocaPy chỉ có đúng/sai.)
- Có **Checkpoint** giữa phiên (thống kê 4 ô) và "Milestone summary".

### 13.3 SRS của OpenQuiz ✅
Kiểu Anki/SM-2: thẻ có `state, due_date, interval_days, ease (2.5), step, reps, lapses, suspended`; chấm **Again/Hard/Good/Easy** (phím 1–4),
lật thẻ trước rồi tự đánh giá; xen bài tập trắc nghiệm/điền từ theo batch. Free giới hạn 6 phiên/ngày.

### 13.4 Đáng thêm vào Crucible (VocaPy không có)
1. **Câu hỏi bắt buộc dùng từ đích** ("Use the word: ___") + kiểm tra đã dùng từ chưa — kể cả biến hình (regex cho đuôi Hangul/Hiragana sau gốc từ). Ghép với Gemini chấm ngữ pháp, sửa lỗi ngay trong câu, giải thích một câu.
2. **Khung bài "nói trước → học → nói lại → hội thoại"** cho mỗi bộ từ: biến bộ từ thành bài học có đầu ra là nói, không chỉ nhận diện.
3. **Bài đọc AI sinh từ chính bộ từ** của mình, đọc to từng câu, có câu hỏi hiểu + giải thích (`Reading`).
4. **Ảnh/đoạn văn → bộ thẻ** (VocaPy cũng có) và **tra từ nhanh** từ bất kỳ đâu (popup "Tra từ").
5. **Đánh giá SRS 4 mức** (Again/Hard/Good/Easy) thay cho nhị phân — Crucible đã có `src/lib/fsrs.ts`, nên dùng FSRS và **ánh xạ kết quả game → rating**: sai = Again, đúng có gợi ý = Hard, đúng không gợi ý = Good, đúng nhanh <3s ở level cao = Easy.
6. **Chấm "đúng một phần"** cho câu gõ nghĩa (token overlap) để không phạt người học vì khác chữ.
7. Phiếu luyện viết in được (cả hai có).

---

## 14. Xếp hạng giá trị cho một người tự học (đề xuất thứ tự làm)
1. **SRS + game theo level** (Leitner VocaPy hoặc FSRS sẵn có; bảng gán kiểu câu theo level; Flashcard khi <4 từ; tắt gợi ý ở level cao).
2. **Mục từ + bộ từ + nhập nhanh** (paste `|`, CSV, AI điền cột thiếu, AI từ chủ đề/ảnh/đoạn văn) — thêm `hanViet`, `measureWord`.
3. **Game cốt lõi**: Quiz 4 chế độ (có Ngữ cảnh), Gõ từ/pinyin, Nghe viết, Flashcard, Nối từ, với bộ chấm chuẩn hoá §4.5.
4. **Chép chính tả từ YouTube của mình** (tách câu, 3 độ khó 70/30/0%, bôi đen → thêm từ) + **Shadowing chấm điểm**.
5. **Ngữ pháp có bộ luyện 10 câu** (choice/reorder/match/text, best-per-set, hoàn thành khi đủ bộ) — tự soạn nội dung, chỉ lấy khung.
6. **IME pinyin tích hợp + sửa lỗi mờ** (bắt buộc nếu gõ tiếng Trung trên web không có bộ gõ).
7. **Câu dùng từ đích + AI chấm** (OpenQuiz) / Đặt câu với AI (VocaPy).
8. **Luyện nói AI theo chủ đề** (hội thoại có hướng dẫn, nói đoạn 30s–2′).
9. **Luyện đề mô phỏng** (TIMED/PRACTICE, tiết thi, maxPlays, điểm sàn) — tốn dữ liệu nhất.
10. Viết chữ đồ nét (Hanzi Writer), in phiếu luyện viết.
11. Lịch hoạt động 90 ngày + streak (đã có ở Thói quen — nối nguồn).
12. Bỏ: coin/cửa hàng, xếp hạng, chat, lớp học, chia sẻ cộng đồng, arcade.

---

## Phụ lục A — Bài ngữ pháp tiếng Trung VocaPy (id · tiêu đề · số câu luyện / số bộ)

**HSK1** — 20 bài, 422 câu luyện

- `hsk1-ho-ten-quy-tinh` — Bài 6: Họ tên của người Trung Quốc · Quý tính (19 câu / 2 bộ)
- `hsk1-xung-ho-lich-su` — Bài 5, 9, 10: Xin hỏi · Ông, Ngài · Ông, cô (19 câu / 2 bộ)
- `hsk1-trat-tu-cau-vi-ngu-dong-tu` — Bài 7, 10: Trật tự ngữ pháp trong câu tiếng Hán · Câu vị ngữ động từ (19 câu / 2 bộ)
- `hsk1-doc-ma-so` — Bài 10: Cách đọc mã số (18 câu / 2 bộ)
- `hsk1-cau-hoi-ma` — Bài 2, 3, 5, 11: Hỏi như thế nào (1): Câu hỏi kiểu “……吗？” (25 câu / 3 bộ)
- `hsk1-trang-ngu-ye-dou` — Bài 11, 13, 15: Trạng ngữ · Phó từ “也” và “都” (25 câu / 3 bộ)
- `hsk1-dai-tu-nghi-van` — Bài 4, 7, 12, 13: Hỏi như thế nào (2): Đại từ nghi vấn (29 câu / 3 bộ)
- `hsk1-dinh-ngu-de` — Bài 6, 12: Định ngữ và trợ từ kết cấu “的” (23 câu / 2 bộ)
- `hsk1-gioi-tu-zai-gei` — Bài 12: Giới từ “在” và “给” (19 câu / 2 bộ)
- `hsk1-vi-ngu-hinh-dung-tu` — Bài 13: Miêu tả và đánh giá như thế nào: Câu vị ngữ hình dung từ (19 câu / 2 bộ)
- `hsk1-cau-hoi-chinh-phan` — Bài 13, 15: Hỏi như thế nào (3): Câu hỏi chính phản (22 câu / 2 bộ)
- `hsk1-ngu-chu-de` — Bài 13–14: Ngữ chữ “的” (21 câu / 2 bộ)
- `hsk1-luong-tu-so-luong` — Bài 8, 13, 15: Ngữ số lượng “Số + lượng + danh” · Lượng từ “些” (21 câu / 2 bộ)
- `hsk1-you-yidianr` — Bài 14: Hơi bận: 有(一)点儿 (18 câu / 2 bộ)
- `hsk1-vi-ngu-chu-vi` — Bài 14: Câu vị ngữ chủ vị (19 câu / 2 bộ)
- `hsk1-cau-hoi-hai-shi` — Bài 14: Hỏi như thế nào (4): Câu hỏi lựa chọn “……还是……？” (20 câu / 2 bộ)
- `hsk1-cau-hoi-rut-gon-ne` — Bài 14: Hỏi như thế nào (5): Câu hỏi rút gọn “……呢？” (23 câu / 2 bộ)
- `hsk1-cau-chu-you` — Bài 15: Câu chữ “有” (19 câu / 2 bộ)
- `hsk1-hoi-so-luong-ji-duoshao` — Bài 15: Hỏi số lượng: “几” và “多少” (20 câu / 2 bộ)
- `hsk1-cach-dem-so` — Bài 8, 15: Cách đếm (称数法) · 二 và 两 · 多 (24 câu / 3 bộ)

**HSK2** — 26 bài, 640 câu luyện

- `hsk2-de-nghi-khuyen-bao` — Bài 16, 17, 18, 21, 22, 24, 27, 29: Đề nghị, thương lượng và khuyên bảo (23 câu / 2 bộ)
- `hsk2-tan-suat-thoi-gian-trang-ngu` — Bài 16, 22: Từ ngữ thời gian và phó từ tần suất (26 câu / 3 bộ)
- `hsk2-hai-hoac-huozhe` — Bài 16, 17, 22, 23, 28: 还是 và 或者 (22 câu / 2 bộ)
- `hsk2-dong-tac-tien-hanh` — Bài 17, 26, 29: Sự tiến hành của động tác (20 câu / 2 bộ)
- `hsk2-cau-hai-tan-ngu` — Bài 16, 17, 19: Câu hai tân ngữ (20 câu / 2 bộ)
- `hsk2-hoi-bang-zenme` — Bài 17, 18, 19, 24, 27: Hỏi bằng 怎么 và 怎么样 (25 câu / 3 bộ)
- `hsk2-lien-dong-kiem-ngu` — Bài 18, 22: Câu liên động và câu kiêm ngữ (30 câu / 3 bộ)
- `hsk2-doc-tien-te` — Bài 19: Cách đọc tiền Nhân dân tệ (25 câu / 3 bộ)
- `hsk2-muc-do-tai-you-dian` — Bài 19, 23, 28: Mức độ: 太……了, 又……又……, 一点儿 và 有(一)点儿 (23 câu / 2 bộ)
- `hsk2-dong-tu-lap-lai` — Bài 19, 27, 30: Động từ lặp lại (27 câu / 3 bộ)
- `hsk2-ngay-thang-vi-ngu-danh-tu` — Bài 20: Ngày tháng năm và câu vị ngữ danh từ (28 câu / 3 bộ)
- `hsk2-cac-cach-dat-cau-hoi` — Bài 20, 26: Các cách đặt câu hỏi: ngữ điệu, 吧, 是不是, 不是……吗 (24 câu / 3 bộ)
- `hsk2-gio-giac-thoi-gian` — Bài 21–22: Cách nói giờ và từ ngữ chỉ thời gian (28 câu / 3 bộ)
- `hsk2-gioi-tu-li-cong-wang-dui` — Bài 22, 23, 24, 30: Giới từ 离, 从, 往, 对 và 从……到…… (23 câu / 2 bộ)
- `hsk2-phuong-vi-tu-ton-tai` — Bài 23: Phương vị từ và biểu đạt sự tồn tại (22 câu / 2 bộ)
- `hsk2-so-uoc-luong-hoi-duo` — Bài 23, 30: Số ước lượng và câu hỏi với 多 (20 câu / 2 bộ)
- `hsk2-dong-tu-nang-nguyen` — Bài 24: Động từ năng nguyện (27 câu / 3 bộ)
- `hsk2-zai-you-lap-lai` — Bài 24, 26, 27, 28: Phó từ 再 và 又 (23 câu / 2 bộ)
- `hsk2-bo-ngu-trang-thai` — Bài 25, 28: Bổ ngữ trạng thái (29 câu / 3 bộ)
- `hsk2-tro-tu-le-cuoi-cau` — Bài 26: Trợ từ ngữ khí 了 cuối câu (29 câu / 3 bộ)
- `hsk2-dong-tu-them-le` — Bài 27: Hoàn thành của động tác: động từ + 了 (25 câu / 3 bộ)
- `hsk2-cau-phuc-nguyen-nhan-gia-dinh-chuyen-ngoat` — Bài 27–28: Câu phức: 因为……所以……, 要是……就……, 虽然……但是…… (22 câu / 2 bộ)
- `hsk2-jiu-cai` — Bài 27, 28, 30: Phó từ 就 và 才 (27 câu / 3 bộ)
- `hsk2-bo-ngu-ket-qua` — Bài 29: Bổ ngữ kết quả (29 câu / 3 bộ)
- `hsk2-ngu-chu-vi-lam-dinh-ngu` — Bài 16, 23, 27, 28, 29: Ngữ chủ vị làm định ngữ (21 câu / 2 bộ)
- `hsk2-bo-ngu-thoi-luong-ly-hop` — Bài 30: Bổ ngữ thời lượng và động từ ly hợp (22 câu / 2 bộ)

**HSK3** — 20 bài, 499 câu luyện

- `hsk3-cau-so-sanh-chu-bi` — Bài 1: Câu so sánh: câu chữ 比 (24 câu / 3 bộ)
- `hsk3-so-sanh-co-khong-hon-nhat-so-luong` — Bài 1: Câu so sánh: 有 / 没有, 更 · 最 và bổ ngữ số lượng (22 câu / 2 bộ)
- `hsk3-pho-tu-hai-shi-jiu-cai-zai-you` — Bài 1: Phó từ 还是 và 就 · 才 · 再 · 又 (22 câu / 2 bộ)
- `hsk3-muc-do-cao` — Bài 1, 3, 5, 8: Cách nói mức độ cao: 太 · 真 · 好 · 多, 极了, 得很, 着呢 (21 câu / 2 bộ)
- `hsk3-cau-so-sanh-gen-yiyang` — Bài 2: Câu so sánh: 跟……一样 / 不一样 (28 câu / 3 bộ)
- `hsk3-cau-phuc-budan-yi-jiu` — Bài 2, 6, 8: Câu phức: 不但……而且…… và 一……就…… (24 câu / 3 bộ)
- `hsk3-thay-doi-va-sap-xay-ra` — Bài 3: Sự thay đổi và động tác sắp xảy ra (30 câu / 3 bộ)
- `hsk3-trang-ngu-de-tinh-tu-lap-lai` — Bài 3, 6, 10: Trạng ngữ với trợ từ 地 và tính từ lặp lại (18 câu / 2 bộ)
- `hsk3-khong-chu-ngu-va-phan-van` — Bài 3–4: Câu không chủ ngữ và câu phản vấn (18 câu / 2 bộ)
- `hsk3-bo-ngu-xu-huong-don` — Bài 4: Bổ ngữ xu hướng đơn: động từ + 来 / 去 (33 câu / 3 bộ)
- `hsk3-bo-ngu-dong-luong-so-thu-tu` — Bài 4, 5, 7: Bổ ngữ động lượng và số thứ tự (24 câu / 3 bộ)
- `hsk3-tro-tu-guo-yi-ye` — Bài 5, 7, 10: Trợ từ động thái 过, so sánh 过 với 了 và 一……也…… (29 câu / 3 bộ)
- `hsk3-shi-de` — Bài 6: Câu 是……的 (27 câu / 3 bộ)
- `hsk3-chu-ngu-la-doi-tuong` — Bài 7–8: Câu vị ngữ chủ vị (2) và câu bị động ý nghĩa (24 câu / 3 bộ)
- `hsk3-bo-ngu-ket-qua` — Bài 1, 7, 8: Bổ ngữ kết quả: 在 · 着(zháo) · 好 · 成 và ôn các bổ ngữ khác (29 câu / 3 bộ)
- `hsk3-chadianr-yidianr` — Bài 8: Một số cách nói ở Bài 8: 差(一)点儿 và 形容词 + 了(一)点儿 (25 câu / 3 bộ)
- `hsk3-luong-tu-lap-nhat-nien-bi-nien` — Bài 3, 7, 8: Lượng từ lặp lại và 一年比一年 (20 câu / 2 bộ)
- `hsk3-bo-ngu-xu-huong-kep` — Bài 9: Bổ ngữ xu hướng kép (27 câu / 3 bộ)
- `hsk3-tan-ngu-va-vi-tri-le` — Bài 9: Tân ngữ và vị trí của 了 với bổ ngữ xu hướng (25 câu / 3 bộ)
- `hsk3-dong-tu-zhe` — Bài 10: Sự tiếp diễn của động tác hoặc trạng thái: động từ + 着 (29 câu / 3 bộ)

**HSK4** — 19 bài, 508 câu luyện

- `hsk4-cau-ton-hien` — Bài 11: Sự tồn tại và xuất hiện của người, sự vật: câu tồn hiện (28 câu / 3 bộ)
- `hsk4-yue-lai-yue` — Bài 11: Biểu đạt sự thay đổi: “越来越……” và “越……越……” (28 câu / 3 bộ)
- `hsk4-cau-ba-1` — Bài 12: Câu chữ “把” (1): 把 + tân ngữ + động từ + 在/到/给/成 (32 câu / 3 bộ)
- `hsk4-cau-ba-2` — Bài 12–13: Câu chữ “把” (2): yêu cầu khi dùng, phủ định (29 câu / 3 bộ)
- `hsk4-bi-dong-bei` — Bài 14: Ý nghĩa bị động: câu chữ “被” (32 câu / 3 bộ)
- `hsk4-diem-nho-12-14-20` — Bài 12, 14, 20: Một số điểm nhỏ: danh từ lặp lại, 还, 才, 又, 你说……, 可+động từ, ……好了 (28 câu / 3 bộ)
- `hsk4-bo-ngu-kha-nang-1` — Bài 15–16: Bổ ngữ khả năng (1): V + 得/不 + bổ ngữ kết quả / xu hướng (27 câu / 3 bộ)
- `hsk4-bo-ngu-kha-nang-lieu-xia` — Bài 15–16: Bổ ngữ khả năng: V + 得/不 + 了(liǎo), V + 得/不 + 下; so sánh với 能/可以 (25 câu / 3 bộ)
- `hsk4-bo-ngu-kha-nang-dong-hao-zhu` — Bài 16: Bổ ngữ khả năng (2): 动, 好, 住 và so sánh với bổ ngữ trạng thái (27 câu / 3 bộ)
- `hsk4-zhiyao-zhiyou` — Bài 16, 17, 19, 20: Câu phức điều kiện: 只要……就…… và 只有……才…… (24 câu / 3 bộ)
- `hsk4-bo-ngu-xu-huong-mo-rong` — Bài 17: Biểu đạt kết quả của động tác: nghĩa mở rộng của bổ ngữ xu hướng (起来, 出来, 下去, 下来) (30 câu / 3 bộ)
- `hsk4-dai-tu-nghi-van-nhiem-chi-hu-chi` — Bài 13, 18: Cách dùng linh hoạt của đại từ nghi vấn (1): chỉ bất kỳ và chỉ không xác định (26 câu / 3 bộ)
- `hsk4-dai-tu-nghi-van-dac-chi` — Bài 18: Cách dùng linh hoạt của đại từ nghi vấn (2): chỉ đặc biệt (两个疑问代词呼应) (26 câu / 3 bộ)
- `hsk4-yibian-xian-zai-ranhou` — Bài 18: Thứ tự và sự đồng thời của động tác: 一边……一边……; 先……再(又)……然后……最后…… (23 câu / 2 bộ)
- `hsk4-kan-yang-zi-xiang-yiyang` — Bài 19: Ngữ xen vào “看样子” và so sánh “像……一样” (21 câu / 2 bộ)
- `hsk4-cau-phuc-khong-tu-noi` — Bài 19: Câu phức không có từ nối (giả thiết, nhân quả) và các cặp từ nối thường gặp (28 câu / 3 bộ)
- `hsk4-bo-ngu-trang-thai-2` — Bài 11, 15, 19: Bổ ngữ trạng thái (2): V + 得 + cụm động từ (21 câu / 2 bộ)
- `hsk4-cau-phan-van` — Bài 20: Câu phản vấn (27 câu / 3 bộ)
- `hsk4-lian-ye-dou-nhan-manh` — Bài 20: Biểu đạt nhấn mạnh: 连……也/都…… và hai lần phủ định (26 câu / 3 bộ)

**HSK5** — 26 bài, 609 câu luyện

- `hsk5-ket-qua-cuoi-cung-ngoai-y` — Bài 1, 6, 9: Kết quả cuối cùng, đúng dự đoán và ngoài ý muốn (27 câu / 3 bộ)
- `hsk5-noi-that-de-sau-khong-can` — Bài 1, 5, 10: Nói thật, để sau hãy tính, cần và không cần (24 câu / 3 bộ)
- `hsk5-tu-chi-toan-the` — Bài 1, 2, 4, 8: Từ chỉ toàn thể: 一切, 各, 每, 任何 (24 câu / 3 bộ)
- `hsk5-gia-thiet-dieu-kien` — Bài 1, 5, 7: Giả thiết và điều kiện: 如果, 既然, 不管 (28 câu / 3 bộ)
- `hsk5-gioi-thieu-doi-tuong-chu-de` — Bài 1, 3, 5, 9: Nêu đối tượng và chủ đề: 对于, 拿……来说, 对……来说, 至于 (23 câu / 2 bộ)
- `hsk5-chuyen-ngoat-ma-bat-qua-lai-nguoc` — Bài 1, 2, 4, 10, 13: Chuyển ngoặt và tương phản: 而, 不过, 却, 反而 (28 câu / 3 bộ)
- `hsk5-mot-ha-tuc-khac-lien-tiep` — Bài 1, 8: Hành động nhanh và liên tục: 一下子, 立刻, 一连 (19 câu / 2 bộ)
- `hsk5-kao-bieu-thi-phan-biet` — Bài 2, 4, 8, 9: Cách dùng của 靠, 表示 và 分别 (23 câu / 2 bộ)
- `hsk5-cau-truc-song-song` — Bài 2, 6, 8, 13: Cấu trúc đối xứng: 又……又……, 一……一……, 半……不……, 一……就是…… (21 câu / 2 bộ)
- `hsk5-bo-ngu-ket-qua-xia-shang` — Bài 1, 3, 7, 11: Động từ + 下 và động từ + 上 (22 câu / 2 bộ)
- `hsk5-muc-do-cam-than` — Bài 3, 6, 11, 12: Mức độ và cảm thán: 多么, 好, 好不, 十分 (22 câu / 2 bộ)
- `hsk5-phan-doan-khong-chac-chan` — Bài 3, 11, 12: Phỏng đoán và ước lượng: 也许, 大约, 恐怕, 难免 (21 câu / 2 bộ)
- `hsk5-nhan-manh-phu-dinh` — Bài 4, 6, 7, 8, 10: Nhấn mạnh phủ định: 一点儿也不, 并, 根本, 从来 (24 câu / 3 bộ)
- `hsk5-nhan-manh-danh-gia` — Bài 4, 5, 9, 13: Nhấn mạnh và đánh giá: 简直, 实在, 算, 够 (22 câu / 2 bộ)
- `hsk5-su-that-dieu-tuong` — Bài 5, 9, 12: Sự thật và điều tưởng: 其实, 原来, 以为 (21 câu / 2 bộ)
- `hsk5-mot-dong-tu-chi-thay-vo-sac-nhin` — Bài 6, 11: Dẫn dắt tình huống: 一 + động từ, 只见, 无奈 (24 câu / 3 bộ)
- `hsk5-pham-vi-nhan-manh` — Bài 6, 7, 10, 13: Phạm vi và mức nhấn: 其中, 甚至, 只是, 以……为主 (22 câu / 2 bộ)
- `hsk5-bo-ngu-xu-huong-xia-qu-chu-lai` — Bài 1, 2, 4, 6, 7, 10, 11, 13: Bổ ngữ xu hướng: 下去, 出来, 起来 và 过 (29 câu / 3 bộ)
- `hsk5-muc-dich-tranh-dieu-khong-mong` — Bài 7, 12: Mục đích và phòng tránh: 为了, 免得 (25 câu / 3 bộ)
- `hsk5-cach-thuc-ngau-nhien-nhat-tri` — Bài 4, 7, 8, 10, 11: Trạng ngữ cách thức: 偷偷, 偶然, 不约而同, 尽量 (24 câu / 3 bộ)
- `hsk5-nhap-mi-gia-vo-dam-lam-kho` — Bài 7, 9, 13: Cách dùng của 入迷, 装, 敢 và 为难 (21 câu / 2 bộ)
- `hsk5-thoi-gian-van-tung-sau-nay` — Bài 1, 5, 8, 9, 10, 11: Thời gian: 仍然, 曾经, 以后 và 后来 (26 câu / 3 bộ)
- `hsk5-dong-tu-thay-the-nong-gao-lai` — Bài 10, 12: Động từ thay thế đa nghĩa: 弄, 搞, 来 (22 câu / 2 bộ)
- `hsk5-nhuong-bo-cho-du-tuy-khong` — Bài 12–13: Nhượng bộ và cứ việc: 尽管, 哪怕 (22 câu / 2 bộ)
- `hsk5-tong-ket-bat-buoc-may-ma` — Bài 13: Tổng kết và nhận định: 总之, 总得, 好在 (18 câu / 2 bộ)
- `hsk5-phan-biet-cap-tu-gan-nghia` — Bài 1, 2, 5, 8, 9, 10, 11: Phân biệt các cặp từ gần nghĩa (27 câu / 3 bộ)

**HSK6** — 25 bài, 501 câu luyện

- `hsk6-gioi-tu-you-youyu` — Bài 14, 19, 26: Giới từ 由 và 由于 (18 câu / 2 bộ)
- `hsk6-pho-tu-nhip-do-dien-bien` — Bài 14, 16, 17, 18, 22: Phó từ chỉ nhịp độ diễn biến: 马上, 顿时, 立刻, 一下子, 渐渐, 逐渐 (19 câu / 2 bộ)
- `hsk6-noi-thanh-phan-bing-yiji` — Bài 14, 24: Nối thành phần: 并, 并且 và 以及 (18 câu / 2 bộ)
- `hsk6-mien-cuong-khong-no-bat-dac-di` — Bài 14, 18, 19: Miễn cưỡng, không nỡ, bất đắc dĩ: 勉强, 不忍, 舍不得, 不得不 (21 câu / 2 bộ)
- `hsk6-bushi-erhi-shifou-bufang` — Bài 14, 23, 24: Đối chiếu, nghi vấn và gợi ý: 不是……而是……, 是否, 不妨 (19 câu / 2 bộ)
- `hsk6-khang-dinh-ket-luan` — Bài 15, 21, 24, 25: Khẳng định và rút ra kết luận: 当然, 的确, 无疑, 准, 从……来看, 可见 (21 câu / 2 bộ)
- `hsk6-xianglai-yixiang-shizhong` — Bài 15, 17, 26: Từ trước đến nay, từ đầu đến cuối: 向来, 一向, 始终, 一直 (20 câu / 2 bộ)
- `hsk6-tan-suat-meidang-bushi-wangwang` — Bài 15, 16, 19, 24: Tần suất và sự lặp lại: 每当, 不时, 往往, 常常, 一次又一次 (21 câu / 2 bộ)
- `hsk6-fei-bukexi-qianwan` — Bài 15: Cấu trúc 非……不可 và phó từ 千万 (20 câu / 2 bộ)
- `hsk6-thanh-ngu-cach-noi-co-dinh` — Bài 15, 16, 17, 18, 19, 20, 21, 22, 26: Thành ngữ và cách nói cố định (注释 và bài tập từ ngữ) (26 câu / 3 bộ)
- `hsk6-phan-van-nandao-youbi-hekuang` — Bài 16, 17, 20, 24: Câu phản vấn và nhấn mạnh: 难道, 又, 何必, 何况 (21 câu / 2 bộ)
- `hsk6-xingkui-duokui-fouze-buran` — Bài 16, 17, 21, 26: May nhờ và "nếu không thì": 幸亏, 多亏, 否则, 不然 (19 câu / 2 bộ)
- `hsk6-yikouqi-budeliao-haorongyi-mingming` — Bài 16: Làm một mạch, vô cùng, khó khăn lắm, rõ ràng: 一口气, 不得了, 好容易, 明明, 慢腾腾 (18 câu / 2 bộ)
- `hsk6-guanyu-youguan-suowei-suoyou` — Bài 16, 18, 23: Phạm vi và chủ đề: 关于, 有关, 所谓, 所有, 一切 (23 câu / 2 bộ)
- `hsk6-lua-chon-huo-yuqi-ningke` — Bài 17, 26: Lựa chọn và so sánh: 或……或……, 与其……不如……, 宁可……也…… (18 câu / 2 bộ)
- `hsk6-benlai-laibuji-tevi-kexi` — Bài 18, 20: Vốn dĩ, không kịp, đặc biệt, đáng tiếc: 本来, 来不及, 特意, 可惜 (24 câu / 3 bộ)
- `hsk6-muc-dich-hao-chen-weier` — Bài 18, 19, 23: Mục đích và thời cơ: 好, 趁, 为……而…… (20 câu / 2 bộ)
- `hsk6-shou-shide-gei-weisuo` — Bài 19, 21, 26: Tiếp nhận, gây ra, bị động: 受, 使得, 给, 为……所…… (20 câu / 2 bộ)
- `hsk6-ping-tongguo-shihe` — Bài 19, 20, 23: Dựa vào, thông qua, phù hợp: 凭, 通过, 适合 (19 câu / 2 bộ)
- `hsk6-ran-er-cong-er-jiaru` — Bài 20–21: Liên từ văn viết: 然而, 从而, 假如 (19 câu / 2 bộ)
- `hsk6-buqi-miandeliao-nande` — Bài 20, 21, 25: Khả năng và khó tránh/hiếm có: V+不起, V+得/不得, 免不了, 难得 (20 câu / 2 bộ)
- `hsk6-juexin-liaobuqi-jinqing-gancui` — Bài 20, 22, 25: Thái độ và cách làm: 决心, 了不起, 尽情, 干脆 (19 câu / 2 bộ)
- `hsk6-dang-suan-yiweiwei-xiangzheng-wei` — Bài 21, 24, 25, 26: Coi là, xem như, làm: 当, 算, 以……为……, 象征, 为 (19 câu / 2 bộ)
- `hsk6-bulun-jishi-jiusuan-fanzheng` — Bài 22, 24, 25: Điều kiện và nhượng bộ: 不论, 即使, 就算, 反正 (20 câu / 2 bộ)
- `hsk6-pian-zhengming-biaoda-biaoshi` — Bài 25–26: Cố ý trái ý, chứng minh, biểu đạt: 偏(偏), 证明, 表达, 表示 (19 câu / 2 bộ)

_Tổng: 136 bài, 3.179 câu luyện (choice 2.053 · reorder 749 · match 217 · text 160). ja/ko/zh-TW: không có bài đóng gói._
