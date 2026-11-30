import { words as localWords } from "./words";
import { grammars as localGrammar } from "./grammar";

export type Lang = "en" | "ja";
export type CourseId = "vocab" | "grammar" | "reading";

export type Word = {
  id: number;
  lang: Lang;
  text: string;
  reading?: string;
  meaning: string;
  vi: string;
  partOfSpeech?: string;
  example?: string;
};

export type Grammar = {
  id: number;
  lang: Lang;
  pattern: string;
  meaning: string;
  sentence: string;
  answer: string;
  wrong: string[];
  translation: string;
};

export type GrammarPoint = {
  id: number;
  lang: Lang;
  pattern: string;
  meaning: string;
  group?: string;
  groupTitle?: string;
};

export type ReadingItem = {
  id: number;
  title: string;
  body: string;
  questions: { prompt: string; choices: string[]; answer: string; explanation?: string }[];
};

export type QuizData = {
  words: Word[];
  grammar: Grammar[];
  grammarPoints: GrammarPoint[];
  readings: ReadingItem[];
};

export type Question = {
  kind: "choice" | "typing";
  label: string;
  prompt: string;
  sub?: string;
  choices: string[];
  answers: string[];
  explanation: string;
  passage?: string;
};

export type Lesson = {
  id: string;
  course: CourseId;
  title: string;
  subtitle: string;
  explanation: string;
  examples: string[];
  studyItems?: { id: number; lang: Lang; term: string; reading?: string; meaning: string; details?: string }[];
  practiceCount: number;
  questions: Question[];
  typingQuestions?: Question[];
};

export type Course = {
  id: CourseId;
  lang: Lang;
  title: string;
  description: string;
  icon: string;
  lessons: Lesson[];
};

let wordBank: Word[] = localWords;
let grammarBank: Grammar[] = localGrammar;
let grammarPointBank: GrammarPoint[] = localGrammar.map(({ id, lang, pattern, meaning }) => ({
  id,
  lang,
  pattern,
  meaning,
}));
let readingBank: ReadingItem[] = [];
let courseBank: Course[] = [];

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function chunks<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

function createChoice(
  label: string,
  prompt: string,
  correct: string,
  pool: string[],
  explanation: string,
  sub?: string,
  passage?: string,
): Question {
  const wrong = shuffle([...new Set(pool.filter((item) => item !== correct))]).slice(0, 3);
  return {
    kind: "choice",
    label,
    prompt,
    sub,
    choices: shuffle([correct, ...wrong]),
    answers: [correct],
    explanation,
    passage,
  };
}

function normalizeTyped(value: string, lang: Lang): string {
  const base = value.normalize("NFKC").trim().toLocaleLowerCase();
  return lang === "ja" ? base.replace(/\s+/g, "") : base.replace(/\s+/g, " ");
}

export function isTypedAnswerCorrect(question: Question, input: string, lang: Lang): boolean {
  const typed = normalizeTyped(input, lang);
  return typed !== "" && question.answers.some((answer) => normalizeTyped(answer, lang) === typed);
}

function typingQuestion(lang: Lang, word: Word): Question {
  const explanation = [
    `${word.text} nghĩa là “${word.vi}”.`,
    word.reading ? `Cách đọc: ${word.reading}.` : "",
    word.partOfSpeech ? `Từ loại: ${word.partOfSpeech}.` : "",
    word.example ? `Ví dụ: ${word.example}` : "",
  ].filter(Boolean).join(" ");
  return {
    kind: "typing",
    label: "Từ vựng · Gõ đáp án",
    prompt: word.vi,
    sub: lang === "en"
      ? `Gõ từ tiếng Anh · ${word.text.length} ký tự, bắt đầu bằng “${word.text[0]}”`
      : "Gõ từ tiếng Nhật bằng kanji hoặc kana",
    choices: [],
    answers: [word.text, ...(word.reading ? [word.reading] : [])],
    explanation,
  };
}

