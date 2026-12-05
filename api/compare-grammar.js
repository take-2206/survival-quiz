import { compareGrammar, parseItems } from "./_compareGrammar.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Chỉ hỗ trợ POST" });
  try {
    if (!process.env.GEMINI_API_KEY) return res.status(500).json({ error: "Thiếu GEMINI_API_KEY" });
    const items = parseItems(req.body);
    if (items.length < 2) return res.status(400).json({ error: "Hãy chọn ít nhất 2 mẫu ngữ pháp" });
    const lang = req.body?.lang === "en" ? "en" : "ja";
    res.status(200).json({ comparison: await compareGrammar(items, lang) });
  } catch (err) {
    console.error("Lỗi so sánh ngữ pháp:", err?.message ?? err);
    res.status(500).json({ error: "Lỗi khi gọi AI" });
  }
}
