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
  // Tùy chọn: dùng khi dữ liệu từ Supabase đã có sẵn ví dụ
  sentence?: string;
  translation?: string;
  answer?: string;
  wrong?: string[];
};

// Một mẫu ngữ pháp hiển thị trong phần "học" của bài
export type GrammarStudyItem = {
  id: number;
  lang: Lang;
  pattern: string;
  meaning: string;
  example: string; // câu ví dụ đầy đủ (đã điền đáp án)
  highlight?: string; // phần được tô sáng trong câu ví dụ
  translation?: string;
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
  kind: "choice" | "typing" | "copy";
  label: string;
  prompt: string;
  sub?: string;
  choices: string[];
  answers: string[];
  explanation: string;
  passage?: string;
  notePattern?: string; // mẫu ngữ pháp liên quan, để hiện ghi chú của người học
};

export type Lesson = {
  id: string;
  course: CourseId;
  title: string;
  subtitle: string;
  explanation: string;
  examples: string[];
  studyItems?: { id: number; lang: Lang; term: string; reading?: string; meaning: string; details?: string; partOfSpeech?: string; example?: string }[];
  grammarItems?: GrammarStudyItem[];
  practiceCount: number;
  questions: Question[];
  copyQuestions?: Question[]; // bước 1: chép lại từ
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

const GRAMMAR_PER_LESSON = 5;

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

function wordExplanation(word: Word): string {
  return [
    `${word.text} nghĩa là “${word.vi}”.`,
    word.reading ? `Cách đọc: ${word.reading}.` : "",
    word.partOfSpeech ? `Từ loại: ${word.partOfSpeech}.` : "",
    word.example ? `Ví dụ: ${word.example}` : "",
  ].filter(Boolean).join(" ");
}

// Bước 1 — hiện từ + nghĩa, người học chép lại đúng từ đó
function copyQuestion(word: Word): Question {
  return {
    kind: "copy",
    label: "Bước 1 · Chép lại từ để ghi nhớ",
    prompt: word.text,
    sub: [word.reading, word.partOfSpeech, word.vi].filter(Boolean).join(" · "),
    choices: [],
    answers: [word.text],
    explanation: wordExplanation(word),
  };
}

// Bước 2 — chọn đáp án; xen kẽ "chọn nghĩa" và "chọn từ"
function choiceQuestion(lang: Lang, word: Word, pickWord: boolean): Question {
  const sameLang = wordBank.filter((entry) => entry.lang === lang);
  const explanation = wordExplanation(word);
  if (pickWord) {
    return createChoice(
      "Bước 2 · Chọn từ đúng",
      word.vi,
      word.text,
      sameLang.map((entry) => entry.text),
      explanation,
    );
  }
  return createChoice(
    "Bước 2 · Chọn nghĩa đúng",
    word.text,
    word.vi,
    sameLang.map((entry) => entry.vi),
    explanation,
    word.reading,
  );
}

// Bước 3 — hiện nghĩa tiếng Việt, người học gõ lại từ vựng
function typingQuestion(lang: Lang, word: Word): Question {
  return {
    kind: "typing",
    label: "Bước 3 · Gõ từ vựng theo nghĩa",
    prompt: word.vi,
    sub: lang === "en"
      ? `Gõ từ tiếng Anh · ${word.text.length} ký tự, bắt đầu bằng “${word.text[0]}”`
      : "Gõ từ tiếng Nhật bằng kanji hoặc kana",
    choices: [],
    answers: [word.text, ...(word.reading ? [word.reading] : [])],
    explanation: wordExplanation(word),
  };
}

function vocabLesson(lang: Lang, items: Word[], lessonNumber: number): Lesson {
  const lessonId = `${lang}-vocab-${lessonNumber}`;
  const copyQuestions = shuffle(items).map((word) => copyQuestion(word));
  const questions = shuffle(items).map((word, index) => choiceQuestion(lang, word, index % 2 === 1));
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
      partOfSpeech: item.partOfSpeech,
      example: item.example,
    })),
    practiceCount: copyQuestions.length + questions.length + typingQuestions.length,
    questions,
    copyQuestions,
    typingQuestions,
  };
}

/* ------------------------------------------------------------------ */
/* Ngữ pháp: mỗi bài 5 mẫu câu — xem trước → học từng mẫu → luyện tập  */
/* ------------------------------------------------------------------ */

const PARTICLE_START = /^[をにとのがはで]/;