function vocabLesson(lang: Lang, items: Word[], lessonNumber: number): Lesson {
  const lessonId = `${lang}-vocab-${lessonNumber}`;
  const questions = shuffle(items).map((word) => {
    const explanation = [
      `${word.text} nghĩa là “${word.vi}”.`,
      word.reading ? `Cách đọc: ${word.reading}.` : "",
      word.partOfSpeech ? `Từ loại: ${word.partOfSpeech}.` : "",
      word.example ? `Ví dụ: ${word.example}` : "",
    ].filter(Boolean).join(" ");
    const pool = wordBank.filter((entry) => entry.lang === lang).map((entry) => entry.vi);
    return createChoice("Từ vựng · Chọn nghĩa", word.text, word.vi, pool, explanation, word.reading);
  });
  const topic = items.slice(0, 2).map((item) => item.text).join(" · ");
  const typingQuestions = shuffle(items).map((word) => typingQuestion(lang, word));
  return {
    id: lessonId,
    course: "vocab",
    title: `${lang === "en" ? "TOEIC" : "N1"} · Bài ${lessonNumber}`,
    subtitle: `${items.length} từ mới · ${topic}`,
    explanation: lang === "en"
      ? "Học từ trong ngữ cảnh sẽ dễ nhớ hơn học từng danh sách rời. Đọc từ, đoán nghĩa trước, sau đó để ý từ loại và câu ví dụ nếu có."
      : "Hãy đọc mặt chữ, tự đoán nghĩa rồi mới chọn đáp án. Với từ có cách đọc, thử đọc thành tiếng để ghi nhớ cả mặt chữ lẫn âm đọc.",
    examples: items.slice(0, 3).map((item) => `${item.text}${item.reading ? ` (${item.reading})` : ""} — ${item.vi}`),
    studyItems: items.map((item) => ({
      id: item.id,
      lang: item.lang,
      term: item.text,
      reading: item.reading,
      meaning: item.vi,
      details: [item.partOfSpeech ? `Từ loại: ${item.partOfSpeech}` : "", item.example ? `Ví dụ: ${item.example}` : ""]
        .filter(Boolean).join(" · ") || undefined,
    })),
    practiceCount: questions.length + typingQuestions.length,
    questions,
    typingQuestions,
  };
}

function grammarPointLesson(lang: Lang, items: GrammarPoint[], lessonNumber: number): Lesson {
  const groupTitle = items[0]?.groupTitle;
  const questions = items.map((point) => {
    const peerPool = grammarPointBank.filter((item) =>
      item.lang === lang && (items.some((lessonItem) => lessonItem.id === item.id) || item.group === items[0]?.group),
    );
    return createChoice(
      "Ngữ pháp · Hiểu mẫu câu",
      point.pattern,
      point.meaning,
      peerPool.map((item) => item.meaning),
      `Mẫu ${point.pattern}: ${point.meaning}${groupTitle ? ` Nhóm chủ đề: ${groupTitle}.` : ""}`,
    );
  });
  return {
    id: `${lang}-grammar-points-${lessonNumber}`,
    course: "grammar",
    title: groupTitle ? `${groupTitle} · Bài ${lessonNumber}` : `Mẫu ngữ pháp · Bài ${lessonNumber}`,
    subtitle: `${items.length} mẫu câu cần nắm`,
    explanation: groupTitle
      ? `Bài này gom các mẫu thuộc nhóm “${groupTitle}”. Đọc nghĩa từng mẫu, rồi tự đặt một câu mới để kiểm tra xem mình hiểu cách dùng chưa.`
      : "Tập trung vào quan hệ ý nghĩa của mẫu câu. Hãy đọc cả cấu trúc và nghĩa tiếng Việt, sau đó phân biệt nó với các mẫu gần nghĩa.",
    examples: items.slice(0, 3).map((item) => `${item.pattern} — ${item.meaning}`),
    practiceCount: questions.length,
    questions,
  };
}

