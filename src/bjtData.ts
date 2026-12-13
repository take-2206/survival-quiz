// Nội dung tự biên soạn. Thêm bài mới: thêm một mục vào bjtLessons theo số ngày.
export const bjtWeeks: { title: string; days: string[] }[] = [
  { title: "Nền tảng tiếng Nhật công sở", days: ["Từ vựng công ty", "Kính ngữ cơ bản", "Giao tiếp với cấp trên", "Báo cáo tiến độ", "Lịch trình và thời hạn", "Đọc email công việc", "Ôn tập tuần 1"] },
  { title: "Giao tiếp và xử lý tình huống", days: ["Cấp trên và nhân viên", "Tiếp nhận chỉ thị", "報告・連絡・相談", "Xin phép và từ chối", "Mẫu câu điện thoại", "Khi chưa hiểu yêu cầu", "Kiểm tra tình huống"] },
  { title: "Đọc hiểu tài liệu công việc", days: ["Email yêu cầu", "Người gửi, người nhận", "Trao đổi nội bộ", "Chỉ thị và yêu cầu", "Thời gian, địa điểm, số liệu", "Chuỗi tin nhắn", "Kiểm tra đọc hiểu"] },
  { title: "Bảng biểu và thông báo", days: ["Lịch làm việc", "Bảng biểu", "Thông báo nội bộ", "Thay đổi lịch trình", "Email kèm tài liệu", "Đọc biểu đồ", "Kiểm tra tổng hợp"] },
  { title: "Đọc hiểu nâng cao", days: ["Từ vựng thương mại", "Ngữ pháp công sở", "Email khách hàng", "Quy định và thông báo", "Báo cáo công việc", "Văn bản dài", "Kiểm tra đọc"] },
  { title: "Tình huống kinh doanh", days: ["Họp và biên bản", "Tiếp khách và danh thiếp", "Đàm phán", "Xin lỗi và xử lý sai sót", "Khiếu nại và phản hồi", "Thay đổi deadline", "Kiểm tra tình huống"] },
  { title: "Luyện tập tổng hợp", days: ["Kiểm tra từ vựng", "Sửa lỗi từ vựng", "Kiểm tra kính ngữ", "Sửa lỗi kính ngữ", "Kiểm tra đọc hiểu", "Sửa lỗi đọc hiểu", "Kiểm tra tổng hợp"] },
  { title: "Củng cố và đánh giá", days: ["Ôn từ thường sai", "Ôn kính ngữ", "Đọc nâng cao", "Đọc có giới hạn giờ", "Thi thử nội bộ", "Phân tích kết quả", "Kiểm tra cuối khóa"] },
];

export type BjtQuestion = { prompt: string; passage?: string; choices: string[]; answer: number; explain: string };
export type BjtLesson = {
  words: [kanji: string, kana: string, vi: string, example: string, exampleVi: string][];
  notes: string[];
  questions: BjtQuestion[];
};

export const bjtLessons: Record<number, BjtLesson> = {
  1: {
    words: [
      ["業務", "ぎょうむ", "nghiệp vụ, công việc", "業務を引き継ぐ。", "Bàn giao công việc."],
      ["担当", "たんとう", "phụ trách", "担当の者に代わります。", "Tôi chuyển máy cho người phụ trách."],
      ["指示", "しじ", "chỉ thị", "上司の指示に従う。", "Làm theo chỉ thị cấp trên."],
      ["納期", "のうき", "hạn giao hàng", "納期に間に合わせる。", "Kịp hạn giao."],
      ["期限", "きげん", "thời hạn", "提出期限は金曜です。", "Hạn nộp là thứ Sáu."],
      ["進捗", "しんちょく", "tiến độ", "進捗を報告する。", "Báo cáo tiến độ."],
      ["確認", "かくにん", "xác nhận", "内容をご確認ください。", "Vui lòng xác nhận nội dung."],
      ["対応", "たいおう", "xử lý, ứng phó", "至急対応します。", "Tôi sẽ xử lý gấp."],
      ["至急", "しきゅう", "khẩn, gấp", "至急ご連絡ください。", "Xin liên lạc gấp."],
      ["承認", "しょうにん", "phê duyệt", "部長の承認を得る。", "Được trưởng phòng phê duyệt."],
    ],
    notes: ["「〜までに」: hạn chót phải xong trước mốc đó.", "「〜まで」: hành động kéo dài liên tục đến mốc đó."],
    questions: [
      { prompt: "資料は金曜日（　）提出してください。", choices: ["まで", "までに", "から"], answer: 1, explain: "Nộp một lần trước hạn → までに. まで chỉ sự kéo dài." },
      { passage: "件名：見積書の件\n本日15時までに見積書をご確認のうえ、問題がなければ部長の承認を取ってください。", prompt: "最初にすることは何ですか。", choices: ["部長の承認を取る", "見積書を確認する", "見積書を作り直す"], answer: 1, explain: "「ご確認のうえ」= xác nhận xong rồi mới xin phê duyệt." },
    ],
  },
  2: {
    words: [
      ["尊敬語", "そんけいご", "tôn kính ngữ", "部長がおっしゃいました。", "Trưởng phòng đã nói."],
      ["謙譲語", "けんじょうご", "khiêm nhường ngữ", "私が伺います。", "Tôi sẽ đến."],
      ["丁寧語", "ていねいご", "thể lịch sự", "会議は三時です。", "Cuộc họp lúc 3 giờ."],
      ["拝見する", "はいけんする", "xem (khiêm nhường)", "資料を拝見しました。", "Tôi đã xem tài liệu."],
      ["ご覧になる", "ごらんになる", "xem (tôn kính)", "資料をご覧になりましたか。", "Anh/chị đã xem tài liệu chưa?"],
    ],
    notes: ["尊敬語 nâng hành động của đối phương: いらっしゃる・おっしゃる・ご覧になる.", "謙譲語 hạ hành động của mình: 参る・申す・拝見する.", "Nói với khách ngoài công ty về sếp mình thì dùng 謙譲語, không thêm さん."],
    questions: [
      { prompt: "お客様、こちらの資料を（　）ください。", choices: ["拝見して", "ご覧になって", "拝見になって"], answer: 1, explain: "Hành động của khách → 尊敬語 ご覧になる. 拝見する chỉ dùng cho mình." },
      { passage: "社外の方からの電話で、上司の田中部長が外出中です。", prompt: "適切な言い方はどれですか。", choices: ["田中部長はいらっしゃいません。", "田中はただいま外出しております。", "田中さんはお出かけになりました。"], answer: 1, explain: "Với người ngoài, sếp là 身内: gọi họ trống và dùng khiêm nhường ngữ." },
    ],
  },
};