// Nhận các kiểu chỗ trống: ___ / ＿＿ / （　） / ( )
const BLANK = /[_＿]{2,}|[（(][\s　]*[）)]/;

// Ghép mẫu câu với một dòng bài tập: trùng pattern, hoặc câu (đã điền đáp án) chứa mẫu câu
function findGrammarRow(point: GrammarPoint): Grammar | undefined {
  const rows = grammarBank.filter((g) => g.lang === point.lang);
  const exact = rows.find((g) => g.pattern === point.pattern);
  if (exact) return exact;
  for (const core of coreCandidates(point.pattern)) {
    const hit = rows.find((g) => g.sentence.replace(BLANK, g.answer || "").includes(core));
    if (hit) return hit;
  }
  return undefined;
}

// "～ ( が ) ゆえ ( に )" / "〜を余儀なくされる / 〜を余儀なくさせる" -> các dạng thuần
function patternAlternatives(pattern: string): string[] {
  return pattern
    .split(/\s*\/\s*/)
    .map((part) => part
      .replace(/[～〜~]/g, "")
      .replace(/[（(]\s*\d+\s*[）)]/g, "")
      .replace(/\s+/g, "")
      .trim())
    .filter(Boolean);
}

// Các cách mẫu câu có thể xuất hiện trong câu ví dụ, dài trước ngắn sau
function coreCandidates(pattern: string): string[] {
  const out = new Set<string>();
  for (const alt of patternAlternatives(pattern)) {
    const withOptional = alt.replace(/[（(]([^）)]*)[）)]/g, "$1");
    const withoutOptional = alt.replace(/[（(][^）)]*[）)]/g, "");
    for (const base of [withOptional, withoutOptional]) {
      const forms = [base];
      const bare = base.replace(PARTICLE_START, "");
      if (bare !== base) forms.push(bare);
      for (const form of forms) {
        out.add(form);
        if (form.length > 3) out.add(form.slice(0, -1)); // 余儀なくされる -> 余儀なくされ
      }
    }
  }
  return [...out].filter((item) => item.length >= 2).sort((a, b) => b.length - a.length);
}

function displayCore(pattern: string): string {
  const alt = patternAlternatives(pattern)[0] ?? pattern;
  return alt.replace(/[（(]([^）)]*)[）)]/g, "$1");
}

function buildBlank(item: { pattern: string; sentence: string }):
  { text: string; answers: string[]; core: string } | undefined {
  if (!item.sentence) return undefined;
  for (const core of coreCandidates(item.pattern)) {
    const index = item.sentence.indexOf(core);
    if (index < 0) continue;
    const bare = core.replace(PARTICLE_START, "");
    return {
      text: item.sentence.slice(0, index) + "___" + item.sentence.slice(index + core.length),
      answers: [core, ...(bare !== core && bare.length >= 2 ? [bare] : [])],
      core,
    };
  }
  return undefined;
}

type ResolvedGrammar = GrammarStudyItem & { sentence: string; answer?: string; wrong: string[] };

function resolveGrammar(point: GrammarPoint): ResolvedGrammar {
  const full = findGrammarRow(point);
  const sentence = full?.sentence || point.sentence || "";
  const answer = full?.answer || point.answer || undefined;
  const wrong = full?.wrong?.length ? full.wrong : point.wrong ?? [];
  const translation = full?.translation || point.translation || undefined;

  let example = sentence;
  let highlight: string | undefined;
  if (answer && BLANK.test(sentence)) {
    example = sentence.replace(BLANK, answer);
    highlight = answer;
  } else {
    highlight = buildBlank({ pattern: point.pattern, sentence })?.core;
  }
  return {
    id: point.id,
    lang: point.lang,
    pattern: point.pattern,
    meaning: point.meaning,
    sentence,
    example,
    highlight,
    translation,
    answer,
    wrong,
  };
}

