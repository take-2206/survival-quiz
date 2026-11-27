import "./style.css";
import { createQuestion } from "./quiz";
import type { Lang, Mode, Question } from "./quiz";

const app = document.querySelector<HTMLDivElement>("#app")!;

// ===== Cài đặt thời gian (lưu trong trình duyệt) =====
const TIME_OPTIONS: number[] = [5, 10, 15, 30];

function loadTime(): number {
  try {
    const n = Number(localStorage.getItem("survival-quiz-time"));
    // Chỉ nhận giá trị nằm trong danh sách cho phép, không thì dùng 10
    return TIME_OPTIONS.includes(n) ? n : 10;
  } catch {
    return 10;
  }
}

function saveTime(n: number): void {
  try {
    localStorage.setItem("survival-quiz-time", String(n));
  } catch {
    // không làm gì cả
  }
}

// ===== Trạng thái game =====
let lang: Lang = "en";
let mode: Mode = "vocab";
let lives = 3;
let score = 0;
let combo = 0;
let question: Question = createQuestion(mode, lang);
let locked = false;

let baseTime = loadTime();                 // số giây cho câu bấm nút
let timeLeft = baseTime;
let timerId: number | undefined;           // mã số đồng hồ đếm ngược
let nextId: number | undefined;            // mã số của "chờ chuyển câu" (setTimeout)

// Câu gõ chữ được gấp đôi thời gian
function timeLimit(): number {
  return question.kind === "typing" ? baseTime * 2 : baseTime;
}

function normalize(s: string): string {
  return s.trim().toLowerCase();
}

function pairName(l: Lang): string {
  return l === "en" ? "🇬🇧 Anh – Việt" : "🇯🇵 Nhật – Việt";
}

// ===== Điểm cao nhất: lưu riêng theo ngôn ngữ và chế độ =====
function bestKey(l: Lang, m: Mode): string {
  return `survival-quiz-best-${l}-${m}`;
}

function loadBest(l: Lang, m: Mode): number {
  try {
    return Number(localStorage.getItem(bestKey(l, m))) || 0;
  } catch {
    return 0;
  }
}

function saveBest(l: Lang, m: Mode, value: number): void {
  try {
    localStorage.setItem(bestKey(l, m), String(value));
  } catch {
    // không làm gì cả
  }
}

// Lưu điểm hiện tại nếu cao hơn kỷ lục (dùng khi thoát giữa chừng)
function saveIfRecord(): void {
  if (score > loadBest(lang, mode)) saveBest(lang, mode, score);
}

// ===== Hủy việc đang chờ =====
function cancelPending(): void {
  if (nextId !== undefined) {
    clearTimeout(nextId);
    nextId = undefined;
  }
}

// ===== Menu 1 (Trang chủ): chọn cặp ngôn ngữ =====
function renderMenu(): void {
  stopTimer();
  app.innerHTML = `
    <div class="card">
      <h1>Survival Quiz</h1>
      <p class="lang">Bạn muốn học ngôn ngữ nào?</p>
    </div>
    <div class="choices">
      <button class="choice" id="lang-en">
        ${pairName("en")}<br><small>Học tiếng Anh từ con số 0</small>
      </button>
      <button class="choice" id="lang-ja">
        ${pairName("ja")}<br><small>Học tiếng Nhật mức N1, dùng trong công ty</small>
      </button>
    </div>
  `;
  document.querySelector<HTMLButtonElement>("#lang-en")!
    .addEventListener("click", () => { lang = "en"; renderModeMenu(); });
  document.querySelector<HTMLButtonElement>("#lang-ja")!
    .addEventListener("click", () => { lang = "ja"; renderModeMenu(); });
}

