import "./style.css";
import { renderBjt } from "./bjt";
import {
  addCustomWord,
  buildCustomLesson,
  getChapterChallenge,
  getCourseChapters,
  getCourses,
  getCustomWords,
  getLesson,
  getLessons,
  getMySentence,
  getMyUsages,
  getNotebook,
  isTypedAnswerCorrect,
  removeCustomWord,
  removeFromNotebook,
  setMySentence,
  setMyUsages,
  setQuizData,
  updateWordStudyFields,
  deleteGrammarNote,
  getGrammarNote,
  getGrammarNoteList,
  getNoteHintsForPattern,
  getNotesForPattern,
  saveGrammarNote,
  setGrammarNote,
} from "./quiz";
import { renderMatchSetup } from "./match";
import { renderTypingRunSetup } from "./typingRun";
import type {
  Course,
  CourseId,
  GrammarComparison,
  Lang,
  Lesson,
  Question,
} from "./quiz";
import { requestGrammarComparison } from "./compare";
import {
  getSupabaseConfigStatus,
  loadQuizData,
  saveWordStudyEdits,
} from "./supabase";
import { askAI, initChat } from "./chat";
import { robotSay } from "./robotSpeech";

const app = document.querySelector<HTMLDivElement>("#app")!;

let lang: Lang = "en";
let course: Course | undefined;
let lesson: Lesson | undefined;
let questions: Question[] = [];
let questionIndex = 0;
let correctCount = 0;
let answered = false;
let lastAnswerCorrect = false;
let selectedAnswer = "";
let dataNotice = "";
let isChapterChallenge = false;
let isCustomLesson = false;
let lessonNotice = "";
let lessonNoticeTone: "success" | "error" = "success";
let editingStudyItemKey = "";
let practiceStartedAt = 0;
let practiceLang: Lang | undefined;
// Bài ngữ pháp: 0 = danh sách xem trước, 1..N = học từng mẫu câu
let grammarStep = 0;

const STUDY_TIME_KEY = "survival-quiz-study-time-seconds-v2";
const LEGACY_STUDY_TIME_KEY = "survival-quiz-study-time-seconds";

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char]!,
  );
}

function highlightText(text: string, target?: string): string {
  const index = target ? text.indexOf(target) : -1;
  if (!target || index < 0) return escapeHtml(text);
  return (
    escapeHtml(text.slice(0, index)) +
    `<mark class="grammar-mark">${escapeHtml(target)}</mark>` +
    escapeHtml(text.slice(index + target.length))
  );
}

function speakWord(text: string, wordLang: Lang): void {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = wordLang === "ja" ? "ja-JP" : "en-US";
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
}

function bindSpeakButtons(): void {
  app
    .querySelectorAll<HTMLButtonElement>("[data-speak-text]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        const text = button.dataset.speakText?.trim() ?? "";
        const wordLang = (button.dataset.speakLang as Lang | undefined) ?? lang;
        if (!text) return;
        speakWord(text, wordLang);
      });
    });
}

function progressKey(lessonId: string): string {
  return `survival-quiz-lesson-${lessonId}`;
}

function readStudyTimeSecondsByLang(): Record<Lang, number> {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(STUDY_TIME_KEY) ?? "null",
    );
    if (parsed && typeof parsed === "object") {
      const input = parsed as Partial<Record<Lang, unknown>>;
      return {
        en:
          Number.isFinite(Number(input.en)) && Number(input.en) > 0
            ? Math.floor(Number(input.en))
            : 0,
        ja:
          Number.isFinite(Number(input.ja)) && Number(input.ja) > 0
            ? Math.floor(Number(input.ja))
            : 0,
      };
    }

    const legacy = Number(localStorage.getItem(LEGACY_STUDY_TIME_KEY) ?? "0");
    if (Number.isFinite(legacy) && legacy > 0) {
      return { en: Math.floor(legacy), ja: 0 };
    }
  } catch {
    // Bỏ qua khi không đọc được bộ nhớ cục bộ.
  }
  return { en: 0, ja: 0 };
}

function writeStudyTimeSecondsByLang(value: Record<Lang, number>): void {
  try {
    localStorage.setItem(
      STUDY_TIME_KEY,
      JSON.stringify({
        en: Math.max(0, Math.floor(value.en)),
        ja: Math.max(0, Math.floor(value.ja)),
      }),
    );
  } catch {
    // Bỏ qua khi trình duyệt tắt bộ nhớ cục bộ.
  }
}

function formatStudyTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (hours <= 0) return `${minutes} phút`;
  return `${hours} giờ ${minutes} phút`;
}

function getLearnedWordCount(targetLang: Lang): number {
  const vocabLessons = getLessons(targetLang, "vocab");
  return vocabLessons.reduce((total, unit) => {
    if (!isLessonComplete(unit.id) || unit.id.includes("custom-practice"))
      return total;
    return total + (unit.studyItems?.length ?? 0);
  }, 0);
}

function commitPracticeTime(): void {
  if (!practiceStartedAt || !practiceLang) return;
  const elapsedSeconds = Math.floor((Date.now() - practiceStartedAt) / 1000);
  practiceStartedAt = 0;
  const trackedLang = practiceLang;
  practiceLang = undefined;
  if (elapsedSeconds <= 0) return;
  const current = readStudyTimeSecondsByLang();
  current[trackedLang] += elapsedSeconds;
  writeStudyTimeSecondsByLang(current);
}

function isLessonComplete(lessonId: string): boolean {
  try {
    return localStorage.getItem(progressKey(lessonId)) === "complete";
  } catch {
    return false;
  }
}

function completeLesson(lessonId: string): void {
  try {
    localStorage.setItem(progressKey(lessonId), "complete");
  } catch {
    // Tiến độ sẽ không được lưu nếu trình duyệt tắt bộ nhớ cục bộ.
  }
}

const STATS_COLLAPSED_KEY = "survival-quiz:stats-collapsed";