function grammarLesson(lang: Lang, points: GrammarPoint[], lessonNumber: number): Lesson {
  const items = points.map(resolveGrammar);
  const groupTitle = points[0]?.groupTitle;
  const bank = grammarPointBank.filter((item) => item.lang === lang);
  const meaningPool = bank.map((item) => item.meaning);
  const patternPool = bank.map((item) => item.pattern);
  const blankPool = bank.map((item) => displayCore(item.pattern));

  const choiceQuestions: Question[] = [];
  const typingQuestions: Question[] = [];

  for (const item of items) {
    const choiceStart = choiceQuestions.length;
    const typingStart = typingQuestions.length;
    const explanation = `Mẫu ${item.pattern}: ${item.meaning}.`
      + (item.translation ? ` Nghĩa câu ví dụ: ${item.translation}` : "");

    // 1) Chọn nghĩa của mẫu câu
    choiceQuestions.push(createChoice("Ngữ pháp · Chọn nghĩa", item.pattern, item.meaning, meaningPool, explanation));
    // 2) Chọn mẫu câu đúng theo nghĩa
    choiceQuestions.push(createChoice("Ngữ pháp · Chọn mẫu câu", item.meaning, item.pattern, patternPool, explanation));

    // 3) Điền vào chỗ trống (chọn + gõ)
    if (item.answer && BLANK.test(item.sentence)) {
      const sub = item.translation ? `Nghĩa: ${item.translation}` : undefined;
      choiceQuestions.push(createChoice(
        "Ngữ pháp · Điền vào chỗ trống",
        item.sentence,
        item.answer,
        [item.answer, ...item.wrong],
        explanation,
        sub,
      ));
      typingQuestions.push({
        kind: "typing",
        label: "Ngữ pháp · Gõ vào chỗ trống",
        prompt: item.sentence,
        sub: sub ? `Gõ phần còn thiếu · ${sub}` : "Gõ phần còn thiếu trong câu",
        choices: [],
        answers: [item.answer],
        explanation,
      });
    } else {
      const blank = buildBlank(item);
      if (blank) {
        const distractors = blankPool.filter(
          (c) => c !== blank.core && !c.includes(blank.core) && !blank.core.includes(c),
        );
        choiceQuestions.push(createChoice(
          "Ngữ pháp · Điền vào chỗ trống",
          blank.text,
          blank.core,
          distractors,
          explanation,
          `Nghĩa: ${item.meaning}`,
        ));
        typingQuestions.push({
          kind: "typing",
          label: "Ngữ pháp · Gõ vào chỗ trống",
          prompt: blank.text,
          sub: `Gõ phần còn thiếu · Nghĩa: ${item.meaning}`,
          choices: [],
          answers: blank.answers,
          explanation,
        });
      }
    }
    for (const question of [...choiceQuestions.slice(choiceStart), ...typingQuestions.slice(typingStart)]) {
      question.notePattern = item.pattern;
    }
  }

  const questions = shuffle(choiceQuestions);
  const typing = shuffle(typingQuestions);
  return {
    id: `${lang}-grammar-${lessonNumber}`,
    course: "grammar",
    title: groupTitle ? `${groupTitle} · Bài ${lessonNumber}` : `Ngữ pháp · Bài ${lessonNumber}`,
    subtitle: `${items.length} ngữ pháp · ${items.slice(0, 2).map((i) => displayCore(i.pattern)).join(" · ")}`,
    explanation: `Mỗi bài gồm tối đa ${GRAMMAR_PER_LESSON} ngữ pháp. Xem trước danh sách, đọc cách dùng và ví dụ của từng mẫu, rồi luyện chọn nghĩa, điền vào chỗ trống và gõ đáp án.`,
    examples: items.slice(0, 3).map((item) => `${item.pattern} — ${item.meaning}`),
    grammarItems: items,
    practiceCount: questions.length + typing.length,
    questions,
    typingQuestions: typing,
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
    const grammarLessons: Lesson[] = [];
    let grammarLessonNumber = 0;
    for (const groupItems of groups.values()) {
      for (const batch of chunks(groupItems, GRAMMAR_PER_LESSON)) {
        grammarLessonNumber++;
        grammarLessons.push(grammarLesson(lang, batch, grammarLessonNumber));
      }
    }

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
      description: "Mỗi bài 5 ngữ pháp: xem trước, học cách dùng rồi luyện tập.",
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
    ...remoteJapaneseGrammar,
    ...localJapaneseGrammar, // dự phòng: câu ví dụ trong grammar.ts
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

// ===== THAY THẾ toàn bộ đoạn từ `const GRAMMAR_NOTES_KEY = ...` đến hết hàm `getGrammarNotes` trong quiz.ts =====

const GRAMMAR_NOTES_KEY = "survival-quiz-grammar-notes"; // bản cũ: 1 ghi chú / 1 mẫu câu (chỉ còn đọc để chuyển đổi)
const GRAMMAR_NOTES_V2_KEY = "survival-quiz-grammar-notes-v2";

export type GrammarComparisonItem = { pattern: string; nuance: string; example: string };
export type GrammarComparisonGroup = { meaning: string; tip: string; items: GrammarComparisonItem[] };
export type GrammarComparison = { summary: string; groups: GrammarComparisonGroup[] };

// Một ghi chú gắn với NHIỀU mẫu ngữ pháp; comparison là kết quả AI (nếu người học đã bấm so sánh và lưu)
export type GrammarNote = {
  id: string;
  lang: Lang;
  patterns: string[];
  text: string;
  comparison?: GrammarComparison;
  updatedAt: number;
};
export type GrammarNoteView = GrammarNote & { meanings: string[] };

function isComparison(value: unknown): value is GrammarComparison {
  const c = value as Partial<GrammarComparison> | null;
  return !!c && typeof c.summary === "string" && Array.isArray(c.groups)
    && c.groups.every((g) => !!g && typeof g.meaning === "string" && typeof g.tip === "string" && Array.isArray(g.items)
      && g.items.every((i) => !!i && typeof i.pattern === "string" && typeof i.nuance === "string" && typeof i.example === "string"));
}

// Chuyển ghi chú bản cũ (khóa `lang:pattern`) sang dạng mới, không làm mất dữ liệu
function readLegacyGrammarNotes(): GrammarNote[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(GRAMMAR_NOTES_KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
    const result: GrammarNote[] = [];
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const entry = value as { text?: unknown; updatedAt?: unknown } | null;
      const sep = key.indexOf(":");
      const langPart = key.slice(0, sep);
      if (sep < 0 || (langPart !== "en" && langPart !== "ja")) continue;
      if (typeof entry?.text !== "string" || !entry.text.trim()) continue;
      result.push({
        id: `legacy-${key}`,
        lang: langPart,
        patterns: [key.slice(sep + 1)],
        text: entry.text,
        updatedAt: Number(entry.updatedAt) || 0,
      });
    }
    return result;
  } catch {
    return [];
  }
}

function readGrammarNotes(): GrammarNote[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(GRAMMAR_NOTES_V2_KEY);
  } catch {
    return [];
  }
  if (raw === null) return readLegacyGrammarNotes();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: GrammarNote[] = [];
    for (const item of parsed as Partial<GrammarNote>[]) {
      if (typeof item?.id !== "string" || (item.lang !== "en" && item.lang !== "ja")) continue;
      if (!Array.isArray(item.patterns) || !item.patterns.length || !item.patterns.every((p) => typeof p === "string")) continue;
      result.push({
        id: item.id,
        lang: item.lang,
        patterns: item.patterns,
        text: typeof item.text === "string" ? item.text : "",
        comparison: isComparison(item.comparison) ? item.comparison : undefined,
        updatedAt: Number(item.updatedAt) || 0,
      });
    }
    return result;
  } catch {
    return [];
  }
}

