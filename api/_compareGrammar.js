import { GoogleGenAI } from "@google/genai";

export const MAX_ITEMS = 6;

const PROMPT = `Bạn là gia sư ngữ pháp cho người Việt đang học tiếng Nhật (N1) hoặc tiếng Anh (TOEIC).
Đầu vào là JSON {lang, items:[{pattern, meaning, example}]}. Hãy so sánh các mẫu ngữ pháp đó.
Quy tắc:
- Gom các mẫu có NGHĨA TIẾNG VIỆT GIỐNG hoặc GẦN NHAU vào cùng một nhóm. Mẫu không giống ai thì tự thành nhóm riêng.
- Mỗi mẫu xuất hiện đúng 1 lần, và "pattern" phải chép NGUYÊN VĂN như đầu vào.
- "nuance": 1-2 câu tiếng Việt nêu sắc thái / ngữ cảnh / giới hạn dùng của mẫu đó.
- "example": một câu ví dụ ngắn bằng ngôn ngữ đang học kèm nghĩa tiếng Việt; với tiếng Nhật ghi cách đọc hiragana trong ngoặc cho kanji khó.
- "tip" của nhóm: cách phân biệt, khi nào dùng cái nào (để trống nếu nhóm chỉ có 1 mẫu).
- "summary": 1-3 câu tổng kết bằng tiếng Việt.
Chỉ trả về JSON đúng dạng: {"summary":string,"groups":[{"meaning":string,"tip":string,"items":[{"pattern":string,"nuance":string,"example":string}]}]}`;

const clean = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

export function parseItems(body) {
  const list = Array.isArray(body?.items) ? body.items : [];
  const seen = new Set();
  const items = [];
  for (const raw of list) {
    const pattern = clean(raw?.pattern, 100);
    if (!pattern || seen.has(pattern)) continue;
    seen.add(pattern);
    items.push({ pattern, meaning: clean(raw?.meaning, 300), example: clean(raw?.example, 300) });
    if (items.length >= MAX_ITEMS) break;
  }
  return items;
}

export async function compareGrammar(items, lang) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    contents: [{ role: "user", parts: [{ text: JSON.stringify({ lang, items }) }] }],
    config: {
      systemInstruction: PROMPT,
      responseMimeType: "application/json",
      maxOutputTokens: 3000,
    },
  });
  const text = (response.text ?? "").replace(/```json|```/g, "").trim();
  const data = JSON.parse(text);

  const known = new Map(items.map((item) => [item.pattern, item]));
  const used = new Set();
  const groups = (Array.isArray(data?.groups) ? data.groups : [])
    .map((group) => ({
      meaning: clean(group?.meaning, 200),
      tip: clean(group?.tip, 500),
      items: (Array.isArray(group?.items) ? group.items : [])
        .filter((item) => known.has(item?.pattern) && !used.has(item.pattern))
        .map((item) => {
          used.add(item.pattern);
          return { pattern: item.pattern, nuance: clean(item.nuance, 400), example: clean(item.example, 300) };
        }),
    }))
    .filter((group) => group.items.length);

  if (!groups.length) throw new Error("AI trả về dữ liệu không hợp lệ");
  // Mẫu nào AI bỏ sót thì vẫn giữ lại để lựa chọn của người học không bị mất
  for (const item of items) {
    if (used.has(item.pattern)) continue;
    groups.push({ meaning: item.meaning, tip: "", items: [{ pattern: item.pattern, nuance: "", example: item.example }] });
  }
  return { summary: clean(data?.summary, 600), groups };
}
