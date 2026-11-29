import type { PronTarget } from "./pronunciationTargets";

/**
 * Khoá âm tiếng Anh: 44 âm của giọng Anh-Anh chuẩn (12 nguyên âm đơn, 8 nguyên
 * âm đôi, 24 phụ âm) cộng 4 bài âm cuối — chỗ người Việt hay rụng nhất.
 *
 * VIẾT TAY, như `pronunciationTargets.ts`: một danh sách cố định thì luyện được
 * theo thứ tự và tiến độ mới có nghĩa. Bảng âm IPA là dữ kiện về tiếng Anh; lời
 * chỉ khẩu hình, lỗi hay mắc, từ mẫu và cặp tối thiểu là của dự án tự soạn.
 *
 * Độ khó là độ khó VỚI NGƯỜI VIỆT: âm tiếng Việt có sẵn (m, n, b…) là dễ; âm
 * gần giống nhưng lệch (e/æ, iː/ɪ) là vừa; âm tiếng Việt không có hoặc hay bị
 * rụng (θ, ð, ʒ, âm cuối) là khó.
 *
 * `us` chỉ ghi khi giọng Mỹ dùng ký hiệu khác; trống nghĩa là hai giọng như nhau.
 */

export type PhonemeGroup = "vowel" | "diphthong" | "consonant" | "final";
export type PhonemeLevel = "easy" | "medium" | "hard";

export interface Phoneme {
  /** Định danh bền, cũng là `topic` lưu trong PracticeItem. Đừng đổi. */
  id: string;
  symbol: string;
  us?: string;
  /** Từ khoá ghi nhớ, chứa đúng âm này. */
  keyword: string;
  group: PhonemeGroup;
  level: PhonemeLevel;
  /** Tên ngắn tiếng Anh, đưa cho AI khi soạn bài luyện. */
  name: string;
  /** Làm thế nào: môi, lưỡi, hơi, dây thanh. */
  how: string;
  /** Lỗi người Việt hay mắc ở âm này. */
  pitfall: string;
  words: string[];
  /** Cặp tối thiểu: hai từ chỉ khác nhau đúng âm này. */
  pairs: [string, string][];
}

const P = (
  id: string, symbol: string, us: string | undefined, keyword: string,
  group: PhonemeGroup, level: PhonemeLevel, name: string,
  how: string, pitfall: string, words: string[], pairs: [string, string][] = []
): Phoneme => ({ id: `ipa-${id}`, symbol, ...(us ? { us } : {}), keyword, group, level, name, how, pitfall, words, pairs });