function writeGrammarNotes(items: GrammarNote[]): boolean {
  try {
    localStorage.setItem(GRAMMAR_NOTES_V2_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

function newNoteId(): string {
  return `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function isSingleNoteOf(note: GrammarNote, lang: Lang, pattern: string): boolean {
  return note.lang === lang && note.patterns.length === 1 && note.patterns[0] === pattern;
}

// Ghi chú riêng của 1 mẫu câu (ô ghi chú trong màn hình học từng mẫu)
export function getGrammarNote(lang: Lang, pattern: string): string {
  return readGrammarNotes().find((note) => isSingleNoteOf(note, lang, pattern))?.text ?? "";
}

// Lưu ghi chú riêng của 1 mẫu câu; nội dung rỗng nghĩa là xóa. Trả về false nếu trình duyệt chặn bộ nhớ.
export function setGrammarNote(lang: Lang, pattern: string, text: string): boolean {
  const all = readGrammarNotes();
  const value = text.trim();
  const index = all.findIndex((note) => isSingleNoteOf(note, lang, pattern));
  if (index >= 0) {
    if (value || all[index].comparison) all[index] = { ...all[index], text: value, updatedAt: Date.now() };
    else all.splice(index, 1);
  } else if (value) {
    all.push({ id: newNoteId(), lang, patterns: [pattern], text: value, updatedAt: Date.now() });
  } else {
    return true;
  }
  return writeGrammarNotes(all);
}

// Mọi ghi chú có chứa mẫu câu này (kể cả ghi chú so sánh nhiều mẫu)
export function getNotesForPattern(lang: Lang, pattern: string): GrammarNote[] {
  return readGrammarNotes().filter((note) => note.lang === lang && note.patterns.includes(pattern));
}

// Các dòng nhắc hiện khi trả lời sai: ghi chú của người học + sắc thái AI đã phân tích cho mẫu này
export function getNoteHintsForPattern(lang: Lang, pattern: string): string[] {
  const hints: string[] = [];
  for (const note of getNotesForPattern(lang, pattern)) {
    if (note.text.trim()) hints.push(note.text.trim());
    const nuance = note.comparison?.groups.flatMap((g) => g.items).find((item) => item.pattern === pattern)?.nuance;
    if (nuance) hints.push(nuance);
  }
  return hints;
}

export function getGrammarNoteList(lang: Lang): GrammarNoteView[] {
  return readGrammarNotes()
    .filter((note) => note.lang === lang)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((note) => ({
      ...note,
      meanings: note.patterns.map(
        (pattern) => grammarPointBank.find((item) => item.lang === lang && item.pattern === pattern)?.meaning ?? "",
      ),
    }));
}

export function saveGrammarNote(input: {
  id?: string;
  lang: Lang;
  patterns: string[];
  text: string;
  comparison?: GrammarComparison;
}): { ok: true } | { ok: false; error: string } {
  const patterns = [...new Set(input.patterns)];
  const text = input.text.trim();
  if (!patterns.length) return { ok: false, error: "Hãy chọn ít nhất một mẫu ngữ pháp." };
  if (!text && !input.comparison) return { ok: false, error: "Hãy nhập ghi chú hoặc bấm “AI so sánh” trước khi lưu." };
  const all = readGrammarNotes();
  const note: GrammarNote = {
    id: input.id ?? newNoteId(),
    lang: input.lang,
    patterns,
    text,
    comparison: input.comparison,
    updatedAt: Date.now(),
  };
  const index = input.id ? all.findIndex((item) => item.id === input.id) : -1;
  if (index >= 0) all[index] = note;
  else all.push(note);
  return writeGrammarNotes(all)
    ? { ok: true }
    : { ok: false, error: "Không lưu được: trình duyệt đang tắt bộ nhớ cục bộ." };
}

export function deleteGrammarNote(id: string): void {
  writeGrammarNotes(readGrammarNotes().filter((note) => note.id !== id));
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
/* ------------------------------------------------------------------ */
/* Câu ví dụ do người học tự đặt (kèm bản AI chỉnh sửa) — lưu cục bộ   */
/* ------------------------------------------------------------------ */

const SENTENCE_KEY = "survival-quiz-my-sentences";

export type MySentence = {
  mine: string; // câu người học tự đặt
  correct?: boolean; // AI đánh giá câu gốc đúng hay không
  corrected?: string; // câu đã được AI chỉnh sửa
  explanation?: string;
  translation?: string;
  updatedAt: number;
};

function readSentences(): Record<string, MySentence> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SENTENCE_KEY) ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, MySentence>) : {};
  } catch {
    return {};
  }
}

export function getMySentence(lang: Lang, term: string): MySentence | undefined {
  const entry = readSentences()[`${lang}:${term}`];
  return entry && typeof entry.mine === "string" ? entry : undefined;
}

// entry = null → xóa. Trả về false nếu trình duyệt không cho lưu.
export function setMySentence(lang: Lang, term: string, entry: MySentence | null): boolean {
  try {
    const all = readSentences();
    if (entry) all[`${lang}:${term}`] = entry;
    else delete all[`${lang}:${term}`];
    localStorage.setItem(SENTENCE_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Cách sử dụng do người học tự thêm cho từng từ — lưu cục bộ          */
/* ------------------------------------------------------------------ */

const USAGE_KEY = "survival-quiz-my-usages";

function readUsages(): Record<string, string[]> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(USAGE_KEY) ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

export function getMyUsages(lang: Lang, term: string): string[] {
  const list = readUsages()[`${lang}:${term}`];
  return Array.isArray(list) ? list.filter((item) => typeof item === "string") : [];
}

// Trả về false nếu trình duyệt không cho lưu
export function setMyUsages(lang: Lang, term: string, list: string[]): boolean {
  try {
    const all = readUsages();
    if (list.length) all[`${lang}:${term}`] = list;
    else delete all[`${lang}:${term}`];
    localStorage.setItem(USAGE_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}
