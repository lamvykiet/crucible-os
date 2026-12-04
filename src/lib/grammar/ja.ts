import { group, type GrammarFamily, type GrammarSyllabus } from "./types";

/**
 * Tiếng Nhật, xếp theo thang JLPT N5 → N1. Thêm 04/12/2026.
 *
 * Trục khác hẳn tiếng Việt ở bốn chỗ, nên mỗi chỗ thành một họ riêng trải nhiều cấp:
 *
 * 1. **Trợ từ** (は/が/を/に/で…) — quyết định vai của danh từ, chọn sai là đổi nghĩa.
 *    は và が là cặp người Việt nhầm lâu nhất.
 * 2. **Chia động từ** — thể ます, thể て, thể ない, thể た, thể từ điển; mọi mẫu câu sau
 *    đều dựng trên các thể này, nên phải vững từ N5.
 * 3. **Trật tự SOV và mệnh đề bổ nghĩa đứng trước danh từ** — không có đại từ quan hệ.
 * 4. **Kính ngữ** — tôn kính ngữ, khiêm nhường ngữ, thể lịch sự; dạy từ N4, đào sâu N3–N2.
 *
 * Tiêu đề là cách sắp xếp của dự án; nội dung từng bài do AI soạn lúc học.
 */
const FAMILIES: GrammarFamily[] = [
  {
    id: "particles",
    title: "Trợ từ",
    groups: [
      group("basic", "Trợ từ cơ bản", [
        ["wa-topic", "は đánh dấu chủ đề", "N5"],
        ["ga-subject", "が đánh dấu chủ ngữ", "N5"],
        ["wa-vs-ga", "Chọn は hay が", "N4"],
        ["wo-object", "を đánh dấu tân ngữ", "N5"],
        ["ni-time-place", "に chỉ thời điểm, nơi tồn tại và đích đến", "N5"],
        ["de-place-means", "で chỉ nơi diễn ra hành động và phương tiện", "N5"],
        ["he-direction", "へ chỉ hướng di chuyển", "N5"],
        ["to-and-with", "と: \"và\" và \"cùng với\"", "N5"],
        ["mo-also", "も: \"cũng\"", "N5"],
        ["no-possessive", "の nối hai danh từ", "N5"],
        ["kara-made", "から〜まで: từ … đến …", "N5"],
        ["ya-nado", "や〜など liệt kê không hết", "N5"],
      ]),
      group("sentence-end", "Trợ từ cuối câu", [
        ["ka-question", "か tạo câu hỏi", "N5"],
        ["ne-yo", "ね và よ: tìm đồng tình và báo thông tin", "N5"],
        ["kana-kashira", "かな / かしら: tự hỏi", "N3"],
      ]),
      group("advanced", "Trợ từ nâng cao", [
        ["shika-nai", "しか〜ない: chỉ có", "N4"],
        ["dake-bakari", "だけ và ばかり", "N4"],
        ["sae-sura", "さえ / すら: ngay cả", "N2"],
        ["koso", "こそ nhấn mạnh", "N2"],
      ]),
    ],
  },
  {
    id: "verb-forms",
    title: "Chia động từ và tính từ",
    groups: [
      group("polite", "Thể lịch sự", [
        ["desu", "です: câu danh từ lịch sự", "N5"],
        ["masu", "Thể ます và ba nhóm động từ", "N5"],
        ["masu-past-neg", "ました / ません / ませんでした", "N5"],
        ["adj-i-na", "Tính từ đuôi い và đuôi な", "N5"],
        ["adj-past-neg", "Chia tính từ ở quá khứ và phủ định", "N5"],
      ]),
      group("plain", "Thể thường", [
        ["dictionary-form", "Thể từ điển", "N5"],
        ["nai-form", "Thể ない", "N5"],
        ["ta-form", "Thể た", "N5"],
        ["te-form", "Thể て: cách chia", "N5"],
        ["plain-speech", "Câu thể thường trong hội thoại thân mật", "N4"],
      ]),
      group("derived", "Thể phái sinh", [
        ["potential", "Thể khả năng (られる / える)", "N4"],
        ["volitional", "Thể ý chí (よう / おう)", "N4"],
        ["passive", "Thể bị động", "N4"],
        ["causative", "Thể sai khiến", "N4"],
        ["causative-passive", "Thể bị sai khiến", "N3"],
        ["imperative", "Thể mệnh lệnh và cấm đoán", "N4"],
      ]),
    ],
  },
  {
    id: "te-patterns",
    title: "Mẫu câu với thể て",
    groups: [
      group("te-basic", "Cơ bản", [
        ["te-kudasai", "〜てください: nhờ vả", "N5"],
        ["te-iru", "〜ている: đang làm và trạng thái kết quả", "N5"],
        ["te-mo-ii", "〜てもいい: được phép", "N5"],
        ["te-wa-ikenai", "〜てはいけない: cấm", "N5"],
        ["te-sequence", "Nối hành động bằng thể て", "N5"],
        ["te-kara", "〜てから: sau khi", "N5"],
      ]),
      group("te-aux", "Trợ động từ sau て", [
        ["te-aru", "〜てある: trạng thái do ai đó chuẩn bị", "N4"],
        ["te-oku", "〜ておく: làm sẵn", "N4"],
        ["te-shimau", "〜てしまう: xong hẳn / lỡ làm", "N4"],
        ["te-miru", "〜てみる: thử làm", "N4"],
        ["te-iku-kuru", "〜ていく / 〜てくる: biến đổi theo thời gian", "N3"],
      ]),
      group("giving", "Cho và nhận", [
        ["ageru-kureru-morau", "あげる / くれる / もらう", "N4"],
        ["te-giving", "〜てあげる / 〜てくれる / 〜てもらう", "N4"],
      ]),
    ],
  },
  {
    id: "desire-ability",
    title: "Mong muốn, kinh nghiệm, khả năng",
    groups: [
      group("want", "Mong muốn và rủ rê", [
        ["tai", "〜たい: muốn làm", "N5"],
        ["hoshii", "ほしい: muốn có", "N5"],
        ["mashou", "〜ましょう / 〜ませんか: rủ rê", "N5"],
        ["tsumori", "〜つもり: dự định", "N4"],
        ["you-to-omou", "〜ようと思う: định làm", "N4"],
      ]),
      group("experience", "Kinh nghiệm và khả năng", [
        ["ta-koto-ga-aru", "〜たことがある: đã từng", "N5"],
        ["koto-ga-dekiru", "〜ことができる: có thể", "N4"],
        ["you-ni-naru", "〜ようになる: trở nên có thể", "N4"],
        ["you-ni-suru", "〜ようにする: cố gắng tạo thói quen", "N4"],
      ]),
    ],
  },
  {
    id: "obligation-advice",
    title: "Bắt buộc, khuyên bảo",
    groups: [
      group("must", "Phải và không cần", [
        ["nakereba-naranai", "〜なければならない: phải", "N4"],
        ["nakute-mo-ii", "〜なくてもいい: không cần", "N4"],
        ["hou-ga-ii", "〜ほうがいい: nên", "N4"],
        ["beki", "〜べき: đáng lẽ phải", "N3"],
        ["zaru-o-enai", "〜ざるを得ない: đành phải", "N2"],
      ]),
    ],
  },
  {
    id: "conditionals",
    title: "Điều kiện",
    groups: [
      group("cond", "Bốn cách nói \"nếu\"", [
        ["tara", "〜たら", "N4"],
        ["ba", "〜ば", "N4"],
        ["to-cond", "〜と: hễ … thì", "N4"],
        ["nara", "〜なら", "N4"],
        ["choose-cond", "Chọn たら, ば, と hay なら", "N3"],
        ["temo", "〜ても: dù … cũng", "N4"],
      ]),
    ],
  },
  {
    id: "connecting",
    title: "Nối câu",
    groups: [
      group("reason", "Lý do và đối lập", [
        ["kara-reason", "〜から: vì", "N5"],
        ["node", "〜ので: vì (khách quan, lịch sự)", "N4"],
        ["ga-but", "〜が / 〜けど: nhưng", "N5"],
        ["noni", "〜のに: vậy mà", "N4"],
        ["tame-ni", "〜ために: để / vì", "N4"],
        ["you-ni-purpose", "〜ように: để (không chủ ý)", "N4"],
      ]),
      group("time", "Thời gian", [
        ["toki", "〜とき: khi", "N4"],
        ["mae-ato", "〜まえに / 〜あとで", "N5"],
        ["nagara", "〜ながら: vừa … vừa", "N4"],
        ["aida", "〜間 / 〜間に", "N3"],
        ["uchi-ni", "〜うちに: trong lúc còn", "N3"],
        ["tabi-ni", "〜たびに: mỗi lần", "N3"],
      ]),
      group("listing", "Liệt kê", [
        ["tari", "〜たり〜たりする", "N4"],
        ["shi", "〜し: vừa … lại", "N4"],
      ]),
    ],
  },
  {
    id: "noun-modification",
    title: "Mệnh đề bổ nghĩa và danh từ hoá",
    groups: [
      group("relative", "Bổ nghĩa danh từ", [
        ["relative-clause", "Mệnh đề đứng trước danh từ", "N4"],
        ["no-koto-nominal", "Danh từ hoá bằng の và こと", "N4"],
        ["toiu", "〜という: gọi là / rằng", "N4"],
      ]),
    ],
  },
  {
    id: "modality",
    title: "Phỏng đoán và truyền đạt",
    groups: [
      group("guess", "Phỏng đoán", [
        ["deshou", "〜でしょう / 〜だろう", "N5"],
        ["kamoshirenai", "〜かもしれない: có lẽ", "N4"],
        ["hazu", "〜はず: chắc chắn là", "N4"],
        ["sou-appearance", "〜そう: trông có vẻ", "N4"],
        ["you-mitai", "〜よう / 〜みたい: hình như", "N4"],
        ["rashii", "〜らしい: nghe nói / đúng kiểu", "N4"],
        ["ni-chigainai", "〜に違いない: hẳn là", "N3"],
      ]),
      group("hearsay", "Truyền đạt", [
        ["sou-hearsay", "〜そうだ: nghe nói", "N4"],
        ["tte", "〜って: nói là (khẩu ngữ)", "N3"],
        ["to-iu-koto-da", "〜ということだ", "N3"],
      ]),
    ],
  },
  {
    id: "comparison",
    title: "So sánh và mức độ",
    groups: [
      group("compare", "So sánh", [
        ["yori-hou", "〜より〜のほうが", "N5"],
        ["ichiban", "〜の中で〜がいちばん", "N5"],
        ["hodo-nai", "〜ほど〜ない: không bằng", "N4"],
        ["sugiru", "〜すぎる: quá", "N4"],
        ["yasui-nikui", "〜やすい / 〜にくい: dễ / khó làm", "N4"],
      ]),
    ],
  },
  {
    id: "keigo",
    title: "Kính ngữ",
    groups: [
      group("honorific", "Kính ngữ", [
        ["keigo-overview", "Ba lớp kính ngữ: lịch sự, tôn kính, khiêm nhường", "N4"],
        ["sonkeigo", "Tôn kính ngữ: お〜になる, động từ đặc biệt", "N3"],
        ["kenjougo", "Khiêm nhường ngữ: お〜する, động từ đặc biệt", "N3"],
        ["business-phrases", "Kính ngữ trong công việc và thư từ", "N2"],
      ]),
    ],
  },
  {
    id: "n3-n2",
    title: "Mẫu câu trung cấp",
    groups: [
      group("viewpoint", "Quan điểm và phạm vi", [
        ["ni-totte", "〜にとって: đối với", "N3"],
        ["ni-tsuite", "〜について: về", "N3"],
        ["ni-yotte", "〜によって: tuỳ theo / do", "N3"],
        ["ni-kanshite", "〜に関して: liên quan đến", "N2"],
        ["ni-kurabete", "〜に比べて: so với", "N3"],
        ["wari-ni", "〜わりに: so với … thì", "N3"],
      ]),
      group("tendency", "Khuynh hướng và trạng thái", [
        ["gachi", "〜がち: hay bị", "N3"],
        ["ppoi", "〜っぽい: có vẻ, hơi", "N3"],
        ["kke", "〜っけ: nhỉ (nhớ lại)", "N3"],
        ["bakari-da", "〜たばかり: vừa mới", "N4"],
        ["tokoro", "〜ところ: sắp / đang / vừa", "N4"],
        ["mama", "〜まま: để nguyên", "N3"],
      ]),
      group("n2-patterns", "Mẫu câu N2", [
        ["kawari-ni", "〜代わりに: thay vì", "N2"],
        ["ue-ni", "〜上に: hơn nữa", "N2"],
        ["kagiri", "〜限り: chừng nào còn", "N2"],
        ["mono-da", "〜ものだ: lẽ tự nhiên / hồi ức", "N2"],
        ["wake", "〜わけだ / 〜わけではない / 〜わけにはいかない", "N2"],
        ["dokoroka", "〜どころか: nói gì đến", "N2"],
        ["ni-kakawarazu", "〜にかかわらず: bất kể", "N2"],
        ["sei-okage", "〜せいで / 〜おかげで", "N3"],
      ]),
    ],
  },
  {
    id: "n1",
    title: "Văn viết và mẫu câu cao cấp",
    groups: [
      group("written", "Văn viết", [
        ["de-aru", "Thể である trong văn viết", "N2"],
        ["n1-nagara-mo", "〜ながらも: tuy … nhưng", "N1"],
        ["n1-to-wa-ie", "〜とはいえ: dù nói vậy", "N1"],
        ["n1-ni-shite-wa", "〜にしては / 〜としては", "N2"],
        ["n1-mono-no", "〜ものの: tuy rằng", "N1"],
        ["n1-ya-ina-ya", "〜や否や: vừa mới … thì", "N1"],
        ["n1-wo-motte", "〜をもって: bằng / kể từ", "N1"],
        ["n1-kiwamaru", "〜極まる / 〜の極み: hết sức", "N1"],
        ["n1-made-mo-nai", "〜までもない: không cần đến mức", "N1"],
        ["n1-ni-taru", "〜に足る: đáng để", "N1"],
      ]),
    ],
  },
];

export const JA_SYLLABUS: GrammarSyllabus = {
  code: "ja",
  scale: "JLPT",
  levels: ["N5", "N4", "N3", "N2", "N1"],
  families: FAMILIES,
  references: [
    "Kỳ thi Năng lực Nhật ngữ (JLPT) — thang N5–N1",
    "A Dictionary of Basic / Intermediate / Advanced Japanese Grammar (Makino & Tsutsui) — phạm vi từng cấp",
    "Thứ tự giáo trình phổ biến cho người mới (thể ます → thể て → thể thường) — cách xếp họ chia động từ",
  ],
};
