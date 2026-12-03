import express from "express";
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const app = express();
app.use(express.json({ limit: "50kb" }));

const apiKey = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-3-flash";

if (!apiKey) {
  console.error("Thiếu GEMINI_API_KEY");
}

const ai = new GoogleGenAI({ apiKey: apiKey || "" });

const BASE_PROMPT = `Bạn là gia sư trong app học từ vựng "Survival Quiz" (tiếng Anh TOEIC và tiếng Nhật N1) cho người Việt.
- Trả lời bằng tiếng Việt, ngắn gọn, dễ hiểu; ví dụ bằng ngôn ngữ đang học kèm nghĩa.
- Với tiếng Nhật, luôn ghi kèm cách đọc (hiragana).
- Nếu người học chưa trả lời câu hỏi hiện tại, KHÔNG nói thẳng đáp án; chỉ gợi ý, phân tích từ, mẹo nhớ.
- Chỉ trả lời các chủ đề liên quan đến học ngôn ngữ.`;

app.post("/api/chat", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "Thiếu GEMINI_API_KEY trong .env" });
    }
    const { messages, context } = req.body ?? {};
    if (!Array.isArray(messages) || !messages.length) {
      return res.status(400).json({ error: "Thiếu nội dung" });
    }

    // Gemini dùng role "model" thay cho "assistant"
    const contents = messages
      .slice(-20)
      .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content.slice(0, 2000) }],
      }));

    const ctx = typeof context === "string" ? context.slice(0, 3000) : "";

    const response = await ai.models.generateContent({
      model: MODEL,
      contents,
      config: {
        systemInstruction: `${BASE_PROMPT}\n\nNgữ cảnh hiện tại của người học:\n${ctx || "(chưa chọn bài)"}`,
        maxOutputTokens: 800,
      },
    });

    res.json({ reply: response.text ?? "" });
  }  catch (err) {
    console.error("Lỗi Gemini:", err?.message ?? err);
    res.status(500).json({ error: String(err?.message ?? "Lỗi khi gọi AI").slice(0, 300) });
  }
});

app.listen(3000, () => console.log("API chạy ở http://localhost:3000"));