// ===== Menu 2: chọn chế độ và thời gian =====
function renderModeMenu(): void {
  stopTimer();
  app.innerHTML = `
    <div class="card">
      <h1>${pairName(lang)}</h1>
      <p class="lang">Chọn chế độ học</p>
    </div>

    <p class="setting-label">⏱ Thời gian mỗi câu (câu gõ chữ gấp đôi)</p>
    <div class="time-options">
      ${TIME_OPTIONS.map(
        (t) =>
          `<button class="time-btn ${t === baseTime ? "active" : ""}" data-time="${t}">${t}s</button>`
      ).join("")}
    </div>

    <div class="choices">
      <button class="choice" id="mode-vocab">
        📖 Học từ vựng<br>
        <small>Chọn nghĩa · Gõ từ<br>🏆 Cao nhất: ${loadBest(lang, "vocab")}</small>
      </button>
      <button class="choice" id="mode-grammar">
        🧩 Học ngữ pháp<br>
        <small>Chọn nghĩa · Điền vào chỗ trống<br>🏆 Cao nhất: ${loadBest(lang, "grammar")}</small>
      </button>
      <button class="choice" id="back">🏠 Trang chủ</button>
    </div>
  `;

  // Bấm một nút thời gian: lưu lại rồi vẽ lại menu để nút "active" đổi chỗ
  app.querySelectorAll<HTMLButtonElement>(".time-btn").forEach((btn) =>
    btn.addEventListener("click", () => {
      baseTime = Number(btn.dataset.time);
      saveTime(baseTime);
      renderModeMenu();
    })
  );

  document.querySelector<HTMLButtonElement>("#mode-vocab")!
    .addEventListener("click", () => startGame("vocab"));
  document.querySelector<HTMLButtonElement>("#mode-grammar")!
    .addEventListener("click", () => startGame("grammar"));
  document.querySelector<HTMLButtonElement>("#back")!
    .addEventListener("click", renderMenu);
}

function startGame(m: Mode): void {
  cancelPending();
  stopTimer();
  mode = m;
  lives = 3;
  score = 0;
  combo = 0;
  locked = false;
  question = createQuestion(mode, lang);
  render();
}

// ===== Nút Home khi đang chơi =====
function goHome(): void {
  const ok = confirm("Thoát về trang chủ? Ván này sẽ kết thúc.");
  if (!ok) return;

  cancelPending();  // hủy "chờ chuyển câu" nếu đang có
  stopTimer();
  saveIfRecord();   // điểm đã đạt vẫn được tính kỷ lục
  renderMenu();
}

// ===== Vẽ màn hình câu hỏi =====
function render(): void {
  stopTimer();

  if (lives <= 0) {
    renderGameOver();
    return;
  }

  const q = question;

  const answerArea =
    q.kind === "choice"
      ? `<div class="choices">
           ${q.choices
             .map((c) => `<button class="choice" data-value="${c}">${c}</button>`)
             .join("")}
         </div>`
      : `<div class="typing">
           <input id="answer-input" type="text" autocomplete="off" placeholder="Gõ đáp án..." />
           <button class="choice" id="submit">Kiểm tra</button>
         </div>`;

  app.innerHTML = `
    <div class="hud">
      <button class="home-btn" id="home" title="Về trang chủ">←</button>
      <span>${"❤️".repeat(lives)}</span>
      <span>Điểm: ${score}</span>
      <span>Combo: ${combo}</span>
    </div>

    <div class="timer"><div class="timer-bar" id="timer-bar"></div></div>
    <p class="timer-text" id="timer-text">${timeLimit()}</p>

    <div class="card">
      <p class="lang">${pairName(lang)} · ${q.label}</p>
      <h1 class="word ${q.prompt.length > 12 ? "long" : ""}">${q.prompt}</h1>
      ${q.sub ? `<p class="reading">${q.sub}</p>` : ""}
    </div>

    ${answerArea}
  `;

  document.querySelector<HTMLButtonElement>("#home")!
    .addEventListener("click", goHome);

  if (q.kind === "choice") {
    app
      .querySelectorAll<HTMLButtonElement>(".choice")
      .forEach((btn) => btn.addEventListener("click", () => onAnswer(btn)));
  } else {
    const input = document.querySelector<HTMLInputElement>("#answer-input")!;
    input.focus();
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) onSubmit();
    });
    document.querySelector<HTMLButtonElement>("#submit")!
      .addEventListener("click", onSubmit);
  }

  startTimer();
}

