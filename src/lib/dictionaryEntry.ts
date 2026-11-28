/**
 * Hình dạng một mục từ điển đầy đủ (khu Tiếng Anh), dùng chung cho API, bảng
 * `DictionaryEntry.data` và giao diện. File này không import gì phía máy chủ nên
 * component import được.
 */

export interface DictSense {
  /** Từ loại rút gọn: n, v, adj, adv, phrase… */
  pos: string;
  meaning: string;
  example: string;
  exampleTranslation: string;
}

export interface DictPair {
  /** Từ/cụm tiếng Anh. */
  text: string;
  meaning: string;
}

export interface DictEntry {
  term: string;
  /** A1…C2. Lấy từ danh sách CEFR-J/Octanove nếu có, không thì AI ước lượng. */
  cefr: string | null;
  /** true khi `cefr` lấy từ danh sách chuẩn, false khi do AI ước lượng. */
  cefrFromList: boolean;
  ipaUk: string;
  ipaUs: string;
  /** 1–2 câu giải thích chung, bằng tiếng của người học. */
  explanation: string;
  senses: DictSense[];
  collocations: DictPair[];
  synonyms: DictPair[];
  antonyms: DictPair[];
}

/** Chuẩn hoá từ để làm khoá tra: chữ thường, gộp khoảng trắng. */
export const normalizeTerm = (term: string) => term.trim().toLowerCase().replace(/\s+/g, " ");
