import { words } from "./words";
import { grammars } from "./grammar";

// Mới: cặp ngôn ngữ đang học
export type Lang = "en" | "ja";
export type Mode = "vocab" | "grammar";

export type Question = {
  kind: "choice" | "typing";
  label: string;
  prompt: string;
  sub?: string;
  choices: string[];
  answers: string[];
};

function shuffle<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}


// ----- Từ vựng 1: thấy từ, chọn nghĩa tiếng Việt -----
function vocabChoice(lang: Lang): Question {
  // Chỉ lấy từ của ngôn ngữ đang học
  const pool = words.filter((w) => w.lang === lang);
  const w = pick(pool);
  const wrong = shuffle(pool.filter((x) => x.id !== w.id))
    .slice(0, 3)
    .map((x) => x.vi); // đáp án sai cũng là tiếng Việt

  return {
    kind: "choice",
    label: "Từ vựng · Chọn nghĩa",
    prompt: w.text,
    sub: w.reading,
    choices: shuffle([w.vi, ...wrong]),
    answers: [w.vi],
  };
}

// ----- Từ vựng 2: thấy nghĩa tiếng Việt, gõ từ -----
function vocabTyping(lang: Lang): Question {
  const w = pick(words.filter((x) => x.lang === lang));
  return {
    kind: "typing",
    label:
      lang === "en"
        ? "Từ vựng · Gõ từ tiếng Anh"
        : "Từ vựng · Gõ từ tiếng Nhật (chữ Hán hoặc hiragana)",
    prompt: w.vi,
    choices: [],
    answers: w.reading ? [w.text, w.reading] : [w.text],
  };
}

// ----- Ngữ pháp 1: chọn nghĩa -----
function grammarMeaning(lang: Lang): Question {
  const pool = grammars.filter((g) => g.lang === lang);
  const g = pick(pool);
  const wrong = shuffle(pool.filter((x) => x.id !== g.id))
    .slice(0, 3)
    .map((x) => x.meaning);

  return {
    kind: "choice",
    label: "Ngữ pháp · Chọn nghĩa",
    prompt: g.pattern,
    choices: shuffle([g.meaning, ...wrong]),
    answers: [g.meaning],
  };
}

// ----- Ngữ pháp 2: điền vào chỗ trống -----
function grammarFill(lang: Lang): Question {
  const g = pick(grammars.filter((x) => x.lang === lang));
  return {
    kind: "choice",
    label: "Ngữ pháp · Điền vào chỗ trống",
    prompt: g.sentence,
    sub: g.translation,
    choices: shuffle([g.answer, ...g.wrong]),
    answers: [g.answer],
  };
}

// Hàm chính: bây giờ nhận thêm tham số lang
export function createQuestion(mode: Mode, lang: Lang): Question {
  if (mode === "vocab") {
    return Math.random() < 0.5 ? vocabChoice(lang) : vocabTyping(lang);
  }
  return Math.random() < 0.5 ? grammarMeaning(lang) : grammarFill(lang);
}