import type { Grammar, GrammarPoint, Lang, QuizData, ReadingItem, Word } from "./quiz";

const projectUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

async function readTable<T>(table: string): Promise<T[]> {
  if (!projectUrl || !publishableKey) {
    throw new Error("Thiếu cấu hình Supabase trong file .env.local.");
  }

  const request = (withOrder: boolean) => {
    const url = new URL(`${projectUrl}/rest/v1/${table}`);
    url.searchParams.set("select", "*");
    if (withOrder) url.searchParams.set("order", "sort_order.asc");
    url.searchParams.set("limit", "1000");
    return fetch(url, {
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${publishableKey}`,
      },
    });
  };

  let response = await request(true);
  // Bảng không có cột sort_order sẽ trả 400: thử lại không sắp xếp
  if (response.status === 400) response = await request(false);
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 200);
    throw new Error(`Không đọc được bảng ${table} (${response.status}). ${detail}`.trim());
  }
  return (await response.json()) as T[];
}

type N1VocabRow = { id: number; w: string; r: string | null; m: string };
type ToeicVocabRow = {
  id: number;
  w: string;
  p: string | null;
  vi: string;
  ja: string | null;
  ex: string | null;
};
// Các cột có thể thiếu hoặc đặt tên khác tùy bảng, nên để tất cả là tùy chọn
type N1GrammarRow = {
  id: number;
  s?: string | null;
  sentence?: string | null;
  opts?: string[] | string | null;
  options?: string[] | string | null;
  a?: number | string | null;
  answer?: number | string | null;
  note?: string | null;
};

// Bảng ngữ pháp lỗi thì chỉ bỏ qua bảng đó, không làm mất từ vựng / đọc hiểu
async function readOptionalTable<T>(table: string): Promise<T[]> {
  try {
    return await readTable<T>(table);
  } catch (error) {
    console.warn(`[supabase] Bỏ qua bảng ${table}:`, error);
    return [];
  }
}
type N1GrammarPointRow = {
  id: number;
  pat: string;
  mean: string;
  grp: string | null;
  grp_title: string | null;
};
type N1ReadingRow = {
  id: number;
  title: string;
  body: string;
  qs: ReadingItem["questions"] | string;
};

export type GameVocabItem = {
  id: number;
  lang: Lang;
  vietnamese: string;
  answer: string;
  alternatives: string[];
  reading?: string;
};

function optionalText(value: string | null | undefined): string | undefined {
  if (!value || value === "None") return undefined;
  return value;
}

function sanitizeCell(value: string | null | undefined): string {
  return String(value ?? "").trim();
}

function isValidCell(value: string | null | undefined): boolean {
  return sanitizeCell(value).length > 0;
}

function pickRandomUnique<T>(items: T[], count: number): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
}

function parseOptions(value: string[] | string | null | undefined): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // The column currently stores a Python-style list, e.g. ['a', 'b'].
  }
  return [...value.matchAll(/'((?:\\.|[^'])*)'|"((?:\\.|[^"])*)"/g)].map(
    (match) => (match[1] ?? match[2]).replace(/\\(['"\\])/g, "$1"),
  );
}

// Safely reads the Python-style list/dict text currently used by n1_reading.qs.
function parseLiteral(source: string): unknown {
  let index = 0;
  const skipSpace = () => {
    while (/\s/.test(source[index] ?? "")) index++;
  };

  const parseString = (): string => {
    const quote = source[index++];
    let result = "";
    while (index < source.length) {
      const char = source[index++];
      if (char === quote) return result;
      if (char === "\\" && index < source.length) {
        const escaped = source[index++];
        result += ({ n: "\n", r: "\r", t: "\t" } as Record<string, string>)[escaped] ?? escaped;
      } else {
        result += char;
      }
    }
    throw new Error("Chuỗi trong dữ liệu bài đọc chưa đóng.");
  };

  const parseValue = (): unknown => {
    skipSpace();
    const char = source[index];
    if (char === "'" || char === '"') return parseString();
    if (char === "[") {
      index++;
      const items: unknown[] = [];
      skipSpace();
      while (source[index] !== "]") {
        items.push(parseValue());
        skipSpace();
        if (source[index] === ",") index++;
        else if (source[index] !== "]") throw new Error("Danh sách bài đọc không hợp lệ.");
        skipSpace();
      }
      index++;
      return items;
    }
    if (char === "{") {
      index++;
      const object: Record<string, unknown> = {};
      skipSpace();
      while (source[index] !== "}") {
        const key = parseValue();
        skipSpace();
        if (source[index++] !== ":") throw new Error("Đối tượng bài đọc không hợp lệ.");
        object[String(key)] = parseValue();
        skipSpace();
        if (source[index] === ",") index++;
        else if (source[index] !== "}") throw new Error("Đối tượng bài đọc không hợp lệ.");
        skipSpace();
      }
      index++;
      return object;
    }
    const token = source.slice(index).match(/^(?:-?\d+(?:\.\d+)?|True|False|None)/)?.[0];
    if (!token) throw new Error("Định dạng câu hỏi đọc hiểu không được hỗ trợ.");
    index += token.length;
    if (token === "True") return true;
    if (token === "False") return false;
    if (token === "None") return null;
    return Number(token);
  };

  const result = parseValue();
  skipSpace();
  if (index !== source.length) throw new Error("Dữ liệu đọc hiểu còn phần không hợp lệ.");
  return result;
}

function parseReadingQuestions(value: N1ReadingRow["qs"]): ReadingItem["questions"] {
  const parsed = typeof value === "string" ? parseLiteral(value) : value;
  if (!Array.isArray(parsed)) throw new Error("Cột qs trong n1_reading không phải danh sách.");

  return parsed.map((item) => {
    const row = item as { q?: unknown; opts?: unknown; a?: unknown; reason?: unknown; vocab?: unknown };
    if (typeof row.q !== "string" || !Array.isArray(row.opts)) {
      throw new Error("Câu hỏi trong n1_reading thiếu q hoặc opts.");
    }
    const answerIndex = Number(row.a);
    const choices = row.opts.map(String);
    if (!Number.isInteger(answerIndex) || !choices[answerIndex]) {
      throw new Error("Chỉ số đáp án trong n1_reading không hợp lệ.");
    }
    const reason = typeof row.reason === "string" ? row.reason : "";
    const vocabulary = Array.isArray(row.vocab)
      ? row.vocab.map((entry) => {
          const word = entry as { w?: unknown; r?: unknown; m?: unknown };
          return typeof word.w === "string" && typeof word.m === "string"
            ? `${word.w}${typeof word.r === "string" && word.r !== "None" ? ` (${word.r})` : ""}: ${word.m}`
            : "";
        }).filter(Boolean)
      : [];
    const explanation = [reason, vocabulary.length ? `Từ vựng: ${vocabulary.join("; ")}.` : ""]
      .filter(Boolean).join(" ");
    return { prompt: row.q, choices, answer: choices[answerIndex], explanation };
  });
}

export async function loadQuizData(): Promise<QuizData> {
  const [n1Vocab, toeicVocab, n1Grammar, grammarPointRows, readingRows] = await Promise.all([
    readTable<N1VocabRow>("n1_vocab"),
    readTable<ToeicVocabRow>("toeic_vocab"),
    readOptionalTable<N1GrammarRow>("n1_grammar"),
    readOptionalTable<N1GrammarPointRow>("n1_grammar_points"),
    readTable<N1ReadingRow>("n1_reading"),
  ]);

  const words: Word[] = [
    ...toeicVocab.map((row) => ({
      id: row.id,
      lang: "en" as const,
      text: row.w,
      meaning: row.ja ?? "",
      vi: row.vi,
      partOfSpeech: optionalText(row.p),
      example: optionalText(row.ex),
    })),
    ...n1Vocab.map((row) => ({
      id: row.id,
      lang: "ja" as const,
      text: row.w,
      reading: optionalText(row.r),
      meaning: row.m,
      vi: row.m,
    })),
  ];

  const grammar: Grammar[] = n1Grammar.flatMap((row) => {
    const sentence = sanitizeCell(row.s ?? row.sentence);
    if (!sentence) return [];
    const choices = parseOptions(row.opts ?? row.options);
    const rawAnswer = row.a ?? row.answer;
    const answerIndex = Number(rawAnswer);
    // Cột đáp án có thể là chỉ số (0,1,2...) hoặc chính chữ đáp án
    const answer = Number.isInteger(answerIndex) && choices[answerIndex]
      ? choices[answerIndex]
      : typeof rawAnswer === "string" && rawAnswer.trim() && Number.isNaN(answerIndex)
        ? rawAnswer.trim()
        : choices[0] ?? "";
    return [{
      id: row.id,
      lang: "ja" as const,
      pattern: sentence,
      meaning: optionalText(row.note) ?? "",
      sentence,
      answer,
      wrong: choices.filter((choice) => choice !== answer),
      translation: optionalText(row.note) ?? "",
    }];
  });

  const grammarPoints: GrammarPoint[] = grammarPointRows.map((row) => ({
    id: row.id,
    lang: "ja",
    pattern: row.pat,
    meaning: row.mean,
    group: optionalText(row.grp),
    groupTitle: optionalText(row.grp_title),
  }));

  const readings: ReadingItem[] = readingRows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    questions: parseReadingQuestions(row.qs),
  }));

  return { words, grammar, grammarPoints, readings };
}

export async function fetchGameVocabularyRound(
  lang: Lang,
  count = 10,
): Promise<GameVocabItem[]> {
  if (!projectUrl || !publishableKey) {
    throw new Error("Thiếu cấu hình Supabase trong file .env.local.");
  }

  const limit = Math.max(50, count * 8);
  const table = lang === "en" ? "toeic_vocab" : "n1_vocab";
  const select = lang === "en" ? "id,w,vi" : "id,w,r,m";
  const url = new URL(`${projectUrl}/rest/v1/${table}`);
  url.searchParams.set("select", select);
  url.searchParams.set("limit", String(limit));
  if (lang === "en") {
    url.searchParams.set("w", "not.is.null");
    url.searchParams.set("vi", "not.is.null");
  } else {
    url.searchParams.set("w", "not.is.null");
    url.searchParams.set("m", "not.is.null");
  }

  const response = await fetch(url, {
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${publishableKey}`,
    },
  });
  if (!response.ok) {
    throw new Error(`Không lấy được dữ liệu từ ${table} (${response.status}).`);
  }

  if (lang === "en") {
    const rows = (await response.json()) as Array<Pick<ToeicVocabRow, "id" | "w" | "vi">>;
    const filtered = rows
      .filter((row) => isValidCell(row.w) && isValidCell(row.vi))
      .map((row) => {
        const answer = sanitizeCell(row.w);
        const vietnamese = sanitizeCell(row.vi);
        return {
          id: row.id,
          lang: "en" as const,
          vietnamese,
          answer,
          alternatives: [answer],
        };
      });
    const unique = new Map<string, GameVocabItem>();
    for (const item of filtered) {
      const key = `${item.answer.toLocaleLowerCase()}__${item.vietnamese.toLocaleLowerCase()}`;
      if (!unique.has(key)) unique.set(key, item);
    }
    return pickRandomUnique([...unique.values()], count);
  }

  const rows = (await response.json()) as Array<Pick<N1VocabRow, "id" | "w" | "r" | "m">>;
  const filtered = rows
    .filter((row) => isValidCell(row.w) && isValidCell(row.m))
    .map((row) => {
      const answer = sanitizeCell(row.w);
      const reading = sanitizeCell(row.r);
      const vietnamese = sanitizeCell(row.m);
      const alternatives = reading && reading !== answer ? [answer, reading] : [answer];
      return {
        id: row.id,
        lang: "ja" as const,
        vietnamese,
        answer,
        alternatives,
        reading: reading || undefined,
      };
    });
  const unique = new Map<string, GameVocabItem>();
  for (const item of filtered) {
    const key = `${item.answer.toLocaleLowerCase()}__${item.vietnamese.toLocaleLowerCase()}`;
    if (!unique.has(key)) unique.set(key, item);
  }
  return pickRandomUnique([...unique.values()], count);
}

export async function saveWordStudyEdits(input: {
  id: number;
  lang: Lang;
  vi: string;
  reading?: string;
}): Promise<void> {
  if (!projectUrl || !publishableKey) {
    throw new Error("Chưa cấu hình Supabase nên chưa thể lưu chỉnh sửa.");
  }

  const table = input.lang === "ja" ? "n1_vocab" : "toeic_vocab";
  const url = new URL(`${projectUrl}/rest/v1/${table}`);
  url.searchParams.set("id", `eq.${input.id}`);

  const body = input.lang === "ja"
    ? { m: input.vi.trim(), r: input.reading?.trim() || null }
    : { vi: input.vi.trim() };

  const response = await fetch(url, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=minimal",
      apikey: publishableKey,
      Authorization: `Bearer ${publishableKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Không lưu được chỉnh sửa lên Supabase (${response.status}).`);
  }
}

export function getSupabaseConfigStatus(): boolean {
  return Boolean(projectUrl && publishableKey);
}