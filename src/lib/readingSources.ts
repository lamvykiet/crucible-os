/**
 * Nguồn bài cho Kho bài Đọc & dịch — RSS công khai của các trang báo đọc được
 * (đã thử `extractArticle` trên bài thật 30/11/2026). Chỉ lưu DANH SÁCH NGUỒN;
 * bài lấy lúc chạy, người học bấm một bài thì màn Đọc & dịch nhập nó như "dán
 * link bài báo" — đúng luồng đã có, không chép nội dung vào app.
 *
 * Cấp là ước lượng của dự án về độ khó văn bản của nguồn: VOA Learning English
 * viết riêng cho người học (từ vựng giới hạn, câu ngắn), báo thường khó hơn.
 * The Guardian bị loại: chặn truy cập từ máy chủ (403).
 */
export interface ReadingSource {
  id: string;
  name: string;
  url: string;
  level: "B1" | "B2" | "C1";
  topicVi: string;
  topicEn: string;
}

export const READING_SOURCES: ReadingSource[] = [
  { id: "voa-asitis", name: "VOA Learning English · As It Is", url: "https://learningenglish.voanews.com/api/zkm-ql-vomx-tpej-rqi", level: "B1", topicVi: "Thời sự", topicEn: "News" },
  { id: "voa-science", name: "VOA Learning English · Science", url: "https://learningenglish.voanews.com/api/zmg_pl-vomx-tpeymtm", level: "B1", topicVi: "Khoa học, công nghệ", topicEn: "Science & tech" },
  { id: "voa-health", name: "VOA Learning English · Health", url: "https://learningenglish.voanews.com/api/zmmpql-vomx-tpey-_q", level: "B1", topicVi: "Sức khoẻ, lối sống", topicEn: "Health & lifestyle" },
  { id: "voa-education", name: "VOA Learning English · Education", url: "https://learningenglish.voanews.com/api/ztmp_l-vomx-tpek-__", level: "B1", topicVi: "Giáo dục", topicEn: "Education" },
  { id: "voa-arts", name: "VOA Learning English · Arts", url: "https://learningenglish.voanews.com/api/zpyp_l-vomx-tpe_rym", level: "B1", topicVi: "Văn hoá, nghệ thuật", topicEn: "Arts & culture" },
  { id: "bbc-science", name: "BBC News · Science", url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml", level: "B2", topicVi: "Khoa học, môi trường", topicEn: "Science & environment" },
  { id: "conversation", name: "The Conversation", url: "https://theconversation.com/global/articles.atom", level: "C1", topicVi: "Học thuật, phân tích", topicEn: "Academic analysis" },
  { id: "sciencedaily", name: "ScienceDaily", url: "https://www.sciencedaily.com/rss/top/science.xml", level: "C1", topicVi: "Nghiên cứu khoa học", topicEn: "Research news" },
];
