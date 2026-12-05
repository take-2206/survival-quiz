import type { GrammarComparison, Lang } from "./quiz";

export type CompareInput = { pattern: string; meaning: string; example?: string };

// Gọi AI so sánh các mẫu ngữ pháp đã chọn. Nếu chat.ts của bạn dùng base URL khác
// (ví dụ biến VITE_API_BASE) thì đổi đường dẫn bên dưới cho giống.
export async function requestGrammarComparison(lang: Lang, items: CompareInput[]): Promise<GrammarComparison> {
  const response = await fetch("/api/compare-grammar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lang, items }),
  });
  const data = (await response.json().catch(() => ({}))) as { comparison?: GrammarComparison; error?: string };
  if (!response.ok || !data.comparison) throw new Error(data.error || "Không phân tích được, hãy thử lại sau.");
  return data.comparison;
}
