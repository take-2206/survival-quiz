import "./style.css";
import {
  addCustomWord, buildCustomLesson, getChapterChallenge, getChapterPairs, getCourseChapters, getCourses,
  getCustomWords, getLesson, getLessons, getNotebook, isTypedAnswerCorrect, removeCustomWord,
  removeFromNotebook, setQuizData,
} from "./quiz";
import { renderMatchSetup } from "./match";
import type { Course, CourseId, Lang, Lesson, Question } from "./quiz";
import { getSupabaseConfigStatus, loadQuizData } from "./supabase";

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
let practiceMode: "choice" | "typing" = "choice";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]!);
}

function progressKey(lessonId: string): string {
  return `survival-quiz-lesson-${lessonId}`;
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

function renderLanguages(): void {
  app.innerHTML = `
    <section class="welcome-shell">
      <p class="eyebrow">SURVIVAL QUIZ · LEARNING PATH</p>
      <h1>Học từng bước.<br><span>Tiến bộ mỗi ngày.</span></h1>
      <p class="welcome-copy">Chọn ngôn ngữ để bắt đầu lộ trình. Mỗi bài có phần giải thích ngắn, ví dụ và bài tập thực hành.</p>
      ${dataNotice ? `<p class="data-notice">${escapeHtml(dataNotice)}</p>` : ""}
      <div class="language-grid">
        <button class="language-card" id="lang-en">
          <span class="language-icon">🇬🇧</span>
          <span><strong>Tiếng Anh</strong><small>Từ vựng TOEIC</small></span>
          <span class="card-arrow">→</span>
        </button>
        <button class="language-card" id="lang-ja">
          <span class="language-icon">🇯🇵</span>
          <span><strong>Tiếng Nhật</strong><small>Từ vựng và ngữ pháp N1</small></span>
          <span class="card-arrow">→</span>
        </button>
      </div>
    </section>
  `;
  document.querySelector<HTMLButtonElement>("#lang-en")!.addEventListener("click", () => {
    lang = "en";
    renderCourses();
  });
  document.querySelector<HTMLButtonElement>("#lang-ja")!.addEventListener("click", () => {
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
      ${courses.map((item) => {
        const completed = item.lessons.filter((unit) => isLessonComplete(unit.id)).length;
        const percent = item.lessons.length ? Math.round(completed / item.lessons.length * 100) : 0;
        return `
          <button class="course-card" data-course="${item.id}">
            <span class="course-icon">${item.icon}</span>
            <span class="course-copy"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.description)}</small>
              <span class="course-progress"><span><i style="width:${percent}%"></i></span><small>${completed}/${item.lessons.length} bài hoàn thành</small></span>
            </span>
            <span class="card-arrow">→</span>
          </button>
        `;
      }).join("")}
    </div>
  `;
  document.querySelector<HTMLButtonElement>("#back")!.addEventListener("click", renderLanguages);
  app.querySelectorAll<HTMLButtonElement>("[data-course]").forEach((button) => {
    button.addEventListener("click", () => {
      course = courses.find((item) => item.id === button.dataset.course as CourseId);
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
      <h1>Các bài học</h1>
      <p>Đã hoàn thành ${completed} trên ${lessons.length} bài. Chọn một bài để xem nội dung.</p>
    </section>
    ${course.id === "vocab" ? `
      <button class="custom-words-card" id="open-custom">
        <span class="course-icon">✍️</span>
        <span class="course-copy"><strong>Từ của tôi</strong>
          <small>${getCustomWords(lang).length ? `${getCustomWords(lang).length} từ bạn đã thêm · luyện tập hoặc thêm từ mới` : "Tự nhập từ bạn muốn học rồi luyện tập"}</small></span>
        <span class="card-arrow">→</span>
      </button>
    ` : ""}
    ${course.id === "vocab" ? `
      <button class="custom-words-card" id="open-notebook">
        <span class="course-icon">📒</span>
        <span class="course-copy"><strong>Sổ từ</strong>
          <small>${getNotebook(lang).length ? `${getNotebook(lang).length} từ cần ôn · chơi ghép thẻ để nhớ lâu hơn` : "Từ ghép sai trong trò chơi sẽ được lưu ở đây"}</small></span>
        <span class="card-arrow">→</span>
      </button>
    ` : ""}
    <div class="chapter-list">
      ${chapters.map((chapter, chapterIndex) => {
        const chapterDone = chapter.filter((unit) => isLessonComplete(unit.id)).length;
        const chapterComplete = chapterDone === chapter.length;
        const challengeDone = isLessonComplete(`${lang}-${course!.id}-challenge-${chapterIndex + 1}`);
        const matchDone = isLessonComplete(`${lang}-vocab-match-${chapterIndex + 1}`);
        const start = chapterIndex * 10;
        return `
          <details class="chapter" ${chapterIndex === 0 ? "open" : ""}>
            <summary>
              <span class="chapter-marker">${String(chapterIndex + 1).padStart(2, "0")}</span>
              <span class="chapter-copy"><strong>Chặng ${chapterIndex + 1}</strong><small>${chapter.length} bài · ${chapterDone} hoàn thành</small></span>
              <span class="chapter-toggle">⌄</span>
            </summary>
            <div class="lesson-list">
              ${chapter.map((unit, index) => {
                const done = isLessonComplete(unit.id);
                return `
                  <button class="lesson-row ${done ? "is-complete" : ""}" data-lesson="${escapeHtml(unit.id)}">
                    <span class="lesson-number">${done ? "✓" : String(start + index + 1).padStart(2, "0")}</span>
                    <span class="lesson-copy"><strong>${escapeHtml(unit.title)}</strong><small>${escapeHtml(unit.subtitle)}</small></span>
                    <span class="card-arrow">→</span>
                  </button>
                `;
              }).join("")}
              ${supportsChallenges ? `
                <button class="chapter-challenge ${chapterComplete ? "is-unlocked" : "is-locked"} ${challengeDone ? "is-complete" : ""}"
                  data-challenge="${chapterIndex}" ${chapterComplete ? "" : "disabled"}>
                  <span class="challenge-icon">${challengeDone ? "✓" : chapterComplete ? "✦" : "🔒"}</span>
                  <span class="lesson-copy"><strong>${challengeDone ? "Bài tổng hợp · Đã hoàn thành" : "Bài tập tổng hợp"}</strong>
                    <small>${chapterComplete ? "Ôn lại kiến thức của cả chặng" : `Hoàn thành ${chapter.length - chapterDone} bài còn lại để mở`}</small></span>
                  <span class="card-arrow">${chapterComplete ? "→" : ""}</span>
                </button>
              ` : ""}
              ${course!.id === "vocab" ? `
                <button class="chapter-challenge ${chapterComplete ? "is-unlocked" : "is-locked"} ${matchDone ? "is-complete" : ""}"
                  data-match="${chapterIndex}" ${chapterComplete ? "" : "disabled"}>
                  <span class="challenge-icon">${matchDone ? "✓" : chapterComplete ? "🃏" : "🔒"}</span>
                  <span class="lesson-copy"><strong>${matchDone ? "Trò chơi ghép thẻ · Đã chơi" : "Trò chơi ghép thẻ"}</strong>
                    <small>${chapterComplete ? "Ghép từ với nghĩa, bấm thẻ để nghe phát âm" : `Hoàn thành ${chapter.length - chapterDone} bài còn lại để mở`}</small></span>
                  <span class="card-arrow">${chapterComplete ? "→" : ""}</span>
                </button>
              ` : ""}
            </div>
          </details>
        `;
      }).join("")}
    </div>
  `;
  document.querySelector<HTMLButtonElement>("#back")!.addEventListener("click", renderCourses);
  document.querySelector<HTMLButtonElement>("#open-custom")?.addEventListener("click", () => renderCustomWords());
  document.querySelector<HTMLButtonElement>("#open-notebook")?.addEventListener("click", renderNotebook);
  app.querySelectorAll<HTMLButtonElement>("[data-match]").forEach((button) => {
    button.addEventListener("click", () => startChapterMatch(Number(button.dataset.match)));
  });
  app.querySelectorAll<HTMLButtonElement>("[data-lesson]").forEach((button) => {
    button.addEventListener("click", () => {
      lesson = getLesson(button.dataset.lesson ?? "");
      isChapterChallenge = false;
      isCustomLesson = false;
      if (lesson) renderLesson();
    });
  });
  app.querySelectorAll<HTMLButtonElement>("[data-challenge]").forEach((button) => {
    button.addEventListener("click", () => startChapterChallenge(Number(button.dataset.challenge)));
  });
}

function renderCustomWords(message = "", draft: { text?: string; reading?: string; vi?: string; pos?: string; example?: string } = {}): void {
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
      <div class="word-study-heading"><h2>${items.length} từ đã thêm</h2>${items.length ? "<span>Luyện tập tối đa 10 từ ngẫu nhiên</span>" : ""}</div>
      ${items.length ? `
        <div class="word-study-list">
          ${[...items].reverse().map((item) => `
            <div class="custom-word-item">
              <div class="study-word"><strong>${escapeHtml(item.text)}</strong>${item.reading ? `<small>${escapeHtml(item.reading)}</small>` : ""}</div>
              <div class="study-meaning"><strong>${escapeHtml(item.vi)}</strong>${item.example ? `<small>${escapeHtml(item.example)}</small>` : ""}</div>
              <button class="delete-word" data-delete="${item.id}" aria-label="Xóa từ ${escapeHtml(item.text)}">✕</button>
            </div>
          `).join("")}
        </div>
        <div class="lesson-action"><span>${items.length} từ</span><button class="primary-button" id="practice-custom">Luyện tập từ của tôi <span>→</span></button></div>
      ` : `<p class="study-hint">Chưa có từ nào. Hãy thêm từ đầu tiên ở trên.</p>`}
    </section>
  `;
  document.querySelector<HTMLButtonElement>("#back")!.addEventListener("click", renderLessons);
  document.querySelector<HTMLFormElement>("#word-form")!.addEventListener("submit", (event) => {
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
    if (result.ok) {
      renderCustomWords();
      document.querySelector<HTMLInputElement>("input[name=text]")?.focus();
    } else {
      renderCustomWords(result.error, { text: field("text"), reading: field("reading"), vi: field("vi"), pos: field("pos"), example: field("example") });
    }
  });
  app.querySelectorAll<HTMLButtonElement>("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => {
      removeCustomWord(Number(button.dataset.delete));
      renderCustomWords();
    });
  });
  document.querySelector<HTMLButtonElement>("#practice-custom")?.addEventListener("click", () => {
    lesson = buildCustomLesson(lang);
    isChapterChallenge = false;
    isCustomLesson = true;
    if (lesson) renderLesson();
  });
}

function startChapterMatch(chapterIndex: number): void {
  if (!course) return;
  const chapter = getCourseChapters(lang, course.id)[chapterIndex];
  if (!chapter?.length || !chapter.every((unit) => isLessonComplete(unit.id))) return;
  renderMatchSetup({
    app,
    lang,
    pairs: getChapterPairs(lang, course.id, chapterIndex),
    title: `Chặng ${chapterIndex + 1}`,
    subtitle: `Ghép từ của ${chapter.length} bài trong Chặng ${chapterIndex + 1} với nghĩa tiếng Việt.`,
    saveWrong: true,
    onExit: renderLessons,
    onFinish: () => completeLesson(`${lang}-vocab-match-${chapterIndex + 1}`),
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
      ${items.length ? `
        <div class="word-study-list">
          ${[...items].reverse().map((item) => `
            <div class="custom-word-item">
              <div class="study-word"><strong>${escapeHtml(item.term)}</strong>${item.reading ? `<small>${escapeHtml(item.reading)}</small>` : ""}</div>
              <div class="study-meaning"><strong>${escapeHtml(item.meaning)}</strong></div>
              <button class="delete-word" data-remove="${escapeHtml(item.term)}" aria-label="Xóa ${escapeHtml(item.term)} khỏi sổ">✕</button>
            </div>
          `).join("")}
        </div>
        <div class="lesson-action"><span>${items.length} từ</span><button class="primary-button" id="play-notebook">🃏 Chơi ghép thẻ <span>→</span></button></div>
      ` : `<p class="study-hint">Sổ từ đang trống. Hãy chơi ghép thẻ ở cuối mỗi chặng.</p>`}
    </section>
  `;
  document.querySelector<HTMLButtonElement>("#back")!.addEventListener("click", renderLessons);
  app.querySelectorAll<HTMLButtonElement>("[data-remove]").forEach((button) => {
    button.addEventListener("click", () => {
      removeFromNotebook(lang, [button.dataset.remove ?? ""]);
      renderNotebook();
    });
  });
  document.querySelector<HTMLButtonElement>("#play-notebook")?.addEventListener("click", () => {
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
}

function startChapterChallenge(chapterIndex: number): void {
  if (!course || (course.id !== "vocab" && course.id !== "grammar")) return;
  const chapter = getCourseChapters(lang, course.id)[chapterIndex];
  if (!chapter?.length || !chapter.every((unit) => isLessonComplete(unit.id))) return;
  const questions = getChapterChallenge(lang, course.id, chapterIndex);
  if (!questions.length) return;

  isChapterChallenge = true;
  isCustomLesson = false;
  lesson = {
    id: `${lang}-${course.id}-challenge-${chapterIndex + 1}`,
    course: course.id,
    title: `Bài tổng hợp · Chặng ${chapterIndex + 1}`,
    subtitle: `${questions.length} câu ôn tập từ ${chapter.length} bài đã học`,
    explanation: "Bài này trộn câu hỏi từ các bài trong chặng. Hãy tự nhớ lại kiến thức trước khi xem gợi ý sau mỗi câu.",
    examples: [],
    practiceCount: questions.length,
    questions,
  };
  startPractice();
}

function renderLesson(): void {
  if (!lesson) return renderLessons();
  const done = isLessonComplete(lesson.id);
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
      ${lesson.studyItems?.length ? `
        <section class="word-study">
          <div class="word-study-heading"><h2>${lesson.studyItems.length} từ mới</h2><span>Đọc trước khi luyện</span></div>
          <div class="word-study-list">
            ${lesson.studyItems.map((item, index) => `
              <div class="word-study-item">
                <span class="study-index">${String(index + 1).padStart(2, "0")}</span>
                <div class="study-word"><strong>${escapeHtml(item.term)}</strong>${item.reading ? `<small>${escapeHtml(item.reading)}</small>` : ""}</div>
                <div class="study-meaning"><strong>${escapeHtml(item.meaning)}</strong>${item.details ? `<small>${escapeHtml(item.details)}</small>` : ""}</div>
              </div>
            `).join("")}
          </div>
          <p class="study-hint">Đọc và ghi nhớ 10 từ trước khi chuyển sang phần luyện tập.</p>
        </section>
      ` : `
        <section class="examples-block">
          <h2>Ví dụ</h2>
          <ul>${lesson.examples.map((example) => `<li>${escapeHtml(example)}</li>`).join("")}</ul>
        </section>
      `}
      <div class="lesson-action">
        <span>${lesson.studyItems?.length ? `${lesson.studyItems.length} từ mới · ` : ""}${lesson.practiceCount} câu luyện tập</span>
        <div class="lesson-buttons">
          ${lesson.typingQuestions?.length ? `<button class="secondary-button" id="start-typing">⌨️ Luyện gõ đáp án</button>` : ""}
          <button class="primary-button" id="start-practice">${done ? "Ôn tập lại" : "Bắt đầu luyện tập"} <span>→</span></button>
        </div>
      </div>
    </article>
  `;
  document.querySelector<HTMLButtonElement>("#back")!.addEventListener("click", () => {
    if (isCustomLesson) renderCustomWords();
    else renderLessons();
  });
  document.querySelector<HTMLButtonElement>("#start-practice")!.addEventListener("click", () => startPractice());
  document.querySelector<HTMLButtonElement>("#start-typing")?.addEventListener("click", startTypingPractice);
}

function startTypingPractice(): void {
  if (!lesson?.typingQuestions?.length) return;
  practiceMode = "typing";
  questions = [...lesson.typingQuestions];
  questionIndex = 0;
  correctCount = 0;
  answered = false;
  selectedAnswer = "";
  renderPractice();
}

function startPractice(): void {
  if (!lesson) return;
  practiceMode = "choice";
  questions = [...lesson.questions];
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
      ${question.kind === "typing" ? `
        <form class="typing-form" id="typing-form" autocomplete="off">
          <input id="typing-input" class="typing-input ${answered ? (lastAnswerCorrect ? "answer-correct" : "answer-incorrect") : ""}"
            value="${answered ? escapeHtml(selectedAnswer) : ""}" ${answered ? "disabled" : ""}
            placeholder="Gõ đáp án…" autocapitalize="off" autocorrect="off" spellcheck="false" />
          ${answered ? "" : `<button class="primary-button" type="submit">Kiểm tra</button>`}
        </form>
      ` : `
      <div class="answer-list">
        ${question.choices.map((choice) => `
          <button class="answer-option" data-answer="${escapeHtml(choice)}" ${answered ? "disabled" : ""}>
            <span class="option-marker"></span>${escapeHtml(choice)}
          </button>
        `).join("")}
      </div>`}
      ${answered ? `
        <section class="answer-feedback ${lastAnswerCorrect ? "feedback-correct" : "feedback-wrong"}">
          <strong>${lastAnswerCorrect ? "Đúng rồi! ✨" : `Chưa đúng. Đáp án là: ${escapeHtml(question.answers.join(" / "))}`}</strong>
          <p>${escapeHtml(question.explanation)}</p>
          <button class="primary-button" id="next-question">${questionIndex + 1 === questions.length ? "Xem kết quả" : "Câu tiếp theo"} <span>→</span></button>
        </section>
      ` : ""}
    </article>
  `;
  document.querySelector<HTMLButtonElement>("#exit-practice")!.addEventListener("click", () => {
    if (isChapterChallenge) renderLessons();
    else renderLesson();
  });
  if (!answered) {
    app.querySelectorAll<HTMLButtonElement>("[data-answer]").forEach((button) => {
      button.addEventListener("click", () => answerQuestion(button.dataset.answer ?? ""));
    });
    const input = document.querySelector<HTMLInputElement>("#typing-input");
    document.querySelector<HTMLFormElement>("#typing-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      if (input?.value.trim()) answerQuestion(input.value);
    });
    input?.focus();
  } else {
    document.querySelector<HTMLButtonElement>("#next-question")!.addEventListener("click", () => {
      questionIndex++;
      answered = false;
      if (questionIndex >= questions.length) renderLessonResult();
      else renderPractice();
    });
    const correctAnswer = question.answers[0];
    if (question.kind === "choice") app.querySelectorAll<HTMLButtonElement>("[data-answer]").forEach((button) => {
      if (button.dataset.answer === correctAnswer) button.classList.add("answer-correct");
      else if (button.dataset.answer === selectedAnswer) button.classList.add("answer-incorrect");
    });
  }
}

function answerQuestion(answer: string): void {
  if (answered) return;
  const question = questions[questionIndex];
  lastAnswerCorrect = question.kind === "typing"
    ? isTypedAnswerCorrect(question, answer, lang)
    : question.answers.includes(answer);
  selectedAnswer = answer;
  if (lastAnswerCorrect) correctCount++;
  answered = true;
  renderPractice();
}

function renderLessonResult(): void {
  if (!lesson) return renderLessons();
  const percent = Math.round(correctCount / questions.length * 100);
  const passed = percent >= 70;
  if (passed && practiceMode === "choice") completeLesson(lesson.id);
  app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="back">← Bài học</button>
      <span class="header-tag">${escapeHtml(lesson.title)}</span>
    </header>
    <section class="result-card">
      <div class="result-icon">${passed ? "🎉" : "🌱"}</div>
      <p class="eyebrow">${passed ? (isChapterChallenge ? "HOÀN THÀNH BÀI TỔNG HỢP" : "HOÀN THÀNH BÀI HỌC") : "CỨ LUYỆN TẬP THÊM"}</p>
      <h1>${correctCount}/${questions.length} câu đúng</h1>
      <p>${practiceMode === "typing" ? (passed ? "Bạn gõ khá chính xác! Bài luyện gõ không tính vào tiến độ, hãy làm thêm bài chọn nghĩa để hoàn thành bài học." : "Cần đúng ít nhất 70% để đạt. Xem lại danh sách từ rồi thử lại nhé.") : passed ? (isChapterChallenge ? "Bạn đã hoàn thành phần ôn tập tổng hợp của chặng này." : "Bạn đã nắm được phần chính. Bài học đã được đánh dấu hoàn thành.") : "Bạn cần đúng ít nhất 70% để hoàn thành. Xem lại phần giải thích rồi thử lại nhé."}</p>
      <div class="result-actions">
        <button class="secondary-button" id="retry">Làm lại</button>
        <button class="primary-button" id="lesson-list">Danh sách bài <span>→</span></button>
      </div>
    </section>
  `;
  document.querySelector<HTMLButtonElement>("#back")!.addEventListener("click", () => {
    if (isChapterChallenge) renderLessons();
    else renderLesson();
  });
  document.querySelector<HTMLButtonElement>("#retry")!.addEventListener("click", () => {
    if (practiceMode === "typing") startTypingPractice();
    else startPractice();
  });
  document.querySelector<HTMLButtonElement>("#lesson-list")!.addEventListener("click", () => {
    if (isCustomLesson) renderCustomWords();
    else renderLessons();
  });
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
  renderLanguages();
}

void boot();
