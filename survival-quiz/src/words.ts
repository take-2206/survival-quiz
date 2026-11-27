export type Word = {
  id: number;
  lang: "en" | "ja";
  text: string;
  reading?: string;
  meaning: string;
  vi: string;
};

export const words: Word[] = [
  // ===== Tiếng Anh: từ con số 0 =====
  { id: 1,  lang: "en", text: "hello",     meaning: "こんにちは",   vi: "xin chào" },
  { id: 2,  lang: "en", text: "thank you", meaning: "ありがとう",   vi: "cảm ơn" },
  { id: 3,  lang: "en", text: "sorry",     meaning: "ごめんなさい", vi: "xin lỗi" },
  { id: 4,  lang: "en", text: "please",    meaning: "お願いします", vi: "làm ơn" },
  { id: 5,  lang: "en", text: "water",     meaning: "水",           vi: "nước" },
  { id: 6,  lang: "en", text: "eat",       meaning: "食べる",       vi: "ăn" },
  { id: 7,  lang: "en", text: "drink",     meaning: "飲む",         vi: "uống" },
  { id: 8,  lang: "en", text: "work",      meaning: "働く",         vi: "làm việc" },
  { id: 9,  lang: "en", text: "meeting",   meaning: "会議",         vi: "cuộc họp" },
  { id: 10, lang: "en", text: "schedule",  meaning: "予定",         vi: "lịch trình" },
  { id: 11, lang: "en", text: "help",      meaning: "手伝う",       vi: "giúp đỡ" },
  { id: 12, lang: "en", text: "understand",meaning: "わかる",       vi: "hiểu" },
  { id: 13, lang: "en", text: "busy",      meaning: "忙しい",       vi: "bận" },
  { id: 14, lang: "en", text: "today",     meaning: "今日",         vi: "hôm nay" },
  { id: 15, lang: "en", text: "tomorrow",  meaning: "明日",         vi: "ngày mai" },
  { id: 16, lang: "en", text: "morning",   meaning: "朝",           vi: "buổi sáng" },

  // ===== Tiếng Nhật: N1, dùng trong công ty =====
  { id: 17, lang: "ja", text: "抜本的", reading: "ばっぽんてき", meaning: "radical, fundamental",       vi: "triệt để, căn bản" },
  { id: 18, lang: "ja", text: "懸念",   reading: "けねん",       meaning: "concern, worry",             vi: "lo ngại" },
  { id: 19, lang: "ja", text: "見込み", reading: "みこみ",       meaning: "prospect, estimate",         vi: "dự kiến, triển vọng" },
  { id: 20, lang: "ja", text: "滞る",   reading: "とどこおる",   meaning: "to be delayed, to stagnate", vi: "bị đình trệ" },
  { id: 21, lang: "ja", text: "折衝",   reading: "せっしょう",   meaning: "negotiation",                vi: "đàm phán, thương lượng" },
  { id: 22, lang: "ja", text: "稟議",   reading: "りんぎ",       meaning: "internal approval process",  vi: "xin phê duyệt nội bộ" },
  { id: 23, lang: "ja", text: "見積もり", reading: "みつもり",   meaning: "estimate, quote",            vi: "báo giá" },
  { id: 24, lang: "ja", text: "打診",   reading: "だしん",       meaning: "to sound out",               vi: "thăm dò ý kiến" },
  { id: 25, lang: "ja", text: "取り急ぎ", reading: "とりいそぎ", meaning: "for now, in haste",          vi: "trước mắt, gấp (dùng trong email)" },
  { id: 26, lang: "ja", text: "承る",   reading: "うけたまわる", meaning: "to receive (humble)",        vi: "tiếp nhận, nghe (khiêm nhường)" },
  { id: 27, lang: "ja", text: "根回し", reading: "ねまわし",     meaning: "groundwork",                 vi: "chuẩn bị, vận động trước" },
  { id: 28, lang: "ja", text: "先送り", reading: "さきおくり",   meaning: "postponement",               vi: "trì hoãn" },
  { id: 29, lang: "ja", text: "採算",   reading: "さいさん",     meaning: "profitability",              vi: "hiệu quả lợi nhuận" },
  { id: 30, lang: "ja", text: "是正",   reading: "ぜせい",       meaning: "correction, rectification",  vi: "chỉnh sửa, khắc phục" },
];