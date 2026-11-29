/**
 * Kênh YouTube học tiếng Anh cho Thư viện video — chỉ là DANH SÁCH KÊNH công
 * khai (id + nhãn cấp/chủ đề do dự án gắn). Video lấy từ RSS công khai của từng
 * kênh lúc chạy (`api/learning/video-library`), nên thư viện tự mới theo kênh và
 * không chép nội dung của ai.
 *
 * Cấp là ước lượng của dự án về độ khó nghe của kênh (tốc độ nói, từ vựng), để
 * lọc; từng video trong kênh có thể dễ hoặc khó hơn.
 */
export interface VideoChannel {
  id: string;
  name: string;
  level: "A2" | "B1" | "B2" | "C1";
  topicVi: string;
  topicEn: string;
}

export const VIDEO_CHANNELS: VideoChannel[] = [
  { id: "UCKyTokYo0nK2OA-az-sDijA", name: "VOA Learning English", level: "A2", topicVi: "Tin tức nói chậm", topicEn: "Slow news" },
  { id: "UCHaHD477h-FeBbVh9Sh7syA", name: "BBC Learning English", level: "B1", topicVi: "Từ vựng và tin tức", topicEn: "Vocabulary & news" },
  { id: "UCz4tgANd4yy8Oe0iXCdSWfA", name: "English with Lucy", level: "B1", topicVi: "Ngữ pháp, phát âm Anh", topicEn: "Grammar, British pronunciation" },
  { id: "UCxJGMJbjokfnr2-s4_RXPxQ", name: "Speak English With Vanessa", level: "B1", topicVi: "Giao tiếp hằng ngày", topicEn: "Everyday conversation" },
  { id: "UCrRiVfHqBIIvSgKmgnSY66g", name: "mmmEnglish", level: "B1", topicVi: "Giao tiếp và phát âm", topicEn: "Speaking & pronunciation" },
  { id: "UCvn_XCl_mgQmt3sD753zdJA", name: "Rachel's English", level: "B2", topicVi: "Phát âm Mỹ", topicEn: "American pronunciation" },
  { id: "UCKgpamMlm872zkGDcBJHYDg", name: "Learn English With TV Series", level: "B2", topicVi: "Phim và hội thoại", topicEn: "TV & real dialogue" },
  { id: "UCsooa4yRKGN_zEE8iknghZA", name: "TED-Ed", level: "B2", topicVi: "Kiến thức phổ thông", topicEn: "General knowledge" },
  { id: "UCsXVk37bltHxD1rDPwtNM8Q", name: "Kurzgesagt – In a Nutshell", level: "C1", topicVi: "Khoa học", topicEn: "Science" },
];
