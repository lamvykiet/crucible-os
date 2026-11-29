/**
 * "Đã nắm" một điểm ngữ pháp — MỘT quy tắc dùng chung cho API và giao diện, để
 * hai nơi không tính ra hai con số khác nhau.
 *
 * Đã nắm = đã làm ít nhất 6 câu luyện của điểm đó và đúng từ 80% trở lên. "Đã
 * mở" chỉ là đã đọc bài; đọc chưa chứng tỏ dùng được — giống "đã nắm" của
 * aioenglish.com, nhưng tính từ số câu luyện thật trong `GrammarLesson`.
 */
export const MASTERY_MIN_QUESTIONS = 6;
export const MASTERY_RATE = 0.8;

export const isMastered = (practiceCount: number, correctCount: number) =>
  practiceCount >= MASTERY_MIN_QUESTIONS && correctCount / practiceCount >= MASTERY_RATE;
