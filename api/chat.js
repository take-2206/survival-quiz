import { GoogleGenAI } from "@google/genai";

const BASE_PROMPT = `Bạn là gia sư trong app học từ vựng "Survival Quiz" (tiếng Anh TOEIC và tiếng Nhật N1) cho người Việt.
- Trả lời bằng tiếng Việt, ngắn gọn, dễ hiểu; ví dụ bằng ngôn ngữ đang học kèm nghĩa.
- Với tiếng Nhật, luôn ghi kèm cách đọc (hiragana).
- Nếu người học chưa trả lời câu hỏi hiện tại, KHÔNG nói thẳng đáp án; chỉ gợi ý, phân tích từ, mẹo nhớ.
- Chỉ trả lời các chủ đề liên quan đến học ngôn ngữ.`;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Chỉ hỗ trợ POST" });
  }
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "Thiếu GEMINI_API_KEY" });
    }
    const { messages, context } = req.body ?? {};
    if (!Array.isArray(messages) || !messages.length) {
      return res.status(400).json({ error: "Thiếu nội dung" });
    }

    const contents = messages
      .slice(-20)
      .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content.slice(0, 2000) }],
      }));
    const ctx = typeof context === "string" ? context.slice(0, 3000) : "";

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      contents,
      config: {
        systemInstruction: `${BASE_PROMPT}\n\nNgữ cảnh hiện tại của người học:\n${ctx || "(chưa chọn bài)"}`,
        maxOutputTokens: 800,
      },
    });
    res.status(200).json({ reply: response.text ?? "" });
  } catch (err) {
    console.error("Lỗi Gemini:", err?.message ?? err);
    res.status(500).json({ error: "Lỗi khi gọi AI" });
  }
}