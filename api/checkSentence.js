import { GoogleGenAI } from "@google/genai";

const PROMPT = `Bạn là gia sư chấm câu ví dụ cho người Việt đang học từ vựng tiếng Nhật (N1) hoặc tiếng Anh (TOEIC).
Đầu vào là JSON {lang, term, meaning, sentence}: người học tự đặt "sentence" với từ "term" (nghĩa tiếng Việt: "meaning").
Quy tắc:
- Kiểm tra câu có dùng ĐÚNG từ "term" (đúng nghĩa, từ loại, cách chia, trợ từ/giới từ đi kèm) và đúng ngữ pháp, tự nhiên không.
- Nếu câu đã đúng và tự nhiên: "correct": true, "corrected" giữ nguyên câu của người học.
- Nếu sai, thiếu từ "term" hoặc không tự nhiên: "correct": false, "corrected" là câu đã sửa, sửa càng ít càng tốt, vẫn giữ ý của người học và PHẢI chứa từ "term".
- "explanation": 1-3 câu tiếng Việt, nói rõ lỗi chính và vì sao sửa như vậy (nếu câu đúng thì khen ngắn và gợi ý 1 mẹo dùng từ).
- "translation": nghĩa tiếng Việt của câu đã sửa. Với tiếng Nhật, thêm cách đọc hiragana trong ngoặc ở "explanation" nếu có kanji khó.
Chỉ trả về JSON đúng dạng: {"correct":boolean,"corrected":string,"explanation":string,"translation":string}`;

const clean = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

export function parseSentenceInput(body) {
  const sentence = clean(body?.sentence, 300);
  const term = clean(body?.term, 100);
  if (!sentence || !term) return null;
  return {
    lang: body?.lang === "en" ? "en" : "ja",
    term,
    meaning: clean(body?.meaning, 300),
    sentence,
  };
}

export async function checkSentence(input) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    contents: [{ role: "user", parts: [{ text: JSON.stringify(input) }] }],
    config: {
      systemInstruction: PROMPT,
      responseMimeType: "application/json",
      maxOutputTokens: 800,
    },
  });
  const text = (response.text ?? "").replace(/```json|```/g, "").trim();
  const data = JSON.parse(text);
  const corrected = clean(data?.corrected, 400) || input.sentence;
  if (typeof data?.correct !== "boolean") throw new Error("AI trả về dữ liệu không hợp lệ");
  return {
    correct: data.correct,
    corrected,
    explanation: clean(data?.explanation, 600),
    translation: clean(data?.translation, 400),
  };
}