function isStatsCollapsed(): boolean {
  try {
    return localStorage.getItem(STATS_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

function setStatsCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(STATS_COLLAPSED_KEY, collapsed ? "1" : "0");
  } catch {
    // Trạng thái thu gọn sẽ không được nhớ nếu trình duyệt tắt bộ nhớ cục bộ.
  }
}

function renderLanguages(): void {
  const studyTimeByLang = readStudyTimeSecondsByLang();
  const learnedWordsEn = getLearnedWordCount("en");
  const learnedWordsJa = getLearnedWordCount("ja");
  const totalWords = learnedWordsEn + learnedWordsJa;
  const statsCollapsed = isStatsCollapsed();
  const maxTime = Math.max(studyTimeByLang.en, studyTimeByLang.ja, 1);
  const maxWords = Math.max(learnedWordsEn, learnedWordsJa, 1);
  const chartRows = [
    {
      title: "Thời gian đã học",
      enValue: formatStudyTime(studyTimeByLang.en),
      jaValue: formatStudyTime(studyTimeByLang.ja),
      enWidth: Math.max(6, Math.round((studyTimeByLang.en / maxTime) * 100)),
      jaWidth: Math.max(6, Math.round((studyTimeByLang.ja / maxTime) * 100)),
    },
    {
      title: "Số từ đã học",
      enValue: `${learnedWordsEn} từ`,
      jaValue: `${learnedWordsJa} từ`,
      enWidth: Math.max(6, Math.round((learnedWordsEn / maxWords) * 100)),
      jaWidth: Math.max(6, Math.round((learnedWordsJa / maxWords) * 100)),
    },
  ];
  app.innerHTML = `
    <section class="welcome-shell">
      <p class="eyebrow">SURVIVAL QUIZ · LEARNING PATH</p>
      <h1>Học từng bước.<br><span>Tiến bộ mỗi ngày.</span></h1>
      <p class="welcome-copy">Chọn ngôn ngữ để bắt đầu lộ trình. Mỗi bài có phần giải thích ngắn, ví dụ và bài tập thực hành.</p>
      <section class="learning-stats${statsCollapsed ? " is-collapsed" : ""}" id="learning-stats" aria-label="Quản lý học tập">
        <div class="stats-header">
          <p class="stats-title">Quản lý học tập</p>
          <button type="button" class="stats-toggle" id="stats-toggle" aria-expanded="${!statsCollapsed}" aria-controls="stats-body">
            <span class="stats-toggle-icon" aria-hidden="true">▾</span>
          </button>
        </div>
        <p class="stats-summary">Tổng số từ đã học: <strong>${totalWords}</strong></p>
        <div class="management-chart" id="stats-body"${statsCollapsed ? " hidden" : ""}>
          ${chartRows
            .map(
              (row) => `
            <article class="chart-card">
              <h3>${row.title}</h3>
              <div class="chart-series">
                <small>Tiếng Anh · ${escapeHtml(row.enValue)}</small>
                <span class="chart-track"><i class="bar-en" style="width:${row.enWidth}%"></i></span>
              </div>
              <div class="chart-series">
                <small>Tiếng Nhật · ${escapeHtml(row.jaValue)}</small>
                <span class="chart-track"><i class="bar-ja" style="width:${row.jaWidth}%"></i></span>
              </div>
            </article>
          `,
            )
            .join("")}
        </div>
      </section>
      ${dataNotice ? `<p class="data-notice">${escapeHtml(dataNotice)}</p>` : ""}
      <div class="language-grid">
        <button class="language-card" id="lang-en">
         
          <span><strong>Tiếng Anh</strong><small>Từ vựng TOEIC</small></span>
          <span class="card-arrow">→</span>
        </button>
        <button class="language-card" id="lang-ja">
          
          <span><strong>Tiếng Nhật</strong><small>Từ vựng và ngữ pháp N1</small></span>
          <span class="card-arrow">→</span>
        </button>
        <button class="language-card" id="bjt-course">
          <span><strong>Tiếng Nhật thương mại</strong><small>Lộ trình BJT J2 · 8 tuần</small></span>
          <span class="card-arrow">→</span>
        </button>
      </div>
    </section>
  `;
  document
    .querySelector<HTMLButtonElement>("#stats-toggle")!
    .addEventListener("click", () => {
      const panel = document.querySelector<HTMLElement>("#learning-stats")!;
      const body = document.querySelector<HTMLElement>("#stats-body")!;
      const button =
        document.querySelector<HTMLButtonElement>("#stats-toggle")!;
      const collapsed = !panel.classList.contains("is-collapsed");
      panel.classList.toggle("is-collapsed", collapsed);
      body.hidden = collapsed;
      button.setAttribute("aria-expanded", String(!collapsed));
      // #stats-toggle-label không còn tồn tại trong HTML, nên dùng ?. để tránh lỗi null
      document
        .querySelector<HTMLElement>("#stats-toggle-label")
        ?.replaceChildren(collapsed ? "Mở rộng" : "Thu gọn");
      setStatsCollapsed(collapsed);
    });
  document
    .querySelector<HTMLButtonElement>("#bjt-course")!
    .addEventListener("click", () => renderBjt(app, renderLanguages));
  document
    .querySelector<HTMLButtonElement>("#lang-en")!
    .addEventListener("click", () => {
      lang = "en";
      renderCourses();
    });
  document
    .querySelector<HTMLButtonElement>("#lang-ja")!
    .addEventListener("click", () => {
      lang = "ja";
      renderCourses();
    });
}

function renderCourses(): void {
  const courses = getCourses(lang);
  app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="back">← Ngôn ngữ</button>
      <span class="header-tag">${lang === "en" ? "🇬🇧 TIẾNG ANH" : "🇯🇵 TIẾNG NHẬT"}</span>
    </header>
    <section class="page-intro">
      <p class="eyebrow">LỘ TRÌNH CỦA BẠN</p>
      <h1>Chọn khóa học</h1>
      <p>Mỗi khóa được chia thành những bài ngắn. Học xong lý thuyết rồi thực hành để ghi nhớ lâu hơn.</p>
    </section>
    ${dataNotice ? `<p class="data-notice">${escapeHtml(dataNotice)}</p>` : ""}
    <div class="course-list">
      ${courses
        .map((item) => {
          const completed = item.lessons.filter((unit) =>
            isLessonComplete(unit.id),
          ).length;
          const percent = item.lessons.length
            ? Math.round((completed / item.lessons.length) * 100)
            : 0;
          return `
          <button class="course-card" data-course="${item.id}">
            <span class="course-icon">${item.icon}</span>
            <span class="course-copy"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.description)}</small>
              <span class="course-progress"><span><i style="width:${percent}%"></i></span><small>${completed}/${item.lessons.length} bài hoàn thành</small></span>
            </span>
            <span class="card-arrow">→</span>
          </button>
        `;
        })
        .join("")}
    </div>
  `;
  document
    .querySelector<HTMLButtonElement>("#back")!
    .addEventListener("click", renderLanguages);
  app.querySelectorAll<HTMLButtonElement>("[data-course]").forEach((button) => {
    button.addEventListener("click", () => {
      course = courses.find(
        (item) => item.id === (button.dataset.course as CourseId),
      );
      if (course) renderLessons();
    });
  });
}

function renderLessons(): void {
  if (!course) return renderCourses();
  const lessons = getLessons(lang, course.id);
  const completed = lessons.filter((unit) => isLessonComplete(unit.id)).length;
  const chapters = getCourseChapters(lang, course.id);
  const supportsChallenges = course.id === "vocab" || course.id === "grammar";
  app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="back">← Khóa học</button>
      <span class="header-tag">${escapeHtml(course.title)}</span>
    </header>
    <section class="page-intro compact-intro">
      <p class="eyebrow">${course.icon} ${escapeHtml(course.title)}</p>
      <div class="intro-top">
        <h1>Các bài học</h1>
        ${
          course.id === "vocab"
            ? `
          <div class="lesson-top-actions">
            <button class="secondary-button lesson-match-top-button" id="play-learned-match">Trò chơi ghép từ</button>
            <button class="secondary-button lesson-match-top-button" id="play-typing-run">Mario gõ từ</button>
          </div>
        `
            : ""
        }
      </div>
      <p>Đã hoàn thành ${completed} trên ${lessons.length} bài. Chọn một bài để xem nội dung.</p>
    </section>
    ${
      course.id === "vocab"
        ? `
      <div class="lesson-shortcuts-row">
        <button class="custom-words-card" id="open-custom">
          <span class="course-copy"><strong>Thêm từ</strong></span>
        </button>
        <button class="custom-words-card" id="open-notebook">
          <span class="course-copy"><strong>Sổ từ</strong></span>
        </button>
      </div>
    `
        : ""
    }
    ${
      course.id === "grammar"
        ? `
      <div class="lesson-shortcuts-row">
        <button class="custom-words-card" id="open-grammar-notes">
          <span class="course-copy"><strong>📝 Ghi chú ngữ pháp</strong></span>
        </button>
      </div>
    `
        : ""
    }
    <div class="chapter-list">
      ${chapters
        .map((chapter, chapterIndex) => {
          const chapterDone = chapter.filter((unit) =>
            isLessonComplete(unit.id),
          ).length;
          const chapterComplete = chapterDone === chapter.length;
          const challengeDone = isLessonComplete(
            `${lang}-${course!.id}-challenge-${chapterIndex + 1}`,
          );
          const start = chapterIndex * 10;
          return `
          <details class="chapter" ${chapterIndex === 0 ? "open" : ""}>
            <summary>
              <span class="chapter-marker">${String(chapterIndex + 1).padStart(2, "0")}</span>
              <span class="chapter-copy"><strong>Chặng ${chapterIndex + 1}</strong><small>${chapter.length} bài · ${chapterDone} hoàn thành</small></span>
              <span class="chapter-toggle">⌄</span>
            </summary>
            <div class="lesson-list">
              ${chapter
                .map((unit, index) => {
                  const done = isLessonComplete(unit.id);
                  return `
                  <button class="lesson-row ${done ? "is-complete" : ""}" data-lesson="${escapeHtml(unit.id)}">
                    <span class="lesson-number">${done ? "✓" : String(start + index + 1).padStart(2, "0")}</span>
                    <span class="lesson-copy"><strong>${escapeHtml(unit.title)}</strong><small>${escapeHtml(unit.subtitle)}</small></span>
                    <span class="card-arrow">→</span>
                  </button>
                `;
                })
                .join("")}
              ${
                supportsChallenges
                  ? `
                <button class="chapter-challenge ${chapterComplete ? "is-unlocked" : "is-locked"} ${challengeDone ? "is-complete" : ""}"
                  data-challenge="${chapterIndex}" ${chapterComplete ? "" : "disabled"}>
                  <span class="challenge-icon">${challengeDone ? "✓" : chapterComplete ? "✦" : "🔒"}</span>
                  <span class="lesson-copy"><strong>${challengeDone ? "Bài tổng hợp · Đã hoàn thành" : "Bài tập tổng hợp"}</strong>
                    <small>${chapterComplete ? "Ôn lại kiến thức của cả chặng" : `Hoàn thành ${chapter.length - chapterDone} bài còn lại để mở`}</small></span>
                  <span class="card-arrow">${chapterComplete ? "→" : ""}</span>
                </button>
              `
                  : ""
              }
            </div>
          </details>
        `;
        })
        .join("")}
    </div>
  `;
  document
    .querySelector<HTMLButtonElement>("#back")!
    .addEventListener("click", renderCourses);
  document
    .querySelector<HTMLButtonElement>("#open-custom")
    ?.addEventListener("click", () => renderCustomWords());
  document
    .querySelector<HTMLButtonElement>("#open-notebook")
    ?.addEventListener("click", renderNotebook);
  document
    .querySelector<HTMLButtonElement>("#play-learned-match")
    ?.addEventListener("click", startLearnedMatch);
  document
    .querySelector<HTMLButtonElement>("#play-typing-run")
    ?.addEventListener("click", startTypingRunGame);
  document
    .querySelector<HTMLButtonElement>("#open-grammar-notes")
    ?.addEventListener("click", () => renderGrammarNotes());
  app.querySelectorAll<HTMLButtonElement>("[data-lesson]").forEach((button) => {
    button.addEventListener("click", () => {
      lesson = getLesson(button.dataset.lesson ?? "");
      grammarStep = 0;
      isChapterChallenge = false;
      isCustomLesson = false;
      lessonNotice = "";
      editingStudyItemKey = "";
      if (lesson) renderLesson();
    });
  });
  app
    .querySelectorAll<HTMLButtonElement>("[data-challenge]")
    .forEach((button) => {
      button.addEventListener("click", () =>
        startChapterChallenge(Number(button.dataset.challenge)),
      );
    });
}

function renderCustomWords(
  message = "",
  draft: {
    text?: string;
    reading?: string;
    vi?: string;
    pos?: string;
    example?: string;
  } = {},
): void {
  const items = getCustomWords(lang);
  const isJa = lang === "ja";
  app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="back">← Danh sách bài</button>
      <span class="header-tag">${isJa ? "🇯🇵 Từ của tôi" : "🇬🇧 Từ của tôi"}</span>
    </header>
    <section class="page-intro compact-intro">
      <p class="eyebrow">✍️ NHẬP TỪ</p>
      <h1>Từ của tôi</h1>
      <p>Thêm từ bạn gặp hằng ngày, sau đó luyện chọn nghĩa. Danh sách được lưu ngay trên trình duyệt này.</p>
    </section>
    <form class="word-form" id="word-form" autocomplete="off">
      <label>${isJa ? "Từ (kanji / kana)" : "Từ tiếng Anh"}<input name="text" required value="${escapeHtml(draft.text ?? "")}" placeholder="${isJa ? "例: 懸念" : "e.g. deadline"}" /></label>
      ${isJa ? `<label>Cách đọc<input name="reading" value="${escapeHtml(draft.reading ?? "")}" placeholder="けねん" /></label>` : `<label>Từ loại (không bắt buộc)<input name="pos" value="${escapeHtml(draft.pos ?? "")}" placeholder="noun, verb…" /></label>`}
      <label>Nghĩa tiếng Việt<input name="vi" required value="${escapeHtml(draft.vi ?? "")}" placeholder="${isJa ? "lo ngại" : "hạn chót"}" /></label>
      <label>Câu ví dụ (không bắt buộc)<input name="example" value="${escapeHtml(draft.example ?? "")}" /></label>
      ${message ? `<p class="form-error" role="alert">${escapeHtml(message)}</p>` : ""}
      <button class="primary-button" type="submit">Thêm từ <span>＋</span></button>
    </form>
    <section class="custom-word-list">
      <div class="word-study-heading"><h2>${items.length} từ đã thêm</h2>${items.length ? "<span>Mỗi lượt luyện gồm 10 từ ngẫu nhiên (nếu danh sách đủ)</span>" : ""}</div>
      ${
        items.length
          ? `
        <div class="word-study-list">
          ${[...items]
            .reverse()
            .map(
              (item) => `
            <div class="custom-word-item">
              <div class="study-word"><strong>${escapeHtml(item.text)}</strong>${item.reading ? `<small>${escapeHtml(item.reading)}</small>` : ""}<button class="speak-word-button" type="button" data-speak-text="${escapeHtml(item.text)}" data-speak-lang="${item.lang}" aria-label="Nghe phát âm ${escapeHtml(item.text)}">🔊 Nghe</button></div>
              <div class="study-meaning"><strong>${escapeHtml(item.vi)}</strong>${item.example ? `<small>${escapeHtml(item.example)}</small>` : ""}</div>
              <button class="delete-word" data-delete="${item.id}" aria-label="Xóa từ ${escapeHtml(item.text)}">✕</button>
            </div>
          `,
            )
            .join("")}
        </div>
        <div class="lesson-action"><span>${items.length} từ</span><button class="primary-button" id="practice-custom">Luyện tập từ của tôi <span>→</span></button></div>
      `
          : `<p class="study-hint">Chưa có từ nào. Hãy thêm từ đầu tiên ở trên.</p>`
      }
    </section>
  `;
  document
    .querySelector<HTMLButtonElement>("#back")!
    .addEventListener("click", renderLessons);
  document
    .querySelector<HTMLFormElement>("#word-form")!
    .addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget as HTMLFormElement);
      const field = (name: string) => String(data.get(name) ?? "");
      const result = addCustomWord({
        lang,
        text: field("text"),
        reading: field("reading"),
        vi: field("vi"),
        partOfSpeech: field("pos"),
        example: field("example"),
      });
      if (result.ok === false) {
        renderCustomWords(result.error, {
          text: field("text"),
          reading: field("reading"),
          vi: field("vi"),
          pos: field("pos"),
          example: field("example"),
        });
      } else {
        renderCustomWords();
        document.querySelector<HTMLInputElement>("input[name=text]")?.focus();
      }
    });
  app.querySelectorAll<HTMLButtonElement>("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => {
      removeCustomWord(Number(button.dataset.delete));
      renderCustomWords();
    });
  });
  document
    .querySelector<HTMLButtonElement>("#practice-custom")
    ?.addEventListener("click", () => {
      lesson = buildCustomLesson(lang);
      isChapterChallenge = false;
      isCustomLesson = true;
      if (lesson) renderLesson();
    });
  bindSpeakButtons();
}

function getLearnedMatchPool(currentLang: Lang): {
  pairs: { term: string; reading?: string; meaning: string }[];
  hasLearned: boolean;
} {
  const vocabLessons = getLessons(currentLang, "vocab");
  const completed = vocabLessons.filter((unit) => isLessonComplete(unit.id));
  const hasLearned = completed.length > 0;
  const source = hasLearned ? completed : vocabLessons.slice(0, 1);
  const seenTerms = new Set<string>();
  const seenMeanings = new Set<string>();
  const pairs: { term: string; reading?: string; meaning: string }[] = [];
  for (const lessonItem of source) {
    for (const item of lessonItem.studyItems ?? []) {
      const term = item.term.trim().toLocaleLowerCase();
      const meaning = item.meaning.trim().toLocaleLowerCase();
      if (!term || !meaning || seenTerms.has(term) || seenMeanings.has(meaning))
        continue;
      seenTerms.add(term);
      seenMeanings.add(meaning);
      pairs.push({
        term: item.term,
        reading: item.reading,
        meaning: item.meaning,
      });
    }
  }
  return { pairs, hasLearned };
}

function startLearnedMatch(): void {
  if (!course || course.id !== "vocab") return;
  const { pairs, hasLearned } = getLearnedMatchPool(lang);
  renderMatchSetup({
    app,
    lang,
    pairs,
    title: "Trò chơi ghép từ",
    subtitle: hasLearned
      ? "Từ đã học càng nhiều, bộ ghép càng lớn. Bấm vào thẻ từ để nghe phát âm."
      : "Bạn chưa hoàn thành bài nào, đang dùng bộ từ khởi động. Học thêm để mở rộng bộ ghép.",
    saveWrong: true,
    onExit: renderLessons,
  });
}

function startTypingRunGame(): void {
  if (!course || course.id !== "vocab") return;
  const { pairs, hasLearned } = getLearnedMatchPool(lang);
  renderTypingRunSetup({
    app,
    lang,
    pairs,
    title: "Mario gõ từ",
    subtitle: hasLearned
      ? "Dùng đúng bộ từ bạn đã học, giống trò ghép từ."
      : "Bạn chưa hoàn thành bài nào, đang dùng bộ khởi động để làm quen.",
    onExit: renderLessons,
  });
}

function renderNotebook(): void {
  const items = getNotebook(lang);
  app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="back">← Danh sách bài</button>
      <span class="header-tag">📒 Sổ từ</span>
    </header>
    <section class="page-intro compact-intro">
      <p class="eyebrow">📒 SỔ TỪ</p>
      <h1>Sổ từ</h1>
      <p>Những từ bạn ghép sai trong trò chơi được lưu ở đây. Chơi lại để ôn: từ nào ghép đúng ngay lần chơi sẽ tự rời khỏi sổ.</p>
    </section>
    <section class="custom-word-list">
      <div class="word-study-heading"><h2>${items.length} từ cần ôn</h2></div>
      ${
        items.length
          ? `
        <div class="word-study-list">
          ${[...items]
            .reverse()
            .map(
              (item) => `
            <div class="custom-word-item">
              <div class="study-word"><strong>${escapeHtml(item.term)}</strong>${item.reading ? `<small>${escapeHtml(item.reading)}</small>` : ""}<button class="speak-word-button" type="button" data-speak-text="${escapeHtml(item.term)}" data-speak-lang="${lang}" aria-label="Nghe phát âm ${escapeHtml(item.term)}">🔊 Nghe</button></div>
              <div class="study-meaning"><strong>${escapeHtml(item.meaning)}</strong></div>
              <button class="delete-word" data-remove="${escapeHtml(item.term)}" aria-label="Xóa ${escapeHtml(item.term)} khỏi sổ">✕</button>
            </div>
          `,
            )
            .join("")}
        </div>
        <div class="lesson-action"><span>${items.length} từ</span><button class="primary-button" id="play-notebook">🃏 Chơi ghép thẻ <span>→</span></button></div>
      `
          : `<p class="study-hint">Sổ từ đang trống. Hãy chơi ghép thẻ ở cuối mỗi chặng.</p>`
      }
    </section>
  `;
  document
    .querySelector<HTMLButtonElement>("#back")!
    .addEventListener("click", renderLessons);
  app.querySelectorAll<HTMLButtonElement>("[data-remove]").forEach((button) => {
    button.addEventListener("click", () => {
      removeFromNotebook(lang, [button.dataset.remove ?? ""]);
      renderNotebook();
    });
  });
  document
    .querySelector<HTMLButtonElement>("#play-notebook")
    ?.addEventListener("click", () => {
      renderMatchSetup({
        app,
        lang,
        pairs: getNotebook(lang),
        title: "Sổ từ",
        subtitle: "Ôn lại những từ bạn từng ghép sai.",
        saveWrong: true,
        clearMastered: true,
        onExit: renderNotebook,
      });
    });
  bindSpeakButtons();
}

function startChapterChallenge(chapterIndex: number): void {
  if (!course || (course.id !== "vocab" && course.id !== "grammar")) return;
  const chapter = getCourseChapters(lang, course.id)[chapterIndex];
  if (!chapter?.length || !chapter.every((unit) => isLessonComplete(unit.id)))
    return;
  const questions = getChapterChallenge(lang, course.id, chapterIndex);
  if (!questions.length) return;

  isChapterChallenge = true;
  isCustomLesson = false;
  lesson = {
    id: `${lang}-${course.id}-challenge-${chapterIndex + 1}`,
    course: course.id,
    title: `Bài tổng hợp · Chặng ${chapterIndex + 1}`,
    subtitle: `${questions.length} câu ôn tập từ ${chapter.length} bài đã học`,
    explanation:
      "Bài này trộn câu hỏi từ các bài trong chặng. Hãy tự nhớ lại kiến thức trước khi xem gợi ý sau mỗi câu.",
    examples: [],
    practiceCount: questions.length,
    questions,
  };
  startPractice();
}

function renderLesson(): void {
  if (!lesson) return renderLessons();
  if (lesson.grammarItems?.length) return renderGrammarLesson();
  const done = isLessonComplete(lesson.id);
  const allowRemoteEdit = course?.id === "vocab" && !isCustomLesson;
  app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="back">← Danh sách bài</button>
      <span class="header-tag">${escapeHtml(lesson.title)}</span>
    </header>
    <article class="lesson-content">
      <p class="eyebrow">${course?.icon ?? "✦"} BÀI HỌC</p>
      <h1>${escapeHtml(lesson.title)}</h1>
      <p class="lesson-subtitle">${escapeHtml(lesson.subtitle)}</p>
      <section class="explanation-block">
        <h2>💡 Ý chính</h2>
        <p>${escapeHtml(lesson.explanation)}</p>
      </section>
      ${lessonNotice ? `<p class="inline-notice ${lessonNoticeTone === "success" ? "is-success" : "is-error"}">${escapeHtml(lessonNotice)}</p>` : ""}
      ${
        lesson.studyItems?.length
          ? `
        <section class="word-study">
          <div class="word-study-heading"><h2>${lesson.studyItems.length} từ mới</h2><span>${allowRemoteEdit ? "Đọc trước khi luyện · Có thể chỉnh sửa và lưu" : "Đọc trước khi luyện"}</span></div>
          <div class="word-study-list">
            ${lesson.studyItems
              .map(
                (item, index) => `
              <div class="word-study-item">
                <span class="study-index">${String(index + 1).padStart(2, "0")}</span>
                <div class="study-word"><strong>${escapeHtml(item.term)}</strong>${item.reading ? `<small>${escapeHtml(item.reading)}</small>` : ""}<button class="speak-word-button" type="button" data-speak-text="${escapeHtml(item.term)}" data-speak-lang="${item.lang}" aria-label="Nghe phát âm ${escapeHtml(item.term)}">🔊 Nghe</button></div>
                ${
                  allowRemoteEdit
                    ? (() => {
                        const itemKey = `${item.lang}-${item.id}`;
                        const isEditing = editingStudyItemKey === itemKey;
                        return isEditing
                          ? `
                  <form class="study-edit-form" data-study-edit="${item.id}" data-lang="${item.lang}" autocomplete="off">
                    <label>Nghĩa tiếng Việt
                      <input name="vi" required value="${escapeHtml(item.meaning)}" />
                    </label>
                    ${
                      item.lang === "ja"
                        ? `
                      <label>Cách đọc
                        <input name="reading" value="${escapeHtml(item.reading ?? "")}" placeholder="Có thể để trống" />
                      </label>
                    `
                        : ""
                    }
                    <div class="study-edit-actions">
                      <button class="secondary-button" type="submit">Lưu</button>
                      <button class="secondary-button" type="button" data-cancel-edit="${itemKey}">Hủy</button>
                      <span class="study-edit-status" aria-live="polite"></span>
                    </div>
                    ${item.details ? `<small class="study-edit-details">${escapeHtml(item.details)}</small>` : ""}
                  </form>
                `
                          : `
                  <div class="study-meaning-view">
                    <div class="study-meaning"><strong>${escapeHtml(item.meaning)}</strong>${item.details ? `<small>${escapeHtml(item.details)}</small>` : ""}</div>
                    <button class="edit-study-button" type="button" data-edit-study="${itemKey}" aria-label="Chỉnh sửa ${escapeHtml(item.term)}">✎</button>
                  </div>
                `;
                      })()
                    : `
                  <div class="study-meaning"><strong>${escapeHtml(item.meaning)}</strong>${item.details ? `<small>${escapeHtml(item.details)}</small>` : ""}</div>
                `
                }
              </div>
            `,
              )
              .join("")}
          </div>
          <p class="study-hint">Đọc và ghi nhớ 10 từ trước khi chuyển sang phần luyện tập.</p>
        </section>
      `
          : `
        <section class="examples-block">
          <h2>Ví dụ</h2>
          <ul>${lesson.examples.map((example) => `<li>${escapeHtml(example)}</li>`).join("")}</ul>
        </section>
      `
      }
      <div class="lesson-action">
        <span>${lesson.studyItems?.length ? `${lesson.studyItems.length} từ mới · ` : ""}${lesson.practiceCount} câu luyện tập</span>
        <div class="lesson-buttons">
          <button class="primary-button" id="start-practice">${done ? "Ôn tập lại" : "Bắt đầu luyện tập"} <span>→</span></button>
        </div>
      </div>
    </article>
  `;
  document
    .querySelector<HTMLButtonElement>("#back")!
    .addEventListener("click", () => {
      if (isCustomLesson) renderCustomWords();
      else renderLessons();
    });
  document
    .querySelector<HTMLButtonElement>("#start-practice")!
    .addEventListener("click", () => startVocabCards());
  app
    .querySelectorAll<HTMLButtonElement>("[data-edit-study]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        editingStudyItemKey = button.dataset.editStudy ?? "";
        renderLesson();
      });
    });
  app
    .querySelectorAll<HTMLButtonElement>("[data-cancel-edit]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        editingStudyItemKey = "";
        renderLesson();
      });
    });
  app.querySelectorAll<HTMLFormElement>("[data-study-edit]").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const formEl = event.currentTarget as HTMLFormElement;
      const id = Number(formEl.dataset.studyEdit);
      const itemLang = formEl.dataset.lang as Lang;
      const data = new FormData(formEl);
      const vi = String(data.get("vi") ?? "").trim();
      const reading = String(data.get("reading") ?? "").trim();
      const saveButton = formEl.querySelector<HTMLButtonElement>(
        "button[type=submit]",
      );
      const status =
        formEl.querySelector<HTMLSpanElement>(".study-edit-status");
      if (!vi) {
        if (status) {
          status.textContent = "Nghĩa tiếng Việt không được để trống.";
          status.className = "study-edit-status is-error";
        }
        return;
      }

      if (saveButton) saveButton.disabled = true;
      if (status) {
        status.textContent = "Đang lưu...";
        status.className = "study-edit-status";
      }

      try {
        await saveWordStudyEdits({ id, lang: itemLang, vi, reading });
        updateWordStudyFields({ id, lang: itemLang, vi, reading });
        if (lesson) lesson = getLesson(lesson.id) ?? lesson;
        editingStudyItemKey = "";
        lessonNotice = "Đã lưu chỉnh sửa từ vựng lên Supabase.";
        lessonNoticeTone = "success";
        renderLesson();
      } catch (error) {
        if (status) {
          status.textContent =
            error instanceof Error ? error.message : "Lưu thất bại.";
          status.className = "study-edit-status is-error";
        }
      } finally {
        if (saveButton) saveButton.disabled = false;
      }
    });
  });
  bindSpeakButtons();
}

// ===== Thẻ học từ vựng: xem cách dùng → tự đặt câu → AI chỉnh sửa & lưu =====
// Hiện trước phần luyện tập khi bấm "Bắt đầu luyện tập" ở bài từ vựng.
type SentenceCheck = {
  correct: boolean;
  corrected: string;
  explanation: string;
  translation: string;
};

let vocabCardStep = 0;

function usageHint(wordLang: Lang, partOfSpeech?: string): string {
  const p = (partOfSpeech ?? "").toLocaleLowerCase();
  const kind = /trạng|phó|adv|副/.test(p)
    ? "adv"
    : /tính|adj|形/.test(p)
      ? "adj"
      : /động|verb|動/.test(p)
        ? "verb"
        : /danh|noun|名/.test(p)
          ? "noun"
          : "";
  const hints: Record<Lang, Record<string, string>> = {
    en: {
      noun: "Danh từ: thường đứng sau a / an / the hoặc tính từ, làm chủ ngữ hoặc tân ngữ trong câu.",
      verb: "Động từ: diễn tả hành động hoặc trạng thái, chia theo thì và chủ ngữ (he/she + s, quá khứ + ed…).",
      adj: "Tính từ: bổ nghĩa cho danh từ (đứng trước danh từ) hoặc đứng sau be / linking verb.",
      adv: "Trạng từ: bổ nghĩa cho động từ, tính từ hoặc cả câu; hay đứng cuối câu hoặc ngay trước từ được bổ nghĩa.",
    },
    ja: {
      noun: "Danh từ: thường đi với trợ từ は・が・を để làm chủ ngữ hoặc tân ngữ.",
      verb: "Động từ: chú ý dạng chia (ます形・て形・ない形…) và trợ từ đi kèm khi đặt câu.",
      adj: "Tính từ: đứng trước danh từ để bổ nghĩa; chú ý tính từ đuôi い và đuôi な chia khác nhau.",
      adv: "Phó từ: bổ nghĩa cho động từ hoặc tính từ, thường đứng ngay trước từ được bổ nghĩa.",
    },
  };
  return (
    hints[wordLang][kind] ??
    "Đọc kỹ câu ví dụ và chú ý những từ đứng trước, đứng sau từ này để biết cách dùng."
  );
}

function sentenceResultHtml(entry: {
  correct?: boolean;
  corrected?: string;
  explanation?: string;
  translation?: string;
}, wordLang: Lang): string {
  if (entry.correct === undefined || !entry.corrected) return "";
  return `
    <section class="answer-feedback ${entry.correct ? "feedback-correct" : "feedback-wrong"}" id="sentence-result">
      <strong>${entry.correct ? "Câu của bạn đúng rồi! ✨" : "AI gợi ý sửa lại ✏️"}</strong>
      <p class="grammar-example">${escapeHtml(entry.corrected)}
        <button class="speak-word-button" type="button" data-speak-text="${escapeHtml(entry.corrected)}" data-speak-lang="${wordLang}" aria-label="Nghe câu">🔊 Nghe</button>
      </p>
      ${entry.translation ? `<p class="grammar-translation">${escapeHtml(entry.translation)}</p>` : ""}
      ${entry.explanation ? `<p>${escapeHtml(entry.explanation)}</p>` : ""}
      ${entry.correct ? "" : `<button class="secondary-button" type="button" id="use-corrected">Dùng câu đã sửa</button>`}
    </section>
  `;
}

async function requestSentenceCheck(
  wordLang: Lang,
  term: string,
  meaning: string,
  sentence: string,
): Promise<SentenceCheck> {
  const res = await fetch("/api/check-sentence", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lang: wordLang, term, meaning, sentence }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    result?: SentenceCheck;
    error?: string;
  };
  if (!res.ok || !data.result) throw new Error(data.error ?? "Không gọi được AI.");
  return data.result;
}

function startVocabCards(): void {
  if (!lesson) return;
  if (lesson.course !== "vocab" || !lesson.studyItems?.length) return startPractice();
  vocabCardStep = 0;
  renderVocabCards();
  window.scrollTo(0, 0);
}

function renderVocabCards(): void {
  if (!lesson?.studyItems?.length) return startPractice();
  const items = lesson.studyItems;
  const total = items.length;
  const step = Math.min(Math.max(vocabCardStep, 0), total - 1);
  const item = items[step];
  const wordLang = item.lang;
  const isLast = step === total - 1;
  const saved = getMySentence(wordLang, item.term);

  app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="back">${step === 0 ? "← Danh sách từ" : "← Từ trước"}</button>
      <span class="header-tag">${escapeHtml(lesson.title)}</span>
    </header>
    <div class="practice-progress"><span style="width:${Math.round(((step + 1) / total) * 100)}%"></span></div>
    <div class="question-count">TỪ ${step + 1} <span>/ ${total}</span></div>
    <article class="lesson-content vocab-card">
      <p class="eyebrow">THẺ TỪ VỰNG</p>
      <h1 class="vocab-card-term">${escapeHtml(item.term)}</h1>
      <div class="vocab-card-meta">
        ${item.reading ? `<span class="vocab-card-reading">${escapeHtml(item.reading)}</span>` : ""}
        ${item.partOfSpeech ? `<span class="vocab-card-pos">${escapeHtml(item.partOfSpeech)}</span>` : ""}
        <button class="speak-word-button" type="button" data-speak-text="${escapeHtml(item.term)}" data-speak-lang="${wordLang}" aria-label="Nghe phát âm ${escapeHtml(item.term)}">🔊 Nghe</button>
      </div>
      <section class="explanation-block">
        <h2>💡 Ý nghĩa</h2>
        <p><strong>${escapeHtml(item.meaning)}</strong></p>
      </section>
      <section class="examples-block">
        <h2>✍️ Cách sử dụng</h2>
        <p class="vocab-usage-hint">${escapeHtml(usageHint(wordLang, item.partOfSpeech))}</p>
        ${
          item.example
            ? `<p class="grammar-example">${highlightText(item.example, item.term)}
            <button class="speak-word-button" type="button" data-speak-text="${escapeHtml(item.example)}" data-speak-lang="${wordLang}" aria-label="Nghe câu ví dụ">🔊 Nghe</button></p>`
            : `<p class="study-hint">Từ này chưa có câu ví dụ — hãy tự đặt một câu ở bên dưới nhé.</p>`
        }
        <ul class="my-usage-list" id="my-usage-list"></ul>
        <div id="usage-add-slot"></div>
      </section>
      <section class="sentence-box">
        <h2>📝 Tự đặt câu ví dụ</h2>
        <p class="sentence-hint">Đặt một câu của riêng bạn với từ “${escapeHtml(item.term)}”. AI sẽ chỉnh sửa giúp và câu của bạn được lưu lại.</p>
        <textarea id="my-sentence" rows="3" maxlength="300" placeholder="Viết câu của bạn ở đây…" autocapitalize="off" spellcheck="false">${escapeHtml(saved?.mine ?? "")}</textarea>
        <div class="sentence-actions">
          <button class="primary-button" id="check-sentence" type="button">🤖 Nhờ AI chỉnh sửa</button>
          <button class="secondary-button" id="save-sentence" type="button">Lưu</button>
          <span class="study-edit-status" id="sentence-status" aria-live="polite">${saved ? "Đã lưu." : ""}</span>
        </div>
        <div id="sentence-result-slot">${saved ? sentenceResultHtml(saved, wordLang) : ""}</div>
      </section>
      <div class="lesson-action">
        <span>${isLast ? `${lesson.practiceCount} câu luyện tập đang chờ` : `Còn ${total - step - 1} từ nữa`}</span>
        <div class="lesson-buttons">
          <button class="secondary-button" id="skip-cards" type="button">Bỏ qua</button>
          <button class="primary-button" id="cards-next">${isLast ? "Bắt đầu luyện tập" : "Từ tiếp theo"} <span>→</span></button>
        </div>
      </div>
    </article>
  `;

  const input = document.querySelector<HTMLTextAreaElement>("#my-sentence")!;
  const status = document.querySelector<HTMLSpanElement>("#sentence-status")!;
  const slot = document.querySelector<HTMLDivElement>("#sentence-result-slot")!;
  const checkButton = document.querySelector<HTMLButtonElement>("#check-sentence")!;
  const setStatus = (text: string, isError = false): void => {
    status.textContent = text;
    status.className = isError ? "study-edit-status is-error" : "study-edit-status";
  };

  const bindResult = (): void => {
    bindSpeakButtons();
    document.querySelector<HTMLButtonElement>("#use-corrected")?.addEventListener("click", () => {
      const current = getMySentence(wordLang, item.term);
      if (!current?.corrected) return;
      input.value = current.corrected;
      setMySentence(wordLang, item.term, { ...current, mine: current.corrected, correct: true, updatedAt: Date.now() });
      slot.innerHTML = sentenceResultHtml({ ...current, correct: true }, wordLang);
      setStatus("Đã lưu câu đã sửa.");
      bindResult();
    });
  };
  bindResult();

  // ＋ Thêm cách dùng: người học tự ghi chú cách dùng của riêng mình
  const MAX_USAGES = 10;
  const usageList = document.querySelector<HTMLUListElement>("#my-usage-list")!;
  const usageSlot = document.querySelector<HTMLDivElement>("#usage-add-slot")!;
  let usages = getMyUsages(wordLang, item.term);
  const persistUsages = (): void => {
    if (!setMyUsages(wordLang, item.term, usages)) {
      usageSlot.insertAdjacentHTML(
        "beforeend",
        `<span class="study-edit-status is-error">Không lưu được: trình duyệt đang tắt bộ nhớ cục bộ.</span>`,
      );
    }
  };
  const showAddButton = (): void => {
    usageSlot.innerHTML =
      usages.length >= MAX_USAGES
        ? `<small class="study-hint">Đã đủ ${MAX_USAGES} cách dùng.</small>`
        : `<button class="add-usage-button" id="add-usage" type="button" aria-label="Thêm cách dùng">＋ Thêm cách dùng của bạn</button>`;
    usageSlot.querySelector<HTMLButtonElement>("#add-usage")?.addEventListener("click", showAddForm);
  };
  const drawUsages = (): void => {
    usageList.innerHTML = usages
      .map(
        (text, index) => `
        <li><span>${escapeHtml(text)}</span>
          <button class="remove-usage-button" type="button" data-remove-usage="${index}" aria-label="Xóa cách dùng này">✕</button>
        </li>`,
      )
      .join("");
    usageList.querySelectorAll<HTMLButtonElement>("[data-remove-usage]").forEach((button) => {
      button.addEventListener("click", () => {
        usages.splice(Number(button.dataset.removeUsage), 1);
        persistUsages();
        drawUsages();
        showAddButton();
      });
    });
  };
  function showAddForm(): void {
    usageSlot.innerHTML = `
      <form class="add-usage-form" id="add-usage-form" autocomplete="off">
        <input id="usage-input" maxlength="200" placeholder="Ví dụ: hay đi với giới từ at / dùng khi nói về cảm xúc…" />
        <button class="primary-button" type="submit">Thêm</button>
        <button class="secondary-button" type="button" id="cancel-usage">Hủy</button>
      </form>`;
    const usageInput = usageSlot.querySelector<HTMLInputElement>("#usage-input")!;
    usageInput.focus();
    usageSlot.querySelector<HTMLFormElement>("#add-usage-form")!.addEventListener("submit", (event) => {
      event.preventDefault();
      const value = usageInput.value.trim();
      if (!value) return;
      usages.push(value);
      persistUsages();
      drawUsages();
      showAddForm(); // giữ ô nhập mở để thêm tiếp
    });
    usageSlot.querySelector<HTMLButtonElement>("#cancel-usage")!.addEventListener("click", showAddButton);
  }
  drawUsages();
  showAddButton();

  // Lưu câu của người học; nếu câu đổi so với lần AI chấm trước thì bỏ kết quả cũ
  const saveDraft = (): boolean => {
    const value = input.value.trim();
    const current = getMySentence(wordLang, item.term);
    if (!value) {
      if (current) setMySentence(wordLang, item.term, null);
      slot.innerHTML = "";
      return true;
    }
    if (current && current.mine === value) return true;
    const ok = setMySentence(wordLang, item.term, { mine: value, updatedAt: Date.now() });
    if (ok) slot.innerHTML = "";
    return ok;
  };

  document.querySelector<HTMLButtonElement>("#save-sentence")!.addEventListener("click", () => {
    const ok = saveDraft();
    setStatus(
      ok
        ? input.value.trim()
          ? "Đã lưu."
          : "Đã xóa câu."
        : "Không lưu được: trình duyệt đang tắt bộ nhớ cục bộ.",
      !ok,
    );
  });

  checkButton.addEventListener("click", async () => {
    const sentence = input.value.trim();
    if (!sentence) {
      setStatus("Hãy viết câu của bạn trước đã nhé.", true);
      input.focus();
      return;
    }
    checkButton.disabled = true;
    setStatus("AI đang đọc câu của bạn…");
    try {
      const result = await requestSentenceCheck(wordLang, item.term, item.meaning, sentence);
      const entry = { mine: sentence, ...result, updatedAt: Date.now() };
      const ok = setMySentence(wordLang, item.term, entry);
      slot.innerHTML = sentenceResultHtml(entry, wordLang);
      bindResult();
      setStatus(ok ? "Đã lưu câu của bạn cùng bản AI chỉnh sửa." : "AI đã chấm xong nhưng trình duyệt không cho lưu.", !ok);
    } catch (error) {
      saveDraft();
      setStatus(error instanceof Error ? `${error.message} Câu của bạn vẫn được lưu.` : "Không gọi được AI.", true);
    } finally {
      checkButton.disabled = false;
    }
  });

  document.querySelector<HTMLButtonElement>("#back")!.addEventListener("click", () => {
    saveDraft();
    if (step === 0) {
      renderLesson();
      return;
    }
    vocabCardStep = step - 1;
    renderVocabCards();
    window.scrollTo(0, 0);
  });
  document.querySelector<HTMLButtonElement>("#cards-next")!.addEventListener("click", () => {
    saveDraft();
    if (isLast) {
      startPractice();
      return;
    }
    vocabCardStep = step + 1;
    renderVocabCards();
    window.scrollTo(0, 0);
  });
  document.querySelector<HTMLButtonElement>("#skip-cards")!.addEventListener("click", () => {
    saveDraft();
    startPractice();
  });
}

// Bài ngữ pháp: xem trước danh sách -> học từng mẫu -> luyện tập
function renderGrammarLesson(): void {
  if (!lesson?.grammarItems?.length) return renderLessons();
  const items = lesson.grammarItems;
  const total = items.length;
  const step = Math.min(Math.max(grammarStep, 0), total);
  const item = step > 0 ? items[step - 1] : undefined;
  const isLast = step === total;
  const done = isLessonComplete(lesson.id);

  const body = !item
    ? `
    <article class="lesson-content grammar-lesson">
      <p class="eyebrow">🧩 BÀI HỌC</p>
      <h1>${escapeHtml(lesson.title)}</h1>
      <p class="lesson-subtitle">${escapeHtml(lesson.subtitle)}</p>
      <section class="explanation-block">
        <h2>📚 Hôm nay bạn cần học ${total} ngữ pháp</h2>
        <p>Xem lướt qua danh sách bên dưới, sau đó bấm “Tiếp theo” để học cách dùng từng mẫu câu rồi làm bài tập.</p>
      </section>
      <ol class="grammar-preview-list">
        ${items
          .map(
            (entry, index) => `
          <li>
            <span class="study-index">${String(index + 1).padStart(2, "0")}</span>
            <div><strong>${escapeHtml(entry.pattern)}${getNotesForPattern(entry.lang, entry.pattern).length ? ` <span class="note-badge" title="Bạn đã ghi chú mẫu này">📝</span>` : ""}</strong><small>${escapeHtml(entry.meaning)}</small></div>
          </li>
        `,
          )
          .join("")}
      </ol>
      <div class="lesson-action">
        <span>${total} ngữ pháp · ${lesson.practiceCount} câu luyện tập</span>
        <div class="lesson-buttons">
          <button class="primary-button" id="grammar-next">Tiếp theo <span>→</span></button>
        </div>
      </div>
    </article>
  `
    : `
    <div class="practice-progress"><span style="width:${Math.round((step / total) * 100)}%"></span></div>
    <div class="question-count">NGỮ PHÁP ${step} <span>/ ${total}</span></div>
    <article class="lesson-content grammar-lesson">
      <p class="eyebrow">MẪU CÂU</p>
      <h1 class="grammar-pattern">${escapeHtml(item.pattern)}</h1>
      <section class="explanation-block">
        <h2>💡 Ý nghĩa</h2>
        <p>${escapeHtml(item.meaning)}</p>
      </section>
      <section class="examples-block">
        <h2>✍️ Cách dùng · Ví dụ</h2>
        ${
          item.example
            ? `
          <p class="grammar-example">${highlightText(item.example, item.highlight)}
            <button class="speak-word-button" type="button" data-speak-text="${escapeHtml(item.example)}" data-speak-lang="${item.lang}" aria-label="Nghe câu ví dụ">🔊 Nghe</button>
          </p>
          ${item.translation ? `<p class="grammar-translation">${escapeHtml(item.translation)}</p>` : ""}
        `
            : `<p class="study-hint">Mẫu này chưa có câu ví dụ.</p>`
        }
        <div id="note-add-slot"></div>
      </section>
      <div id="note-view-slot"></div>
      <div class="lesson-action">
        <span>${isLast ? `${lesson.practiceCount} câu luyện tập đang chờ` : `Còn ${total - step} ngữ pháp nữa`}</span>
        <div class="lesson-buttons">
          <button class="primary-button" id="grammar-next">${isLast ? (done ? "Ôn tập lại" : "Bắt đầu luyện tập") : "Tiếp theo"} <span>→</span></button>
        </div>
      </div>
    </article>
  `;

  app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="back">${step === 0 ? "← Danh sách bài" : "← Quay lại"}</button>
      <span class="header-tag">${escapeHtml(lesson.title)}</span>
    </header>
    ${body}
  `;

  // Ghi chú của tôi: có ghi chú mới hiện khối "Ghi chú của tôi"; chưa có thì ẩn,
  // chỉ còn nút ＋ Thêm ghi chú trong khối "Cách dùng · Ví dụ".
  const addSlot = document.querySelector<HTMLDivElement>("#note-add-slot");
  const viewSlot = document.querySelector<HTMLDivElement>("#note-view-slot");
  let savedNote = item ? getGrammarNote(item.lang, item.pattern) : "";
  let editing = false;
  let noteMessage = "";
  let noteError = false;
  const persistNote = (value: string): boolean => {
    if (!item) return false;
    const ok = setGrammarNote(item.lang, item.pattern, value);
    if (ok) savedNote = value;
    noteMessage = ok
      ? value
        ? "Đã lưu."
        : "Đã xóa ghi chú."
      : "Không lưu được: trình duyệt đang tắt bộ nhớ cục bộ.";
    noteError = !ok;
    return ok;
  };
  const drawNote = (): void => {
    if (!item || !addSlot || !viewSlot) return;
    const status = noteMessage
      ? `<span class="study-edit-status${noteError ? " is-error" : ""}" aria-live="polite">${escapeHtml(noteMessage)}</span>`
      : "";
    if (editing) {
      addSlot.innerHTML = `
        <div class="note-editor">
          <p class="note-hint">Ghi cách phân biệt mẫu này với mẫu gần nghĩa, hoặc mẹo nhớ của riêng bạn.</p>
          <textarea id="grammar-note" rows="4" maxlength="1000" placeholder="Ví dụ: khác với ～ということもあって ở chỗ …">${escapeHtml(savedNote)}</textarea>
          <div class="note-actions">
            <button class="primary-button" id="save-note" type="button">Lưu ghi chú</button>
            <button class="secondary-button" id="cancel-note" type="button">Hủy</button>
            ${status}
          </div>
        </div>`;
    } else if (!savedNote) {
      addSlot.innerHTML = `<button class="add-usage-button" id="add-note" type="button" aria-label="Thêm ghi chú">＋ Thêm ghi chú</button>${status}`;
    } else {
      addSlot.innerHTML = "";
    }
    viewSlot.innerHTML =
      savedNote && !editing
        ? `
        <section class="note-block">
          <h2>📝 Ghi chú của tôi</h2>
          <p class="note-text">${escapeHtml(savedNote)}</p>
          <div class="note-actions">
            <button class="secondary-button" id="edit-note" type="button">Sửa</button>
            <button class="secondary-button" id="delete-note" type="button">Xóa</button>
            ${status}
          </div>
        </section>`
        : "";

    const textarea = addSlot.querySelector<HTMLTextAreaElement>("#grammar-note");
    textarea?.focus();
    textarea?.setSelectionRange(textarea.value.length, textarea.value.length);
    document.querySelector("#add-note")?.addEventListener("click", () => {
      editing = true;
      noteMessage = "";
      drawNote();
    });
    document.querySelector("#edit-note")?.addEventListener("click", () => {
      editing = true;
      noteMessage = "";
      drawNote();
    });
    document.querySelector("#cancel-note")?.addEventListener("click", () => {
      editing = false;
      noteMessage = "";
      drawNote();
    });
    document.querySelector("#save-note")?.addEventListener("click", () => {
      const ok = persistNote(textarea?.value.trim() ?? "");
      if (ok) editing = false;
      drawNote();
    });
    document.querySelector("#delete-note")?.addEventListener("click", () => {
      if (persistNote("")) editing = false;
      drawNote();
    });
  };
  // Lưu nốt ghi chú đang soạn dở khi rời khỏi mẫu câu
  const saveNote = (): void => {
    if (!item || !editing) return;
    const textarea = document.querySelector<HTMLTextAreaElement>("#grammar-note");
    const value = textarea?.value.trim() ?? savedNote;
    if (value !== savedNote) persistNote(value);
  };
  drawNote();

  document
    .querySelector<HTMLButtonElement>("#back")!
    .addEventListener("click", () => {
      saveNote();
      if (step === 0) {
        renderLessons();
        return;
      }
      grammarStep = step - 1;
      renderGrammarLesson();
      window.scrollTo(0, 0);
    });
  document
    .querySelector<HTMLButtonElement>("#grammar-next")!
    .addEventListener("click", () => {
      saveNote();
      if (isLast) {
        startPractice();
        return;
      }
      grammarStep = step + 1;
      renderGrammarLesson();
      window.scrollTo(0, 0);
    });
  bindSpeakButtons();
}

// Trang tổng hợp ghi chú ngữ pháp: xem, thêm, sửa, xóa
// ===== THAY THẾ toàn bộ hàm `renderGrammarNotes` cũ trong main.ts bằng đoạn này =====
// (đặt ngay vị trí cũ, sau renderGrammarLesson và trước startPractice)

type NoteDraft = {
  id?: string;
  patterns: string[];
  text: string;
  comparison?: GrammarComparison;
};
let noteDraft: NoteDraft = { patterns: [], text: "" };

function comparisonHtml(comparison: GrammarComparison): string {
  return `
    <section class="comparison-card">
      <h3>🤖 So sánh các ngữ pháp</h3>
      ${comparison.summary ? `<p class="comparison-summary">${escapeHtml(comparison.summary)}</p>` : ""}
      ${comparison.groups
        .map(
          (group) => `
        <div class="comparison-group">
          <h4>≈ ${escapeHtml(group.meaning)}</h4>
          <ul>
            ${group.items
              .map(
                (item) => `
              <li>
                <strong>${escapeHtml(item.pattern)}</strong>
                ${item.nuance ? `<p>${escapeHtml(item.nuance)}</p>` : ""}
                ${item.example ? `<p class="grammar-translation">${escapeHtml(item.example)}</p>` : ""}
              </li>
            `,
              )
              .join("")}
          </ul>
          ${group.tip ? `<p class="comparison-tip">💡 ${escapeHtml(group.tip)}</p>` : ""}
        </div>
      `,
        )
        .join("")}
    </section>
  `;
}

// Trang ghi chú ngữ pháp: chọn nhiều mẫu → (tùy chọn) nhờ AI so sánh → lưu
function renderGrammarNotes(message = ""): void {
  const notes = getGrammarNoteList(lang);

  // Thông tin từng mẫu câu (nghĩa + ví dụ) để hiển thị và gửi cho AI
  const info = new Map<string, { meaning: string; example: string }>();
  for (const unit of getLessons(lang, "grammar")) {
    for (const entry of unit.grammarItems ?? []) {
      if (!info.has(entry.pattern))
        info.set(entry.pattern, {
          meaning: entry.meaning,
          example: entry.example,
        });
    }
  }
  for (const note of notes) {
    note.patterns.forEach((pattern, index) => {
      if (!info.has(pattern))
        info.set(pattern, { meaning: note.meanings[index] ?? "", example: "" });
    });
  }
  const options = [...info.entries()].map(([pattern, value]) => ({
    pattern,
    ...value,
  }));

  app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="back">← Danh sách bài</button>
      <span class="header-tag">📝 Ghi chú ngữ pháp</span>
    </header>
    <section class="page-intro compact-intro">
      <p class="eyebrow">📝 GHI CHÚ</p>
      <h1>Ghi chú ngữ pháp</h1>
      <p>Chọn nhiều mẫu câu cùng lúc để so sánh. Bấm “AI so sánh” để AI gom các mẫu có nghĩa tiếng Việt giống nhau và chỉ ra điểm khác biệt, rồi bạn chỉ cần lưu. Ghi chú được lưu ngay trên trình duyệt này.</p>
    </section>
    <form class="word-form" id="note-form" autocomplete="off">
      ${noteDraft.id ? `<p class="note-hint">✎ Đang sửa một ghi chú đã lưu.</p>` : ""}
      <label>Chọn các mẫu ngữ pháp (chọn nhiều để so sánh)
        <input type="search" id="pattern-search" placeholder="Tìm theo mẫu câu hoặc nghĩa…" />
      </label>
      <div class="pattern-chips" id="pattern-chips"></div>
      <div class="pattern-picker" id="pattern-picker" role="group" aria-label="Danh sách mẫu ngữ pháp">
        ${options
          .map(
            (option) => `
          <label class="pattern-option" data-search="${escapeHtml(`${option.pattern} ${option.meaning}`.toLocaleLowerCase())}">
            <input type="checkbox" value="${escapeHtml(option.pattern)}" />
            <span><strong>${escapeHtml(option.pattern)}</strong>${option.meaning ? `<small>${escapeHtml(option.meaning)}</small>` : ""}</span>
          </label>
        `,
          )
          .join("")}
      </div>
      <div class="note-actions">
        <button class="secondary-button" id="compare-ai" type="button">🤖 AI so sánh</button>
        <span class="study-edit-status" id="compare-status" aria-live="polite"></span>
      </div>
      <div id="comparison-view"></div>
      <label>Ghi chú của tôi (không bắt buộc nếu đã có kết quả AI)
        <textarea name="text" rows="4" maxlength="1000" placeholder="Ví dụ: ～とあって dùng khi … còn ～ということもあって thì …">${escapeHtml(noteDraft.text)}</textarea>
      </label>
      ${message ? `<p class="form-error" role="alert">${escapeHtml(message)}</p>` : ""}
      <div class="note-actions">
        <button class="primary-button" type="submit">Lưu ghi chú <span>＋</span></button>
        ${noteDraft.id ? `<button class="secondary-button" id="cancel-note-edit" type="button">Hủy sửa</button>` : ""}
      </div>
    </form>
    <section class="custom-word-list">
      <div class="word-study-heading"><h2>${notes.length} ghi chú</h2></div>
      ${
        notes.length
          ? `
        <div class="word-study-list">
          ${notes
            .map(
              (note) => `
            <div class="grammar-note-item">
              <div class="grammar-note-main">
                <div class="pattern-chips">
                  ${note.patterns.map((pattern, index) => `<span class="pattern-chip is-static" title="${escapeHtml(note.meanings[index] ?? "")}">${escapeHtml(pattern)}</span>`).join("")}
                </div>
                ${note.text ? `<p class="grammar-note-text">${escapeHtml(note.text)}</p>` : ""}
                ${note.comparison ? `<details class="comparison-details"><summary>🤖 Xem kết quả so sánh</summary>${comparisonHtml(note.comparison)}</details>` : ""}
              </div>
              <div class="note-item-actions">
                <button class="edit-study-button" type="button" data-note-edit="${escapeHtml(note.id)}" aria-label="Sửa ghi chú">✎</button>
                <button class="delete-word" type="button" data-note-delete="${escapeHtml(note.id)}" aria-label="Xóa ghi chú">✕</button>
              </div>
            </div>
          `,
            )
            .join("")}
        </div>
      `
          : `<p class="study-hint">Chưa có ghi chú nào. Chọn một hoặc nhiều mẫu câu ở trên để bắt đầu.</p>`
      }
    </section>
  `;

  const form = document.querySelector<HTMLFormElement>("#note-form")!;
  const textArea = form.querySelector<HTMLTextAreaElement>(
    "textarea[name=text]",
  )!;
  const chips = form.querySelector<HTMLDivElement>("#pattern-chips")!;
  const compareButton = form.querySelector<HTMLButtonElement>("#compare-ai")!;
  const compareStatus = form.querySelector<HTMLSpanElement>("#compare-status")!;
  const comparisonView =
    form.querySelector<HTMLDivElement>("#comparison-view")!;
  const boxes = Array.from(
    form.querySelectorAll<HTMLInputElement>(".pattern-option input"),
  );

  const sync = (): void => {
    boxes.forEach((box) => {
      box.checked = noteDraft.patterns.includes(box.value);
    });
    chips.innerHTML = noteDraft.patterns.length
      ? noteDraft.patterns
          .map(
            (pattern) =>
              `<button type="button" class="pattern-chip" data-chip="${escapeHtml(pattern)}" aria-label="Bỏ chọn ${escapeHtml(pattern)}">${escapeHtml(pattern)} ✕</button>`,
          )
          .join("")
      : `<span class="note-hint">Chưa chọn mẫu nào.</span>`;
    chips
      .querySelectorAll<HTMLButtonElement>("[data-chip]")
      .forEach((button) => {
        button.addEventListener("click", () =>
          togglePattern(button.dataset.chip ?? ""),
        );
      });
    compareButton.disabled = noteDraft.patterns.length < 2;
    comparisonView.innerHTML = noteDraft.comparison
      ? comparisonHtml(noteDraft.comparison)
      : "";
  };

  // Đổi danh sách mẫu thì kết quả AI cũ không còn đúng nữa nên bỏ đi
  const togglePattern = (pattern: string): void => {
    if (!pattern) return;
    noteDraft.patterns = noteDraft.patterns.includes(pattern)
      ? noteDraft.patterns.filter((item) => item !== pattern)
      : [...noteDraft.patterns, pattern];
    noteDraft.comparison = undefined;
    compareStatus.textContent = "";
    sync();
  };

  boxes.forEach((box) =>
    box.addEventListener("change", () => togglePattern(box.value)),
  );
  textArea.addEventListener("input", () => {
    noteDraft.text = textArea.value;
  });
  form
    .querySelector<HTMLInputElement>("#pattern-search")!
    .addEventListener("input", (event) => {
      const keyword = (event.currentTarget as HTMLInputElement).value
        .trim()
        .toLocaleLowerCase();
      form
        .querySelectorAll<HTMLLabelElement>(".pattern-option")
        .forEach((option) => {
          option.hidden =
            !!keyword && !(option.dataset.search ?? "").includes(keyword);
        });
    });

  compareButton.addEventListener("click", async () => {
    if (noteDraft.patterns.length < 2) return;
    const requested = [...noteDraft.patterns];
    compareButton.disabled = true;
    compareStatus.textContent = "AI đang phân tích…";
    compareStatus.className = "study-edit-status";
    try {
      const comparison = await requestGrammarComparison(
        lang,
        requested.map((pattern) => ({
          pattern,
          meaning: info.get(pattern)?.meaning ?? "",
          example: info.get(pattern)?.example ?? "",
        })),
      );
      // Người học có thể đã đổi lựa chọn trong lúc chờ AI
      if (requested.join("\n") !== noteDraft.patterns.join("\n")) return;
      noteDraft.comparison = comparison;
      compareStatus.textContent =
        "Xong! Xem kết quả bên dưới rồi bấm “Lưu ghi chú”.";
    } catch (error) {
      compareStatus.textContent =
        error instanceof Error ? error.message : "Không phân tích được.";
      compareStatus.className = "study-edit-status is-error";
    } finally {
      sync();
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    noteDraft.text = textArea.value;
    const result = saveGrammarNote({
      id: noteDraft.id,
      lang,
      patterns: noteDraft.patterns,
      text: noteDraft.text,
      comparison: noteDraft.comparison,
    });
    if (result.ok === false) {
      renderGrammarNotes(result.error);
      return;
    }
    noteDraft = { patterns: [], text: "" };
    renderGrammarNotes();
  });
  document
    .querySelector<HTMLButtonElement>("#cancel-note-edit")
    ?.addEventListener("click", () => {
      noteDraft = { patterns: [], text: "" };
      renderGrammarNotes();
    });
  document
    .querySelector<HTMLButtonElement>("#back")!
    .addEventListener("click", () => {
      noteDraft = { patterns: [], text: "" };
      renderLessons();
    });

  app
    .querySelectorAll<HTMLButtonElement>("[data-note-edit]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        const note = notes.find((item) => item.id === button.dataset.noteEdit);
        if (!note) return;
        noteDraft = {
          id: note.id,
          patterns: [...note.patterns],
          text: note.text,
          comparison: note.comparison,
        };
        renderGrammarNotes();
        window.scrollTo(0, 0);
      });
    });
  app
    .querySelectorAll<HTMLButtonElement>("[data-note-delete]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        const id = button.dataset.noteDelete ?? "";
        deleteGrammarNote(id);
        if (noteDraft.id === id) noteDraft = { patterns: [], text: "" };
        renderGrammarNotes();
      });
    });

  sync();
}

