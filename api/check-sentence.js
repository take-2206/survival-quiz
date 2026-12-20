import { checkSentence, parseSentenceInput } from "./_checkSentence.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Chỉ hỗ trợ POST" });
  try {
    if (!process.env.GEMINI_API_KEY) return res.status(500).json({ error: "Thiếu GEMINI_API_KEY" });
    const input = parseSentenceInput(req.body);
    if (!input) return res.status(400).json({ error: "Hãy nhập câu ví dụ của bạn" });
    res.status(200).json({ result: await checkSentence(input) });
  } catch (err) {
    console.error("Lỗi chấm câu:", err?.message ?? err);
    res.status(500).json({ error: "Lỗi khi gọi AI" });
  }
}
