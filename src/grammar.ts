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

     { id: 7, lang: "ja", pattern: "～あっての", meaning: "N2 có được/ tồn tại được là 1 2",
    sentence: "頑張るのはいいけど、健康あっての仕事だから、休むのも大切だよ。", answer: "", wrong: [], translation: "" },
  { id: 8, lang: "ja", pattern: "～とあって", meaning: "Vì…nên (đương nhiên) ★N/A な",
    sentence: "世界的スターが来日するとあって、空港が厳重に警備されている。", answer: "", wrong: [], translation: "" },
  { id: 9, lang: "ja", pattern: "～ということもあって", meaning: "Cũng một phần là vì…/ Cũng bởi vì... 普通形 あって ★N/A あり な",
    sentence: "初めての受験ということもあって、とても不安でした。", answer: "", wrong: [], translation: "" },
  { id: 10, lang: "ja", pattern: "～次第だ", meaning: "..., thế nên là....",
    sentence: "彼女は大雨の中、2時間かけて家に歩いて帰ってきたため、熱を出した次第だ。", answer: "", wrong: [], translation: "" },
  { id: 11, lang: "ja", pattern: "～ ( が ) ゆえ ( に )", meaning: "Vì... な 2 1",
    sentence: "幼児2人を抱えた生活ゆえに、自分のための時間はとても少ない。 きび", answer: "", wrong: [], translation: "" },
  { id: 12, lang: "ja", pattern: "～をよそに", meaning: "Bất chấp N/ Mặc kệ N",
    sentence: "一生懸命 働いているA君をよそに、課長は携帯電話をいじって遊んでばかりいる。", answer: "", wrong: [], translation: "" },
  { id: 13, lang: "ja", pattern: "〜を余儀なくされる / 〜を余儀なくさせる", meaning: "Buộc phải N よ ぎ",
    sentence: "友人は会社の倒産で借金を負った上に離婚も余儀なくされ、目も当てられない。 ひとじち みのしろきん よ ぎ", answer: "", wrong: [], translation: "" },
  { id: 14, lang: "ja", pattern: "〜を皮切りに / 〜を皮切りとして", meaning: "Khởi đầu với N / Đầu tiên là N, かわ き sau đó... を皮切りに（ して） かわ き を皮切りとして",
    sentence: "あの新入社員は、先月の契約成功を皮切りにして、次々と大きな仕事を成功させて いる。", answer: "", wrong: [], translation: "" },
  { id: 15, lang: "ja", pattern: "～をもって (1)", meaning: "Thông qua N/ Bằng N",
    sentence: "不採用の場合、電話は致しません。メールをもって通知させて頂きます。", answer: "", wrong: [], translation: "" },
  ];