function grammarExerciseLesson(lang: Lang, items: Grammar[], lessonNumber: number): Lesson {
  const questions = items.map((item) => createChoice(
    "Ngữ pháp · Điền vào chỗ trống",
    item.sentence,
    item.answer,
    [item.answer, ...item.wrong],
    item.translation
      ? `Đáp án là “${item.answer}”. ${item.translation}`
      : `Đáp án là “${item.answer}”. Đọc lại cả câu để kiểm tra cấu trúc.`,
  ));
  const typingQuestions = shuffle(items).map((item) => ({
    kind: "typing" as const,
    label: "Ngữ pháp · Gõ vào chỗ trống",
    prompt: item.sentence,
    sub: item.translation ? `Gõ phần còn thiếu · Nghĩa: ${item.translation}` : "Gõ phần còn thiếu trong câu",
    choices: [],
    answers: [item.answer],
    explanation: item.translation
      ? `Đáp án là “${item.answer}”. ${item.translation}`
      : `Đáp án là “${item.answer}”. Đọc lại cả câu để kiểm tra cấu trúc.`,
  }));
  return {
    id: `${lang}-grammar-exercises-${lessonNumber}`,
    course: "grammar",
    title: `Điền vào chỗ trống · Bài ${lessonNumber}`,
    subtitle: `${items.length} câu thực hành`,
    explanation: "Đọc hết câu trước khi chọn. Xác định chủ thể, thời điểm và quan hệ giữa các vế; sau đó thử từng đáp án trong câu để nghe xem câu có tự nhiên và đúng ngữ pháp không.",
    examples: items.slice(0, 3).map((item) => `${item.sentence} → ${item.answer}`),
    practiceCount: questions.length + typingQuestions.length,
    questions,
    typingQuestions,
  };
}

function readingLesson(item: ReadingItem, lessonNumber: number): Lesson {
  const questions = item.questions.map((question) => createChoice(
    "Đọc hiểu · Chọn đáp án",
    question.prompt,
    question.answer,
    question.choices,
    question.explanation ?? `Đáp án đúng là “${question.answer}”. Hãy tìm câu trong bài đọc diễn đạt lại ý này và đối chiếu từ khóa trong câu hỏi.`,
    undefined,
    item.body,
  ));
  return {
    id: `ja-reading-${item.id}`,
    course: "reading",
    title: item.title || `Đọc hiểu · Bài ${lessonNumber}`,
    subtitle: `${questions.length} câu hỏi · Đọc đoạn văn rồi luyện tập`,
    explanation: "Đọc câu hỏi trước để biết cần tìm thông tin gì. Khi đọc đoạn văn, chú ý từ khóa và cách diễn đạt tương đương; tránh chọn đáp án chỉ vì nó lặp lại một từ trong bài.",
    examples: [item.body.slice(0, 140) + (item.body.length > 140 ? "…" : "")],
    practiceCount: questions.length,
    questions,
  };
}

function rebuildCourses(): void {
  courseBank = [];
  for (const lang of ["en", "ja"] as const) {
    const seenWords = new Set<string>();
    const uniqueWords = wordBank.filter((item) => {
      if (item.lang !== lang) return false;
      const key = item.text.trim().toLocaleLowerCase();
      if (seenWords.has(key)) return false;
      seenWords.add(key);
      return true;
    });
    const vocabLessons = chunks(uniqueWords, 10)
      .map((items, index) => vocabLesson(lang, items, index + 1));

    const points = grammarPointBank.filter((item) => item.lang === lang);
    const groups = new Map<string, GrammarPoint[]>();
    for (const point of points) {
      const key = point.group || point.groupTitle || "general";
      groups.set(key, [...(groups.get(key) ?? []), point]);
    }
    const pointLessons: Lesson[] = [];
    let pointLessonNumber = 0;
    for (const groupItems of groups.values()) {
      for (const batch of chunks(groupItems, 6)) {
        pointLessonNumber++;
        pointLessons.push(grammarPointLesson(lang, batch, pointLessonNumber));
      }
    }
    const fillLessons = chunks(grammarBank.filter((item) => item.lang === lang), 6)
      .map((items, index) => grammarExerciseLesson(lang, items, index + 1));
    const grammarLessons = [...pointLessons, ...fillLessons];

    courseBank.push({
      id: "vocab",
      lang,
      title: lang === "en" ? "Từ vựng TOEIC" : "Từ vựng N1",
      description: "Học một nhóm từ ngắn, sau đó luyện chọn nghĩa.",
      icon: "📖",
      lessons: vocabLessons,
    }, {
      id: "grammar",
      lang,
      title: "Ngữ pháp",
      description: "Hiểu mẫu câu qua giải thích và bài tập điền đáp án.",
      icon: "🧩",
      lessons: grammarLessons,
    });

    if (lang === "ja" && readingBank.length) {
      courseBank.push({
        id: "reading",
        lang,
        title: "Đọc hiểu N1",
        description: "Đọc từng đoạn và luyện tìm ý chính, chi tiết quan trọng.",
        icon: "📰",
        lessons: readingBank.map((item, index) => readingLesson(item, index + 1)),
      });
    }
  }
}