function startPractice(): void {
  if (!lesson) return;
  grammarStep = 0;
  practiceStartedAt = Date.now();
  practiceLang = lang;
  questions = [
    ...(lesson.copyQuestions ?? []), // bước 1: chép lại từ
    ...lesson.questions, // bước 2: chọn đáp án
    ...(lesson.typingQuestions ?? []), // bước 3: gõ từ theo nghĩa
  ];
  questionIndex = 0;
  correctCount = 0;
  answered = false;
  selectedAnswer = "";
  renderPractice();
}

function renderPractice(): void {
  if (!lesson || !questions.length) return renderLessons();
  const question = questions[questionIndex];
  const progress = Math.round((questionIndex / questions.length) * 100);
  const userNote = question.notePattern
    ? getNoteHintsForPattern(lang, question.notePattern).join(" · ")
    : "";
  app.innerHTML = `
    <header class="page-header practice-header">
      <button class="back-button" id="exit-practice">← Thoát bài</button>
      <span class="header-tag">${escapeHtml(lesson.title)}</span>
    </header>
    <div class="practice-progress"><span style="width:${progress}%"></span></div>
    <div class="question-count">CÂU ${questionIndex + 1} <span>/ ${questions.length}</span></div>
    <article class="practice-card">
      ${question.passage ? `<div class="passage">${escapeHtml(question.passage)}</div>` : ""}
      <p class="eyebrow">${escapeHtml(question.label)}</p>
      ${question.sub ? `<p class="question-sub">${escapeHtml(question.sub)}</p>` : ""}
      <h1 class="practice-prompt">${escapeHtml(question.prompt)}</h1>
      ${
        question.kind !== "choice"
          ? `
        <form class="typing-form" id="typing-form" autocomplete="off">
          <input id="typing-input" class="typing-input ${answered ? (lastAnswerCorrect ? "answer-correct" : "answer-incorrect") : ""}"
            value="${answered ? escapeHtml(selectedAnswer) : ""}" ${answered ? "disabled" : ""}
            placeholder="${question.kind === "copy" ? "Chép lại từ…" : "Gõ đáp án…"}" autocapitalize="off" autocorrect="off" spellcheck="false" />
          ${answered ? "" : `<button class="primary-button" type="submit">Kiểm tra</button>`}
        </form>
      `
          : `
      <div class="answer-list">
        ${question.choices
          .map(
            (choice) => `
          <button class="answer-option" data-answer="${escapeHtml(choice)}" ${answered ? "disabled" : ""}>
            <span class="option-marker"></span>${escapeHtml(choice)}
          </button>
        `,
          )
          .join("")}
      </div>`
      }
      <div class="practice-actions">
        <button class="ask-ai-button" id="ask-ai" type="button">${answered ? "Hỏi AI giải thích thêm" : "💡 Gợi ý từ AI"}</button>
        <button class="primary-button" id="next-question">${questionIndex + 1 === questions.length ? "Xem kết quả" : "Câu tiếp theo"} <span>→</span></button>
      </div>

      ${
        answered
          ? `
        <section class="answer-feedback ${lastAnswerCorrect ? "feedback-correct" : "feedback-wrong"}">
          <strong>${lastAnswerCorrect ? "Đúng rồi! ✨" : `Chưa đúng. Đáp án là: ${escapeHtml(question.answers.join(" / "))}`}</strong>
          <p>${escapeHtml(question.explanation)}</p>
          ${userNote ? `<p class="feedback-note"><strong>Ghi chú của bạn:</strong> ${escapeHtml(userNote)}</p>` : ""}
        </section>
      `
          : ""
      }
    </article>
  `;
  document
    .querySelector<HTMLButtonElement>("#exit-practice")!
    .addEventListener("click", () => {
      commitPracticeTime();
      if (isChapterChallenge) renderLessons();
      else renderLesson();
    });
  document
    .querySelector<HTMLButtonElement>("#ask-ai")
    ?.addEventListener("click", () => {
      askAI(
        answered
          ? "Giải thích thêm giúp mình về câu này, kèm mẹo nhớ."
          : "Gợi ý giúp mình câu này, nhưng đừng nói thẳng đáp án.",
      );
    });
  if (!answered) {
    app
      .querySelectorAll<HTMLButtonElement>("[data-answer]")
      .forEach((button) => {
        button.addEventListener("click", () =>
          answerQuestion(button.dataset.answer ?? ""),
        );
      });
    const input = document.querySelector<HTMLInputElement>("#typing-input");
    document
      .querySelector<HTMLFormElement>("#typing-form")
      ?.addEventListener("submit", (event) => {
        event.preventDefault();
        if (input?.value.trim()) answerQuestion(input.value);
      });
    input?.focus();
  } else {
    document
      .querySelector<HTMLButtonElement>("#next-question")!
      .addEventListener("click", () => {
        questionIndex++;
        answered = false;
        if (questionIndex >= questions.length) renderLessonResult();
        else renderPractice();
      });
    const correctAnswer = question.answers[0];
    if (question.kind === "choice")
      app
        .querySelectorAll<HTMLButtonElement>("[data-answer]")
        .forEach((button) => {
          if (button.dataset.answer === correctAnswer)
            button.classList.add("answer-correct");
          else if (button.dataset.answer === selectedAnswer)
            button.classList.add("answer-incorrect");
        });
  }
}

