import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "dotenv/config";
import rateLimit from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";
import { compareGrammar, parseItems } from "./api/_compareGrammar.js";
import { checkSentence, parseSentenceInput } from "./api/_checkSentence.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: "50kb" }));

// Mỗi IP tối đa 20 lượt chat mỗi phút
app.use("/api/", rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false }));

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

const BASE_PROMPT = `Bạn là gia sư trong app học từ vựng "Survival Quiz" (tiếng Anh TOEIC và tiếng Nhật N1) cho người Việt.
- Trả lời bằng tiếng Việt, ngắn gọn, dễ hiểu; ví dụ bằng ngôn ngữ đang học kèm nghĩa.
- Với tiếng Nhật, luôn ghi kèm cách đọc (hiragana).
- Nếu người học chưa trả lời câu hỏi hiện tại, KHÔNG nói thẳng đáp án; chỉ gợi ý, phân tích từ, mẹo nhớ.
- Chỉ trả lời các chủ đề liên quan đến học ngôn ngữ.`;

app.post("/api/chat", async (req, res) => {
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

    const response = await ai.models.generateContent({
      model: MODEL,
      contents,
      config: {
        systemInstruction: `${BASE_PROMPT}\n\nNgữ cảnh hiện tại của người học:\n${ctx || "(chưa chọn bài)"}`,
        maxOutputTokens: 800,
      },
    });
    res.json({ reply: response.text ?? "" });
  } catch (err) {
    console.error("Lỗi Gemini:", err?.message ?? err);
    res.status(500).json({ error: "Lỗi khi gọi AI" });
  }
});

app.post("/api/compare-grammar", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) return res.status(500).json({ error: "Thiếu GEMINI_API_KEY" });
    const items = parseItems(req.body);
    if (items.length < 2) return res.status(400).json({ error: "Hãy chọn ít nhất 2 mẫu ngữ pháp" });
    res.json({ comparison: await compareGrammar(items, req.body?.lang === "en" ? "en" : "ja") });
  } catch (err) {
    console.error("Lỗi so sánh ngữ pháp:", err?.message ?? err);
    res.status(500).json({ error: "Lỗi khi gọi AI" });
  }
});

app.post("/api/check-sentence", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) return res.status(500).json({ error: "Thiếu GEMINI_API_KEY" });
    const input = parseSentenceInput(req.body);
    if (!input) return res.status(400).json({ error: "Hãy nhập câu ví dụ của bạn" });
    res.json({ result: await checkSentence(input) });
  } catch (err) {
    console.error("Lỗi chấm câu:", err?.message ?? err);
    res.status(500).json({ error: "Lỗi khi gọi AI" });
  }
});

// Phục vụ bản build của Vite (chỉ khi đã chạy npm run build)
const dist = path.join(__dirname, "dist");
app.use(express.static(dist));
app.use((req, res, next) => {
  if (req.method !== "GET") return next();
  res.sendFile(path.join(dist, "index.html"), (err) => { if (err) next(); });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Server chạy ở cổng ${port}`));