export type Grammar = {
  id: number;
  lang: "en" | "ja";
  pattern: string;
  meaning: string;
  sentence: string;
  answer: string;
  wrong: string[];
  translation: string;
};

export const grammars: Grammar[] = [
  // ===== Tiếng Anh: cơ bản =====
  { id: 1, lang: "en", pattern: "I am / You are / He is", meaning: "là (giới thiệu bản thân, nói về ai/cái gì)",
    sentence: "I ___ a student.", answer: "am",
    wrong: ["is", "are", "be"],
    translation: "Tôi là sinh viên." },
  { id: 2, lang: "en", pattern: "There is / There are", meaning: "có (một / nhiều thứ ở đâu đó)",
    sentence: "There ___ two chairs in the room.", answer: "are",
    wrong: ["is", "am", "be"],
    translation: "Trong phòng có hai cái ghế." },
  { id: 3, lang: "en", pattern: "can + động từ", meaning: "có thể (làm gì)",
    sentence: "I ___ speak a little English.", answer: "can",
    wrong: ["am", "can to", "cans"],
    translation: "Tôi có thể nói một chút tiếng Anh." },
  { id: 4, lang: "en", pattern: "don't / doesn't + động từ", meaning: "không (phủ định ở hiện tại)",
    sentence: "She ___ drink coffee.", answer: "doesn't",
    wrong: ["don't", "isn't", "not"],
    translation: "Cô ấy không uống cà phê." },
  { id: 5, lang: "en", pattern: "want to + động từ", meaning: "muốn (làm gì)",
    sentence: "I ___ go home now.", answer: "want to",
    wrong: ["want", "wants to", "wanting"],
    translation: "Bây giờ tôi muốn về nhà." },
  { id: 6, lang: "en", pattern: "Do you ...?", meaning: "Bạn có ... không? (câu hỏi ở hiện tại)",
    sentence: "___ you like tea?", answer: "Do",
    wrong: ["Are", "Does", "Is"],
    translation: "Bạn có thích trà không?" },

  // ===== Tiếng Nhật: N1 =====
  { id: 7, lang: "ja", pattern: "〜をもって", meaning: "bằng (phương tiện) / kể từ (mốc kết thúc)",
    sentence: "本日___、受付を終了いたします。", answer: "をもって",
    wrong: ["にとって", "をめぐって", "に際して"],
    translation: "Việc tiếp nhận sẽ kết thúc kể từ hôm nay." },
  { id: 8, lang: "ja", pattern: "〜に即して", meaning: "dựa theo, phù hợp với (thực tế, quy tắc)",
    sentence: "現実___計画を見直す必要がある。", answer: "に即して",
    wrong: ["に先立ち", "を問わず", "をよそに"],
    translation: "Cần xem lại kế hoạch cho phù hợp với thực tế." },
  { id: 9, lang: "ja", pattern: "〜を余儀なくされる", meaning: "buộc phải (làm gì) vì hoàn cảnh",
    sentence: "売上の低迷により、工場は閉鎖___された。", answer: "を余儀なく",
    wrong: ["を問わず", "をよそに", "に先立ち"],
    translation: "Do doanh số sụt giảm, nhà máy buộc phải đóng cửa." },
  { id: 10, lang: "ja", pattern: "〜に先立ち", meaning: "trước khi (một sự kiện quan trọng)",
    sentence: "契約___、条件を確認します。", answer: "に先立ち",
    wrong: ["をよそに", "に即して", "を通じて"],
    translation: "Trước khi ký hợp đồng, tôi sẽ xác nhận các điều kiện." },
  { id: 11, lang: "ja", pattern: "〜を問わず", meaning: "bất kể, không phân biệt",
    sentence: "経験の有無___、応募できます。", answer: "を問わず",
    wrong: ["をもって", "に即して", "を余儀なく"],
    translation: "Bất kể có kinh nghiệm hay không đều có thể ứng tuyển." },
  { id: 12, lang: "ja", pattern: "〜をよそに", meaning: "mặc kệ, bất chấp",
    sentence: "周囲の反対___、彼は会社を辞めた。", answer: "をよそに",
    wrong: ["をもって", "を問わず", "に即して"],
    translation: "Bất chấp sự phản đối của xung quanh, anh ấy đã nghỉ việc." },
  { id: 13, lang: "ja", pattern: "〜かねない", meaning: "có thể sẽ (dẫn đến kết quả xấu)",
    sentence: "このままでは大きな問題になり___。", answer: "かねない",
    wrong: ["かねる", "ようがない", "ざるを得ない"],
    translation: "Cứ thế này thì có thể thành vấn đề lớn." },
];