function answerQuestion(answer: string): void {
  if (answered) return;
  const question = questions[questionIndex];
  lastAnswerCorrect =
    question.kind !== "choice"
      ? isTypedAnswerCorrect(question, answer, lang)
      : question.answers.includes(answer);
  selectedAnswer = answer;
  if (lastAnswerCorrect) correctCount++;
  answered = true;
  if (lastAnswerCorrect) {
    robotSay("Bạn giỏi quá! 🎉", 3500);
  } else {
    robotSay("Bạn cố lên nhé! Cần giải thích thì bảo mình.", 5000);
  }
  renderPractice();
}

function renderLessonResult(): void {
  if (!lesson) return renderLessons();
  commitPracticeTime();
  const percent = Math.round((correctCount / questions.length) * 100);
  const passed = percent >= 70;
  if (passed) completeLesson(lesson.id);
  app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="back">← Bài học</button>
      <span class="header-tag">${escapeHtml(lesson.title)}</span>
    </header>
    <section class="result-card">
      <div class="result-icon">${passed ? "🎉" : "🌱"}</div>
      <p class="eyebrow">${passed ? (isChapterChallenge ? "HOÀN THÀNH BÀI TỔNG HỢP" : "HOÀN THÀNH BÀI HỌC") : "CỨ LUYỆN TẬP THÊM"}</p>
      <h1>${correctCount}/${questions.length} câu đúng</h1>
      <p>${passed ? (isChapterChallenge ? "Bạn đã hoàn thành phần ôn tập tổng hợp của chặng này." : "Bạn đã nắm được phần chính. Bài học đã được đánh dấu hoàn thành.") : "Bạn cần đúng ít nhất 70% để hoàn thành. Xem lại phần giải thích rồi thử lại nhé."}</p>
      <div class="result-actions">
        <button class="secondary-button" id="retry">Làm lại</button>
        <button class="primary-button" id="lesson-list">Danh sách bài <span>→</span></button>
      </div>
    </section>
  `;
  document
    .querySelector<HTMLButtonElement>("#back")!
    .addEventListener("click", () => {
      if (isChapterChallenge) renderLessons();
      else renderLesson();
    });
  document
    .querySelector<HTMLButtonElement>("#retry")!
    .addEventListener("click", startPractice);
  document
    .querySelector<HTMLButtonElement>("#lesson-list")!
    .addEventListener("click", () => {
      if (isCustomLesson) renderCustomWords();
      else renderLessons();
    });
}

function getChatContext(): string {
  const parts: string[] = [
    `Đang học: ${lang === "en" ? "Tiếng Anh (TOEIC)" : "Tiếng Nhật (N1)"}`,
  ];
  if (course) parts.push(`Khóa học: ${course.title}`);
  if (lesson) {
    parts.push(`Bài học: ${lesson.title} - ${lesson.subtitle}`);
    if (lesson.studyItems?.length) {
      parts.push(
        "Từ trong bài: " +
          lesson.studyItems
            .map(
              (i) =>
                `${i.term}${i.reading ? `(${i.reading})` : ""} = ${i.meaning}`,
            )
            .join("; "),
      );
    }
    if (lesson.grammarItems?.length) {
      parts.push(
        "Ngữ pháp trong bài: " +
          lesson.grammarItems
            .map((i) => `${i.pattern} = ${i.meaning}`)
            .join("; "),
      );
      const viewing =
        grammarStep > 0 && !practiceStartedAt
          ? lesson.grammarItems[grammarStep - 1]
          : undefined;
      if (viewing) {
        parts.push(
          `Đang xem mẫu: ${viewing.pattern}${viewing.example ? ` · Ví dụ: ${viewing.example}` : ""}`,
        );
      }
    }
  }
  const q = practiceStartedAt ? questions[questionIndex] : undefined;
  if (q) {
    parts.push(`Câu hỏi đang làm: ${q.prompt}`);
    if (q.kind === "choice")
      parts.push(`Các lựa chọn: ${q.choices.join(" | ")}`);
    if (answered) {
      parts.push(
        `Người học đã trả lời. Đáp án đúng: ${q.answers.join(" / ")}. Giải thích: ${q.explanation}`,
      );
    } else {
      parts.push(
        "Người học CHƯA trả lời câu này, không được nói thẳng đáp án.",
      );
    }
  }
  return parts.join("\n");
}

async function boot(): Promise<void> {
  app.innerHTML = `<section class="welcome-shell loading-screen"><p class="eyebrow">SURVIVAL QUIZ</p><h1>Đang tải lộ trình…</h1></section>`;
  if (getSupabaseConfigStatus()) {
    try {
      setQuizData(await loadQuizData());
    } catch (error) {
      dataNotice = `${error instanceof Error ? error.message : "Không kết nối được Supabase."} Đang dùng dữ liệu mẫu.`;
    }
  } else {
    dataNotice = "Chưa có cấu hình Supabase; đang dùng dữ liệu mẫu.";
  }
  initChat(getChatContext);
  renderLanguages();
  // Robot chào khi vừa mở web
  setTimeout(() => robotSay("Chào bạn, hôm nay học gì?", 5000), 600);
}

void boot();