export const PHONEMES: Phoneme[] = [
  // ── Nguyên âm đơn ───────────────────────────────────────────────────────
  P("i-long", "iː", "i", "sheep", "vowel", "medium", "long ee vowel",
    "Môi bè sang hai bên như đang cười, lưỡi nâng cao về phía trước, giữ âm dài.",
    "Đọc ngắn như chữ \"i\" tiếng Việt, thành ra sheep nghe giống ship.",
    ["see", "tea", "green", "people", "believe", "machine"], [["sheep", "ship"], ["leave", "live"], ["seat", "sit"]]),
  P("i-short", "ɪ", undefined, "ship", "vowel", "hard", "short i vowel",
    "Thả lỏng môi và lưỡi hơn iː, lưỡi hạ xuống một chút, âm ngắn và gọn.",
    "Kéo dài hoặc căng môi quá, nên ship nghe thành sheep.",
    ["sit", "big", "fish", "minute", "village", "busy"], [["ship", "sheep"], ["fill", "feel"], ["bit", "beat"]]),
  P("e", "e", "ɛ", "bed", "vowel", "easy", "short e vowel",
    "Miệng mở vừa, lưỡi ở giữa hơi đưa ra trước — gần chữ \"e\" tiếng Việt nhưng ngắn hơn.",
    "Mở miệng to quá, lẫn sang æ: bed nghe như bad.",
    ["red", "said", "friend", "any", "weather", "breakfast"], [["bed", "bad"], ["men", "man"], ["set", "sat"]]),
  P("ae", "æ", undefined, "cat", "vowel", "medium", "ae vowel as in cat",
    "Há miệng rộng, hạ hàm dưới, lưỡi thấp và đẩy ra trước — giữa \"e\" và \"a\".",
    "Đọc thành \"e\" (bad → bed) hoặc thành \"a\" của tiếng Việt (cat → cát).",
    ["hat", "black", "happy", "family", "laugh", "travel"], [["bad", "bed"], ["cap", "cup"], ["hat", "hut"]]),
  P("uh", "ʌ", undefined, "cup", "vowel", "medium", "short u as in cup",
    "Miệng mở vừa, lưỡi thả lỏng ở giữa, âm ngắn — gần chữ \"ă\" tiếng Việt.",
    "Đọc thành \"a\" dài hoặc tròn môi thành \"o\": cup nghe như cop.",
    ["sun", "love", "money", "young", "country", "blood"], [["cup", "cap"], ["hut", "hot"], ["luck", "lock"]]),
  P("a-long", "ɑː", "ɑ", "car", "vowel", "easy", "long ah vowel",
    "Há miệng rộng, lưỡi thấp và lùi về sau, giữ âm dài như khi bác sĩ bảo nói \"a\".",
    "Đọc ngắn và thêm âm r ở cuối khi đang nói giọng Anh (car → \"ca-r\").",
    ["far", "heart", "father", "start", "calm", "banana"], [["heart", "hut"], ["cart", "cut"]]),
  P("o-short", "ɒ", "ɑ", "hot", "vowel", "medium", "short o as in hot",
    "Giọng Anh: tròn môi nhẹ, miệng mở, âm ngắn. Giọng Mỹ: không tròn môi, gần như ɑ.",
    "Tròn môi và kéo dài thành ɔː: hot nghe như hort.",
    ["dog", "stop", "wash", "what", "knowledge", "quality"], [["hot", "hut"], ["lock", "luck"], ["cot", "caught"]]),
  P("o-long", "ɔː", "ɔ", "saw", "vowel", "medium", "long aw vowel",
    "Tròn môi, đưa môi ra trước, lưỡi lùi sau, giữ âm dài — gần \"o\" tiếng Việt nhưng sâu hơn.",
    "Đọc ngắn, lẫn với ɒ (caught → cot) hoặc với əʊ (law → low).",
    ["door", "talk", "water", "thought", "four", "daughter"], [["caught", "cot"], ["walk", "work"], ["law", "low"]]),
  P("u-short", "ʊ", undefined, "book", "vowel", "hard", "short oo as in book",
    "Môi tròn nhẹ và thả lỏng, lưỡi lùi sau nhưng không căng, âm ngắn.",
    "Kéo dài thành uː, nên full nghe như fool.",
    ["good", "put", "could", "woman", "foot", "cookie"], [["full", "fool"], ["pull", "pool"], ["look", "Luke"]]),
  P("u-long", "uː", "u", "food", "vowel", "easy", "long oo vowel",
    "Môi tròn chặt và chu ra trước, lưỡi lùi sau nâng cao, giữ âm dài.",
    "Đọc ngắn và thả lỏng môi, thành ʊ.",
    ["blue", "school", "true", "move", "juice", "through"], [["pool", "pull"], ["fool", "full"]]),
  P("er-long", "ɜː", "ɝ", "bird", "vowel", "hard", "long er vowel",
    "Môi thả lỏng, không tròn; lưỡi nằm giữa miệng, giữ âm dài. Giọng Mỹ cong lưỡi lên (r).",
    "Đọc thành \"ơ\" ngắn hoặc thành \"âu\": bird → bơ-đ, work → wốk.",
    ["girl", "work", "learn", "turn", "early", "world"], [["work", "walk"], ["bird", "bud"], ["firm", "farm"]]),
  P("schwa", "ə", undefined, "about", "vowel", "hard", "schwa (weak vowel)",
    "Âm yếu nhất: miệng và lưỡi hoàn toàn thả lỏng, phát rất nhẹ và rất ngắn — chỉ ở âm tiết không nhấn.",
    "Đọc rõ mọi nguyên âm theo mặt chữ (banana → ba-na-na), nên câu cứng và mất nhịp.",
    ["about", "sofa", "today", "problem", "teacher", "banana"], []),

  // ── Nguyên âm đôi ───────────────────────────────────────────────────────
  P("ei", "eɪ", undefined, "face", "diphthong", "easy", "ay diphthong as in face",
    "Bắt đầu từ e rồi trượt lên ɪ — giống \"ây\" tiếng Việt.",
    "Bỏ phần trượt, đọc thẳng thành e: late nghe như let.",
    ["day", "rain", "great", "eight", "station", "they"], [["late", "let"], ["pain", "pen"]]),
  P("ai", "aɪ", undefined, "my", "diphthong", "easy", "eye diphthong as in my",
    "Bắt đầu từ a mở rồi trượt lên ɪ — giống \"ai\" tiếng Việt.",
    "Thường đúng; cẩn thận đừng nuốt phụ âm cuối đi sau (like → lai).",
    ["time", "light", "child", "buy", "island", "price"], [["light", "lit"], ["fine", "fun"]]),
  P("oi", "ɔɪ", undefined, "boy", "diphthong", "easy", "oy diphthong as in boy",
    "Bắt đầu từ ɔ tròn môi rồi trượt sang ɪ — giống \"oi\" tiếng Việt.",
    "Thường đúng; đừng bỏ phụ âm cuối (noise → noi).",
    ["toy", "voice", "enjoy", "point", "choice", "noise"], []),
  P("ou", "əʊ", "oʊ", "go", "diphthong", "medium", "oh diphthong as in go",
    "Giọng Anh: từ ə trượt sang ʊ, môi tròn dần. Giọng Mỹ: từ o trượt sang ʊ.",
    "Đọc thành \"ô\" đơn, không trượt: coat nghe như caught.",
    ["home", "know", "road", "phone", "although", "slowly"], [["coat", "caught"], ["low", "law"]]),
  P("au", "aʊ", undefined, "now", "diphthong", "easy", "ow diphthong as in now",
    "Bắt đầu từ a mở rồi trượt về ʊ, môi tròn dần — giống \"ao\" tiếng Việt.",
    "Thường đúng; đừng rụng âm cuối (house → hao).",
    ["town", "house", "mouth", "allow", "flower", "around"], []),
  P("ia", "ɪə", "ɪr", "ear", "diphthong", "medium", "ear diphthong",
    "Giọng Anh: từ ɪ trượt về ə. Giọng Mỹ: ɪ rồi cong lưỡi thành r.",
    "Đọc thành \"ia\" rõ hai âm, hoặc chỉ còn i.",
    ["here", "near", "beer", "idea", "clear", "career"], []),
  P("ea", "eə", "er", "hair", "diphthong", "medium", "air diphthong",
    "Giọng Anh: từ e trượt về ə, không đọc r. Giọng Mỹ: e rồi cong lưỡi thành r.",
    "Đọc thành \"e\" ngắn, mất phần trượt: hair nghe như head bỏ d.",
    ["care", "where", "chair", "bear", "parents", "square"], []),
  P("ua", "ʊə", "ʊr", "tour", "diphthong", "hard", "oor diphthong",
    "Giọng Anh: từ ʊ trượt về ə (nhiều người nay đọc thành ɔː). Giọng Mỹ: ʊ rồi cong lưỡi.",
    "Đọc thành \"ua\" tiếng Việt, môi mở quá to.",
    ["sure", "pure", "cure", "during", "tourist", "jury"], []),

  // ── Phụ âm ──────────────────────────────────────────────────────────────
  P("p", "p", undefined, "pen", "consonant", "easy", "p consonant",
    "Mím hai môi rồi bật hơi mạnh — đầu từ có luồng hơi phụt ra rõ.",
    "Không bật hơi ở đầu từ, nên pen nghe như ben; ở cuối từ thì rụng hẳn.",
    ["pay", "happy", "paper", "stop", "people", "keep"], [["pen", "ben"], ["pie", "buy"], ["cap", "cab"]]),
  P("b", "b", undefined, "bag", "consonant", "easy", "b consonant",
    "Mím hai môi, rung dây thanh, bật ra nhẹ — không có luồng hơi mạnh như p.",
    "Ở cuối từ đọc thành p hoặc bỏ hẳn: job → jop.",
    ["big", "baby", "job", "number", "cab", "rubber"], [["bag", "pack"], ["cab", "cap"]]),
  P("t", "t", undefined, "tea", "consonant", "medium", "t consonant",
    "Đầu lưỡi chạm lợi trên (sau răng), bật hơi. Đầu từ có hơi phụt; cuối từ vẫn phải nghe thấy.",
    "Đặt lưỡi giữa răng như \"t\" tiếng Việt và bỏ âm t cuối: cat → ca.",
    ["time", "water", "letter", "late", "hot", "student"], [["tie", "die"], ["write", "ride"], ["cart", "card"]]),
  P("d", "d", undefined, "day", "consonant", "medium", "d consonant",
    "Đầu lưỡi chạm lợi trên, rung dây thanh — không phải \"đ\" tiếng Việt (lưỡi chạm răng).",
    "Đọc thành \"đ\" tiếng Việt, hoặc bỏ âm d cuối: bad → ba.",
    ["door", "ladder", "bed", "idea", "good", "decide"], [["dime", "time"], ["bad", "bat"]]),
  P("k", "k", undefined, "key", "consonant", "easy", "k consonant",
    "Cuống lưỡi chạm vòm mềm rồi bật hơi; cuối từ vẫn phải nhả âm ra.",
    "Rụng âm cuối: book → bú, back → be.",
    ["car", "school", "kitchen", "look", "quick", "make"], [["coat", "goat"], ["back", "bag"]]),
  P("g", "ɡ", undefined, "go", "consonant", "easy", "g consonant",
    "Cuống lưỡi chạm vòm mềm, rung dây thanh, bật nhẹ.",
    "Cuối từ đọc thành k hoặc bỏ: dog → dok.",
    ["give", "green", "bigger", "dog", "again", "language"], [["goat", "coat"], ["bag", "back"]]),
  P("f", "f", undefined, "fine", "consonant", "easy", "f consonant",
    "Răng trên chạm nhẹ môi dưới, thổi hơi qua — không rung dây thanh.",
    "Đọc thành \"ph\" ổn ở đầu từ, nhưng bỏ f ở cuối từ: laugh → la.",
    ["food", "coffee", "phone", "enough", "life", "different"], [["fan", "van"], ["leaf", "leave"]]),
  P("v", "v", undefined, "voice", "consonant", "medium", "v consonant",
    "Răng trên chạm môi dưới như f, nhưng rung dây thanh.",
    "Đọc thành w hoặc b, và bỏ v cuối: five → fai.",
    ["very", "never", "seven", "live", "move", "every"], [["van", "fan"], ["vest", "west"], ["leave", "leaf"]]),
  P("th-voiceless", "θ", undefined, "think", "consonant", "hard", "voiceless th",
    "Đầu lưỡi đặt giữa hai hàm răng (thò ra một chút), thổi hơi qua — không rung dây thanh.",
    "Đọc thành \"th\" tiếng Việt (bật hơi), t, hoặc s: think → tink / sink.",
    ["three", "thank", "nothing", "month", "health", "mouth"], [["think", "sink"], ["thin", "tin"], ["mouth", "mouse"]]),
  P("th-voiced", "ð", undefined, "this", "consonant", "hard", "voiced th",
    "Lưỡi giữa hai hàm răng như θ, nhưng rung dây thanh — cảm thấy rung ở đầu lưỡi.",
    "Đọc thành \"d\" hoặc \"z\": this → dis / zis.",
    ["the", "they", "mother", "weather", "together", "breathe"], [["then", "den"], ["they", "day"], ["breathe", "breeze"]]),
  P("s", "s", undefined, "see", "consonant", "medium", "s consonant",
    "Đầu lưỡi gần lợi trên, để hơi xì qua khe hẹp — không rung dây thanh.",
    "Bỏ s ở cuối từ (likes → like), hoặc đọc thành ʃ (\"x\" nặng).",
    ["sun", "city", "class", "listen", "nice", "science"], [["sip", "zip"], ["sea", "she"], ["rice", "rise"]]),
  P("z", "z", undefined, "zoo", "consonant", "hard", "z consonant",
    "Vị trí như s nhưng rung dây thanh — nghe như tiếng ong vo ve.",
    "Đọc thành s (dây thanh không rung), nhất là ở cuối từ: rose → rót-s, dogs → dóc-s.",
    ["zero", "easy", "music", "busy", "nose", "reason"], [["zip", "sip"], ["rise", "rice"], ["eyes", "ice"]]),
  P("sh", "ʃ", undefined, "she", "consonant", "hard", "sh consonant",
    "Môi hơi chu tròn ra trước, lưỡi lùi hơn s, thổi hơi qua — không rung dây thanh.",
    "Không chu môi nên lẫn với s: she → see, ship → sip.",
    ["shop", "sure", "nation", "fish", "machine", "special"], [["she", "see"], ["ship", "sip"], ["shoe", "chew"]]),
  P("zh", "ʒ", undefined, "measure", "consonant", "hard", "zh consonant",
    "Vị trí như ʃ nhưng rung dây thanh — hiếm gặp, thường ở giữa từ.",
    "Đọc thành \"d\", \"z\" hoặc ʃ: measure → me-dơ.",
    ["usually", "television", "decision", "pleasure", "Asia", "garage"], []),
  P("h", "h", undefined, "house", "consonant", "easy", "h consonant",
    "Chỉ là luồng hơi thoát ra từ họng, miệng ở sẵn tư thế của nguyên âm sau.",
    "Đọc quá nặng như \"h\" khàn, hoặc lỡ đọc h câm (hour, honest).",
    ["hello", "happy", "behind", "who", "perhaps", "hospital"], [["hat", "at"], ["heat", "eat"]]),
  P("ch", "tʃ", undefined, "chair", "consonant", "hard", "ch consonant",
    "Bắt đầu như t (lưỡi chạm lợi) rồi nhả ra thành ʃ, môi hơi chu — không rung dây thanh.",
    "Đọc thành \"ch\" tiếng Việt (mềm, không chu môi) hoặc lẫn với ʃ: chair → share.",
    ["cheap", "teacher", "watch", "kitchen", "nature", "question"], [["chair", "share"], ["cheap", "jeep"], ["watch", "wash"]]),
  P("j", "dʒ", undefined, "job", "consonant", "hard", "j consonant",
    "Như tʃ nhưng rung dây thanh — bắt đầu như d rồi nhả ra thành ʒ.",
    "Đọc thành \"gi\"/\"d\" tiếng Việt hoặc thành z: job → zốp.",
    ["just", "large", "bridge", "orange", "village", "education"], [["jeep", "cheap"], ["ridge", "rich"]]),
  P("m", "m", undefined, "man", "consonant", "easy", "m consonant",
    "Mím môi, rung dây thanh, hơi đi qua mũi.",
    "Thường đúng; ở cuối từ phải giữ môi mím đủ lâu (time).",
    ["make", "summer", "home", "remember", "climb", "lemon"], []),
  P("n", "n", undefined, "no", "consonant", "easy", "n consonant",
    "Đầu lưỡi chạm lợi trên, rung dây thanh, hơi qua mũi.",
    "Lẫn n với l ở đầu từ (một số vùng): night → light.",
    ["name", "dinner", "sun", "know", "sign", "funny"], [["night", "light"], ["no", "low"]]),
  P("ng", "ŋ", undefined, "sing", "consonant", "easy", "ng consonant",
    "Cuống lưỡi chạm vòm mềm, hơi qua mũi — như \"ng\" tiếng Việt, không bật thêm g.",
    "Đọc thêm âm g (sing → sing-g) hoặc thành n (thing → thin).",
    ["long", "thing", "morning", "finger", "young", "English"], [["thing", "thin"], ["sing", "sin"]]),
  P("l", "l", undefined, "light", "consonant", "medium", "l consonant",
    "Đầu lưỡi chạm lợi trên, hơi đi ra hai bên lưỡi. Ở cuối từ (dark l) cuống lưỡi nâng lên.",
    "Bỏ l ở cuối từ (feel → fiu, school → sku) hoặc lẫn với n.",
    ["love", "hello", "table", "feel", "world", "little"], [["light", "right"], ["long", "wrong"], ["fly", "fry"]]),
  P("r", "r", undefined, "red", "consonant", "hard", "r consonant",
    "Cuộn đầu lưỡi về sau, KHÔNG chạm vòm miệng, môi hơi tròn. Giọng Anh không đọc r ở cuối âm tiết.",
    "Rung lưỡi như \"r\" miền Nam hoặc đọc thành \"z\"/\"l\": right → light.",
    ["right", "very", "around", "story", "problem", "bread"], [["right", "light"], ["wrong", "long"], ["fry", "fly"]]),
  P("w", "w", undefined, "we", "consonant", "easy", "w consonant",
    "Chu tròn môi rồi mở ra nhanh sang nguyên âm sau — như \"qu/u\" tiếng Việt.",
    "Lẫn với v: west → vest, wine → vine.",
    ["water", "window", "one", "quick", "away", "language"], [["west", "vest"], ["wine", "vine"]]),
  P("y", "j", undefined, "yes", "consonant", "easy", "y consonant",
    "Lưỡi nâng gần vòm cứng như sắp nói iː, rồi trượt ngay sang nguyên âm sau.",
    "Bỏ mất âm j: year nghe như ear, use như ooze.",
    ["you", "yellow", "year", "beyond", "music", "university"], [["year", "ear"], ["yet", "jet"]]),

  // ── Âm cuối ─────────────────────────────────────────────────────────────
  P("final-stops", "-p -t -k", undefined, "stop", "final", "hard", "final stop consonants p t k",
    "Tiếng Việt chặn hơi ở âm cuối; tiếng Anh nhả nhẹ ra. Sau âm cuối để một hơi nhỏ thoát đi.",
    "Chặn hơi như \"móc, mắt, mập\", nên book, but, cup nghe như bú, bơ, cơ.",
    ["help", "night", "work", "light", "sleep", "black"], [["cap", "cab"], ["bet", "bed"], ["back", "bag"]]),
  P("final-s", "-s -z -ɪz", undefined, "cats", "final", "hard", "final s endings",
    "Đuôi s/es có ba cách đọc: /s/ sau âm vô thanh (cats), /z/ sau âm hữu thanh (dogs), /ɪz/ sau s, z, ʃ, tʃ, dʒ (buses).",
    "Bỏ hẳn đuôi s (he like, two book) — giám khảo nghe như sai ngữ pháp.",
    ["books", "cars", "watches", "makes", "plays", "boxes"], [["rice", "rise"], ["price", "prize"]]),
  P("final-ed", "-t -d -ɪd", undefined, "played", "final", "hard", "past tense ed endings",
    "Đuôi ed có ba cách: /t/ sau âm vô thanh (worked), /d/ sau âm hữu thanh (played), /ɪd/ sau t, d (wanted).",
    "Bỏ đuôi ed (I work yesterday) hoặc đọc mọi đuôi thành \"ít\" (worked → wốc-kít).",
    ["walked", "cleaned", "needed", "stopped", "lived", "started"], []),
  P("clusters", "-st -ks -nts", undefined, "past", "final", "hard", "final consonant clusters",
    "Cụm phụ âm cuối phải đọc đủ từng âm, nối liền, không chèn nguyên âm vào giữa.",
    "Bỏ bớt âm (first → fir, asked → ás) hoặc chèn thêm \"ơ\" (desk → đét-xơ).",
    ["first", "next", "asked", "months", "against", "texts"], []),
];

export const phonemeById = (id: string) => PHONEMES.find((p) => p.id === id) ?? null;

/**
 * Đưa một âm vào đúng khuôn của khung luyện có sẵn (AI soạn 8 mục → ghi âm →
 * Gemini nghe và chấm), để khoá âm dùng lại nguyên luồng đó.
 */
export const phonemeTarget = (p: Phoneme): PronTarget => ({
  id: p.id,
  symbol: `/${p.symbol}/`,
  en: `The ${p.name} /${p.symbol}/ as in "${p.keyword}"`,
  vi: `Âm /${p.symbol}/ như trong "${p.keyword}"`,
  hintEn: p.how,
  hintVi: p.how,
  seeds: p.words,
});