export function setQuizData(data: QuizData): void {
  const localEnglishWords = localWords.filter((word) => word.lang === "en");
  const localJapaneseWords = localWords.filter((word) => word.lang === "ja");
  wordBank = [
    ...(data.words.some((word) => word.lang === "en")
      ? data.words.filter((word) => word.lang === "en")
      : localEnglishWords),
    ...(data.words.some((word) => word.lang === "ja")
      ? data.words.filter((word) => word.lang === "ja")
      : localJapaneseWords),
  ];

  const localEnglishGrammar = localGrammar.filter((item) => item.lang === "en");
  const remoteJapaneseGrammar = data.grammar.filter((item) => item.lang === "ja");
  const localJapaneseGrammar = localGrammar.filter((item) => item.lang === "ja");
  grammarBank = [
    ...localEnglishGrammar,
    ...(remoteJapaneseGrammar.length ? remoteJapaneseGrammar : localJapaneseGrammar),
  ];

  const localPoints = localGrammar.map(({ id, lang, pattern, meaning }) => ({ id, lang, pattern, meaning }))
    .filter((item) => item.lang === "ja");
  grammarPointBank = [
    ...localGrammar.map(({ id, lang, pattern, meaning }) => ({ id, lang, pattern, meaning }))
      .filter((item) => item.lang === "en"),
    ...(data.grammarPoints.some((item) => item.lang === "ja")
      ? data.grammarPoints.filter((item) => item.lang === "ja")
      : localPoints),
  ];
  readingBank = data.readings;
  rebuildCourses();
}

rebuildCourses();

export function getCourses(lang: Lang): Course[] {
  return courseBank.filter((course) => course.lang === lang && course.lessons.some((lesson) => lesson.questions.length));
}

export function getLessons(lang: Lang, courseId: CourseId): Lesson[] {
  return courseBank.find((course) => course.lang === lang && course.id === courseId)?.lessons ?? [];
}

export function getCourseChapters(lang: Lang, courseId: CourseId): Lesson[][] {
  return chunks(getLessons(lang, courseId), 10);
}

export function getChapterChallenge(lang: Lang, courseId: CourseId, chapterIndex: number): Question[] {
  return getCourseChapters(lang, courseId)[chapterIndex]
    ?.flatMap((lesson) => shuffle(lesson.questions).slice(0, 2)) ?? [];
}

export type StudyPair = { term: string; reading?: string; meaning: string };

export function getChapterPairs(lang: Lang, courseId: CourseId, chapterIndex: number): StudyPair[] {
  const seenTerms = new Set<string>();
  const seenMeanings = new Set<string>();
  const result: StudyPair[] = [];
  for (const lessonItem of getCourseChapters(lang, courseId)[chapterIndex] ?? []) {
    for (const item of lessonItem.studyItems ?? []) {
      const term = item.term.trim().toLocaleLowerCase();
      const meaning = item.meaning.trim().toLocaleLowerCase();
      if (!term || !meaning || seenTerms.has(term) || seenMeanings.has(meaning)) continue;
      seenTerms.add(term);
      seenMeanings.add(meaning);
      result.push({ term: item.term, reading: item.reading, meaning: item.meaning });
    }
  }
  return result;
}

const NOTEBOOK_KEY = "survival-quiz-notebook";

type NotebookEntry = StudyPair & { lang: Lang };

function readNotebook(): NotebookEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is NotebookEntry =>
      (item?.lang === "en" || item?.lang === "ja") && typeof item.term === "string" && typeof item.meaning === "string");
  } catch {
    return [];
  }
}

