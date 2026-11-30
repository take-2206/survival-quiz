import type { Grammar, GrammarPoint, Lang, QuizData, ReadingItem, Word } from "./quiz";

const projectUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

async function readTable<T>(table: string): Promise<T[]> {
  if (!projectUrl || !publishableKey) {
    throw new Error("Thiếu cấu hình Supabase trong file .env.local.");
  }

  const url = new URL(`${projectUrl}/rest/v1/${table}`);
  url.searchParams.set("select", "*");
  url.searchParams.set("order", "sort_order.asc");
  url.searchParams.set("limit", "1000");

  const response = await fetch(url, {
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${publishableKey}`,
    },
  });
  if (!response.ok) {
    throw new Error(`Không đọc được bảng ${table} (${response.status}).`);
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
type N1GrammarRow = {
  id: number;
  s: string;
  opts: string[] | string;
  a: number | string;
  note: string | null;
};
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

function optionalText(value: string | null | undefined): string | undefined {
  if (!value || value === "None") return undefined;
  return value;
}

function parseOptions(value: string[] | string): string[] {
  if (Array.isArray(value)) return value.map(String);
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
    readTable<N1GrammarRow>("n1_grammar"),
    readTable<N1GrammarPointRow>("n1_grammar_points"),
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

  const grammar: Grammar[] = n1Grammar.map((row) => {
    const choices = parseOptions(row.opts);
    const answerIndex = Number(row.a);
    return {
      id: row.id,
      lang: "ja",
      pattern: row.s,
      meaning: optionalText(row.note) ?? "",
      sentence: row.s,
      answer: choices[answerIndex] ?? choices[0] ?? "",
      wrong: choices.filter((_, index) => index !== answerIndex),
      translation: optionalText(row.note) ?? "",
    };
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