// ===== Đồng hồ =====
function startTimer(): void {
  timeLeft = timeLimit();
  updateTimerView();

  timerId = window.setInterval(() => {
    timeLeft--;
    updateTimerView();
    if (timeLeft <= 0) onTimeout();
  }, 1000);
}

function stopTimer(): void {
  if (timerId !== undefined) {
    clearInterval(timerId);
    timerId = undefined;
  }
}

function updateTimerView(): void {
  const bar = document.querySelector<HTMLDivElement>("#timer-bar");
  const text = document.querySelector<HTMLParagraphElement>("#timer-text");
  if (!bar || !text) return;

  bar.style.width = `${(timeLeft / timeLimit()) * 100}%`;
  text.textContent = String(timeLeft);
  // Báo đỏ khi còn dưới 1/3 thời gian (và ít nhất là 3 giây cuối)
  bar.classList.toggle("danger", timeLeft <= Math.max(3, timeLimit() / 3));
}

// ===== Xử lý kết quả một câu =====
function resolveQuestion(correct: boolean, btn?: HTMLButtonElement): void {
  locked = true;
  stopTimer();

  if (correct) {
    score += 10 + combo * 2;
    combo++;
  } else {
    lives--;
    combo = 0;
  }

  if (question.kind === "choice") {
    if (btn) btn.classList.add(correct ? "correct" : "wrong");
    if (!correct) {
      app.querySelectorAll<HTMLButtonElement>(".choice").forEach((b) => {
        if (question.answers.includes(b.dataset.value ?? "")) b.classList.add("correct");
      });
    }
  } else {
    const input = document.querySelector<HTMLInputElement>("#answer-input")!;
    input.disabled = true;
    input.classList.add(correct ? "correct" : "wrong");
    if (!correct) {
      app.insertAdjacentHTML(
        "beforeend",
        `<p class="reveal">Đáp án: ${question.answers.join(" / ")}</p>`
      );
    }
  }

  const delay = correct ? 900 : 1600;
  // Lưu mã số vào nextId để có thể hủy nếu người chơi bấm Home
  nextId = window.setTimeout(() => {
    nextId = undefined;
    question = createQuestion(mode, lang);
    locked = false;
    render();
  }, delay);
}

function onAnswer(btn: HTMLButtonElement): void {
  if (locked) return;
  const chosen = btn.dataset.value ?? "";
  resolveQuestion(question.answers.includes(chosen), btn);
}

function onSubmit(): void {
  if (locked) return;
  const input = document.querySelector<HTMLInputElement>("#answer-input")!;
  const correct = question.answers.some((a) => normalize(a) === normalize(input.value));
  resolveQuestion(correct);
}

function onTimeout(): void {
  if (locked) return;
  resolveQuestion(false);
}

// ===== Màn Game Over =====
function renderGameOver(): void {
  const best = loadBest(lang, mode);
  const isNewRecord = score > best;
  if (isNewRecord) saveBest(lang, mode, score);

  app.innerHTML = `
    <div class="card">
      <h1>Game Over 💀</h1>
      <p class="final">Điểm của bạn: ${score}</p>
      ${
        isNewRecord
          ? `<p class="record">🎉 Kỷ lục mới!</p>`
          : `<p class="best">🏆 Cao nhất: ${best}</p>`
      }
    </div>
    <div class="choices">
      <button class="choice" id="restart">Chơi lại</button>
      <button class="choice" id="to-menu">Đổi chế độ / thời gian</button>
      <button class="choice" id="home">←</button>
    </div>
  `;
  document.querySelector<HTMLButtonElement>("#restart")!
    .addEventListener("click", () => startGame(mode));
  document.querySelector<HTMLButtonElement>("#to-menu")!
    .addEventListener("click", renderModeMenu);
  document.querySelector<HTMLButtonElement>("#home")!
    .addEventListener("click", renderMenu);
}

renderMenu();