function writeNotebook(items: NotebookEntry[]): void {
  try {
    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify(items));
  } catch {
    // Bỏ qua khi trình duyệt chặn bộ nhớ cục bộ.
  }
}

export function getNotebook(lang: Lang): StudyPair[] {
  return readNotebook().filter((item) => item.lang === lang).map(({ term, reading, meaning }) => ({ term, reading, meaning }));
}

export function addToNotebook(lang: Lang, pairs: StudyPair[]): void {
  const all = readNotebook();
  const known = new Set(all.filter((item) => item.lang === lang).map((item) => item.term));
  const added = pairs.filter((pair) => !known.has(pair.term)).map((pair) => ({ ...pair, lang }));
  if (added.length) writeNotebook([...all, ...added]);
}

export function removeFromNotebook(lang: Lang, terms: string[]): void {
  const drop = new Set(terms);
  writeNotebook(readNotebook().filter((item) => item.lang !== lang || !drop.has(item.term)));
}

const CUSTOM_WORDS_KEY = "survival-quiz-custom-words";

export type CustomWordInput = {
  lang: Lang;
  text: string;
  reading?: string;
  vi: string;
  partOfSpeech?: string;
  example?: string;
};

function readCustomWords(): Word[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CUSTOM_WORDS_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is Word =>
      typeof item?.id === "number" && (item.lang === "en" || item.lang === "ja")
      && typeof item.text === "string" && typeof item.vi === "string");
  } catch {
    return [];
  }
}

function writeCustomWords(items: Word[]): boolean {
  try {
    localStorage.setItem(CUSTOM_WORDS_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function getCustomWords(lang: Lang): Word[] {
  return readCustomWords().filter((word) => word.lang === lang);
}

export function addCustomWord(input: CustomWordInput): { ok: true } | { ok: false; error: string } {
  const text = input.text.trim();
  const vi = input.vi.trim();
  if (!text || !vi) return { ok: false, error: "Hãy nhập cả từ và nghĩa tiếng Việt." };
  const all = readCustomWords();
  const key = text.toLocaleLowerCase();
  if (all.some((word) => word.lang === input.lang && word.text.toLocaleLowerCase() === key)) {
    return { ok: false, error: `Từ “${text}” đã có trong danh sách của bạn.` };
  }
  const word: Word = {
    id: Date.now(),
    lang: input.lang,
    text,
    reading: input.reading?.trim() || undefined,
    meaning: "",
    vi,
    partOfSpeech: input.partOfSpeech?.trim() || undefined,
    example: input.example?.trim() || undefined,
  };
  if (!writeCustomWords([...all, word])) {
    return { ok: false, error: "Không lưu được: trình duyệt đang tắt bộ nhớ cục bộ." };
  }
  return { ok: true };
}

export function removeCustomWord(id: number): void {
  writeCustomWords(readCustomWords().filter((word) => word.id !== id));
}

export function buildCustomLesson(lang: Lang): Lesson | undefined {
  const items = getCustomWords(lang);
  if (!items.length) return undefined;
  const picked = shuffle(items).slice(0, 10);
  const base = vocabLesson(lang, picked, 0);
  return {
    ...base,
    id: `${lang}-custom-practice`,
    title: "Từ của tôi",
    subtitle: `${picked.length} từ do bạn thêm vào`,
    explanation: "Đây là những từ bạn tự thêm. Mỗi lượt luyện sẽ gồm 10 từ (khi danh sách đủ), có cả phần chọn nghĩa và gõ đáp án.",
  };
}

export function getLesson(lessonId: string): Lesson | undefined {
  return courseBank.flatMap((course) => course.lessons).find((lesson) => lesson.id === lessonId);
}

export function updateWordStudyFields(input: { id: number; lang: Lang; vi: string; reading?: string }): void {
  const nextVi = input.vi.trim();
  const nextReading = input.reading?.trim() || undefined;
  wordBank = wordBank.map((word) => {
    if (word.id !== input.id || word.lang !== input.lang) return word;
    if (input.lang === "ja") {
      return { ...word, vi: nextVi, meaning: nextVi, reading: nextReading };
    }
    return { ...word, vi: nextVi };
  });
  rebuildCourses();
}
