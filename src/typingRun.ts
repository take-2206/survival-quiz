import type { Lang } from "./quiz";

type RunPair = { term: string; reading?: string; meaning: string; answers?: string[] };

export type TypingRunOptions = {
  app: HTMLElement;
  lang: Lang;
  pairs: RunPair[];
  title: string;
  subtitle: string;
  onExit: () => void;
};

type RoundState = {
  words: RunPair[];
  currentIndex: number;
  finished: boolean;
  startedAt: number;
  mistakes: number;
  streak: number;
  hp: number;
  score: number;
  gameOver: boolean;
  shown: number; // % tiến độ đã hiển thị ở lần render trước (để nhân vật chạy mượt)
  shownIndex: number; // số từ đã hiển thị ở lần render trước (để xu biến mất đúng lúc)
};

// ---------- ảnh nhân vật ----------
// Đặt 5 file PNG vào public/typing-run/: run-1.png, run-2.png, run-3.png, death.png, happy.png
const BASE: string = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
const SPRITES = {
  run: [1, 2, 3].map((n) => `${BASE}typing-run/run-${n}.png`),
  dead: `${BASE}typing-run/death.png`,
  happy: `${BASE}typing-run/happy.png`,
};
const MOVE_MS = 650; // thời gian nhân vật chạy tới vị trí mới (khớp với --move trong CSS)

let spritesPreloaded = false;
function preloadSprites(): void {
  if (spritesPreloaded) return;
  spritesPreloaded = true;
  [...SPRITES.run, SPRITES.dead, SPRITES.happy].forEach((src) => {
    const img = new Image();
    img.src = src;
  });
}

// ---------- dọn dẹp timer / viewport ----------
let timerId: number | undefined;
let moveTimer: number | undefined;
let outroTimer: number | undefined;
let viewportCleanup: (() => void) | undefined;

function stopTimer(): void {
  if (timerId !== undefined) window.clearInterval(timerId);
  if (moveTimer !== undefined) window.clearTimeout(moveTimer);
  if (outroTimer !== undefined) window.clearTimeout(outroTimer);
  timerId = moveTimer = outroTimer = undefined;
  viewportCleanup?.();
  viewportCleanup = undefined;
  document.body.classList.remove("typing-run-active");
}

// Khóa cuộn trang và bám theo chiều cao thật khi bàn phím điện thoại mở
function bindViewport(stage: HTMLElement): void {
  document.body.classList.add("typing-run-active");
  const vv = window.visualViewport;
  if (!vv) return;
  const sync = () => {
    stage.style.setProperty("--tr-vh", `${vv.height}px`);
    stage.style.setProperty("--tr-top", `${vv.offsetTop}px`);
  };
  sync();
  vv.addEventListener("resize", sync);
  vv.addEventListener("scroll", sync);
  viewportCleanup = () => {
    vv.removeEventListener("resize", sync);
    vv.removeEventListener("scroll", sync);
  };
}

// ---------- tiện ích ----------
function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalizeInput(value: string, lang: Lang): string {
  const normalized = value.normalize("NFKC").trim().toLocaleLowerCase();
  return lang === "ja" ? normalized.replace(/\s+/g, "") : normalized.replace(/\s+/g, " ");
}

function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function hpIcons(hp: number): string {
  return [1, 2, 3]
    .map((n) => `<span class="${hp >= n ? "heart-full" : "heart-empty"}">${hp >= n ? "❤" : "♡"}</span>`)
    .join("");
}

// vị trí nhân vật (% từ trái) theo tiến độ 0..100
const toLeft = (progress: number): number => 14 + progress * 0.56;

function speak(text: string, lang: Lang): void {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = lang === "ja" ? "ja-JP" : "en-US";
  window.speechSynthesis.speak(utter);
}

function isCorrectWord(lang: Lang, answer: string, pair: RunPair): boolean {
  const typed = normalizeInput(answer, lang);
  if (!typed) return false;
  const candidates = pair.answers?.length
    ? pair.answers
    : [pair.term, ...(pair.reading ? [pair.reading] : [])];
  return candidates.some((item) => normalizeInput(item, lang) === typed);
}

// ---------- màn chọn độ dài ----------
export function renderTypingRunSetup(opts: TypingRunOptions): void {
  stopTimer();
  preloadSprites();
  const available = opts.pairs.length;
  const counts = [6, 8, 10, 12].filter((count) => count <= available);
  const playable = available >= 4;

  opts.app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="typing-run-back">← Quay lại</button>
      <span class="header-tag">🏃 ${esc(opts.title)}</span>
    </header>
    <section class="page-intro compact-intro">
      <p class="eyebrow">TRÒ CHƠI GÕ TỪ</p>
      <h1>Đường đua từ vựng</h1>
      <p>${esc(opts.subtitle)} Gõ đúng từ để nhân vật chạy về phía lâu đài, gõ sai sẽ mất tim.</p>
    </section>
    ${playable ? `
      <section class="typing-run-setup">
        <h2>Chọn độ dài màn chơi</h2>
        <div class="typing-run-count-list">
          ${counts.map((count) => `<button class="typing-run-count" data-count="${count}"><strong>${count}</strong><small>từ</small></button>`).join("")}
        </div>
      </section>
    ` : `
      <p class="study-hint">Cần ít nhất 4 từ để chơi. Hãy hoàn thành thêm bài từ vựng.</p>
    `}
  `;

  opts.app.querySelector<HTMLButtonElement>("#typing-run-back")!.addEventListener("click", opts.onExit);
  opts.app.querySelectorAll<HTMLButtonElement>("[data-count]").forEach((button) => {
    button.addEventListener("click", () => {
      startTypingRun(opts, Number(button.dataset.count));
    });
  });
}

function startTypingRun(opts: TypingRunOptions, count: number): void {
  const words = shuffle(opts.pairs).slice(0, count);
  const state: RoundState = {
    words,
    currentIndex: 0,
    finished: false,
    startedAt: Date.now(),
    mistakes: 0,
    streak: 0,
    hp: 3,
    score: 0,
    gameOver: false,
    shown: 0,
    shownIndex: 0,
  };

  renderTypingRunRound(opts, state, "");
}

// ---------- màn chơi ----------
function renderTypingRunRound(opts: TypingRunOptions, state: RoundState, notice: string, hurt = false): void {
  stopTimer();

  const total = state.words.length;
  const dead = state.finished && state.gameOver;
  const win = state.finished && !state.gameOver;
  const idx = Math.min(state.currentIndex, total - 1);
  const current = state.words[idx];
  const progress = Math.round((state.currentIndex / Math.max(1, total)) * 100);
  const elapsed = Math.floor((Date.now() - state.startedAt) / 1000);
  const stageNo = Math.floor(idx / 3) + 1;

  const fromLeft = toLeft(state.shown);
  const toLeftPos = toLeft(progress);
  const moved = progress !== state.shown;
  const prevIndex = state.shownIndex;
  state.shown = progress;
  state.shownIndex = state.currentIndex;

  // mỗi từ là một đồng xu trên đường chạy; nhân vật chạy tới đâu thì ăn xu tới đó
  const coins = state.words
    .map((_, i) => {
      const left = toLeft(((i + 1) / total) * 100);
      const cls = i < prevIndex ? "is-gone" : i < state.currentIndex ? "is-got" : "";
      return `<i class="typing-run-coin ${cls}" style="left:${left}%"></i>`;
    })
    .join("");

  const playerHtml = dead
    ? `<img class="typing-run-dead" src="${SPRITES.dead}" alt="" draggable="false" />`
    : `<div class="typing-run-runner">${SPRITES.run
        .map((src, i) => `<img class="tr-f tr-f${i + 1}" src="${src}" alt="" draggable="false" />`)
        .join("")}</div>`;

  const locked = state.finished ? "disabled" : "";
  const stageClass = ["typing-run-stage", hurt ? "is-hurt" : "", dead ? "is-dead" : "", win ? "is-win" : ""]
    .filter(Boolean)
    .join(" ");

  opts.app.innerHTML = `
    <div class="${stageClass}" style="--move:${MOVE_MS}ms" aria-label="Màn chơi gõ từ">
      <header class="typing-run-hud">
        <div class="typing-run-pill typing-run-hp">
          <b>HP</b><span class="typing-run-hearts">${hpIcons(state.hp)}</span>
        </div>
        <div class="typing-run-stat">
          <span class="typing-run-stat-icon" aria-hidden="true">⭐</span>
          <span><small>SCORE</small><strong>${state.score}</strong></span>
        </div>
        <div class="typing-run-level"><i aria-hidden="true">✦</i><span>LEVEL 1-${stageNo}</span><i aria-hidden="true">✦</i></div>
        <div class="typing-run-stat">
          <span class="typing-run-stat-icon" aria-hidden="true">⏱</span>
          <span><small>TIME</small><strong id="typing-run-time">${formatTime(elapsed)}</strong></span>
        </div>
        <button class="typing-run-pause" id="typing-run-exit" aria-label="Thoát trò chơi">Ⅱ</button>
      </header>

      <section class="typing-run-card">
        <div class="typing-run-word-row">
          <button type="button" class="typing-run-speak" id="typing-run-speak" aria-label="Nghe phát âm">🔊</button>
          <h1>${esc(current.meaning)}</h1>
        </div>
        <div class="typing-run-divider"></div>
        <p class="typing-run-hint">Gõ từ ${opts.lang === "ja" ? "tiếng Nhật" : "tiếng Anh"}${current.reading ? " (chấp nhận kana)" : ""}</p>
      </section>

      <section class="typing-run-scene" aria-hidden="true">
        <div class="typing-run-cloud typing-run-cloud-a"></div>
        <div class="typing-run-cloud typing-run-cloud-b"></div>
        <div class="typing-run-cloud typing-run-cloud-c"></div>
        <div class="typing-run-hills"></div>
        <div class="typing-run-castle">🏰</div>
        <div class="typing-run-ground"></div>
        <span class="typing-run-flower" style="left:30%">🌼</span>
        <span class="typing-run-flower" style="left:58%">🌸</span>
        <span class="typing-run-flower" style="left:6%">🌼</span>
        ${coins}
        <div class="typing-run-player${moved && !dead ? " is-running" : ""}" id="typing-run-player" style="left:${moved ? fromLeft : toLeftPos}%">
          ${playerHtml}
        </div>
      </section>

      <div class="typing-run-tools">
        <span class="typing-run-flag">🚩 ${Math.min(state.currentIndex + 1, total)} / ${total}</span>
        <p class="typing-run-notice" id="typing-run-notice">${esc(notice || "Gõ đúng để nhân vật chạy tiếp.")}</p>
        <button type="button" class="typing-run-hint-btn" id="typing-run-hint" ${locked}>💡 ヒント</button>
      </div>

      <form id="typing-run-form" class="typing-run-dock" autocomplete="off">
        <span class="typing-run-keyboard" aria-hidden="true">⌨</span>
        <input id="typing-run-input" class="typing-run-input" placeholder="Nhập đáp án..." autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" ${locked} />
        <button class="typing-run-ok" type="submit" ${locked}>OK</button>
      </form>
    </div>
  `;

  const stageEl = opts.app.querySelector<HTMLElement>(".typing-run-stage")!;
  bindViewport(stageEl);

  const input = opts.app.querySelector<HTMLInputElement>("#typing-run-input");

  opts.app.querySelector<HTMLButtonElement>("#typing-run-exit")!.addEventListener("click", () => {
    stopTimer();
    opts.onExit();
  });

  opts.app.querySelector<HTMLButtonElement>("#typing-run-speak")!.addEventListener("click", () => {
    speak(current.term, opts.lang);
    input?.focus();
  });

  opts.app.querySelector<HTMLButtonElement>("#typing-run-hint")!.addEventListener("click", () => {
    const chars = [...current.term];
    const box = opts.app.querySelector<HTMLElement>("#typing-run-notice");
    if (box) box.textContent = `Gợi ý: bắt đầu bằng "${chars[0]}" · ${chars.length} ký tự`;
    input?.focus();
  });

  // nhân vật chạy mượt tới vị trí mới, hết quãng thì dừng animation chạy
  const player = opts.app.querySelector<HTMLElement>("#typing-run-player");
  if (player && moved) {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        player.style.left = `${toLeftPos}%`;
      }),
    );
    moveTimer = window.setTimeout(() => player.classList.remove("is-running"), MOVE_MS);
  }

  // kết thúc: chạy tới lâu đài (thắng) hoặc nằm xuống (hết HP) rồi mới sang màn kết quả
  if (state.finished) {
    outroTimer = window.setTimeout(
      () => renderTypingRunResult(opts, state),
      dead ? 1700 : MOVE_MS + 1000,
    );
    return;
  }

  input?.focus();

  timerId = window.setInterval(() => {
    const el = opts.app.querySelector<HTMLElement>("#typing-run-time");
    if (!el) {
      stopTimer();
      return;
    }
    el.textContent = formatTime(Math.floor((Date.now() - state.startedAt) / 1000));
  }, 1000);

  opts.app.querySelector<HTMLFormElement>("#typing-run-form")!.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = input?.value ?? "";
    if (!value.trim()) return;

    if (isCorrectWord(opts.lang, value, current)) {
      state.currentIndex++;
      state.streak++;
      state.score += 100 + (state.streak - 1) * 20;
      if (state.currentIndex >= total) {
        state.finished = true;
      }
      renderTypingRunRound(opts, state, "Perfect! Bạn chạy tiếp rồi.");
      return;
    }

    state.mistakes++;
    state.hp = Math.max(0, state.hp - 1);
    state.streak = 0;
    state.score = Math.max(0, state.score - 40);
    if (state.hp <= 0) {
      state.finished = true;
      state.gameOver = true;
    }
    renderTypingRunRound(
      opts,
      state,
      `Sai rồi. Đáp án: ${current.term}${current.reading ? ` (${current.reading})` : ""}`,
      true,
    );
  });
}

// ---------- màn kết quả ----------
function renderTypingRunResult(opts: TypingRunOptions, state: RoundState): void {
  stopTimer();
  const elapsed = Math.floor((Date.now() - state.startedAt) / 1000);
  const reached = state.currentIndex;
  const cleared = !state.gameOver && reached >= state.words.length;

  opts.app.innerHTML = `
    <section class="match-result">
      <img class="typing-run-result-sprite" src="${cleared ? SPRITES.happy : SPRITES.dead}" alt="" draggable="false" />
      <p class="eyebrow">${cleared ? "🏁 VỀ ĐÍCH" : "💥 HẾT HP"}</p>
      <h1>${cleared ? "Hoàn thành đường đua!" : "Thử lại nào!"}</h1>
      <div class="match-stats">
        <div><strong>${formatTime(elapsed)}</strong><small>thời gian</small></div>
        <div><strong>${reached}/${state.words.length}</strong><small>cột mốc</small></div>
        <div><strong>${state.score}</strong><small>điểm</small></div>
      </div>
      <p class="study-hint">${cleared ? "Bạn đã vượt hết cột mốc từ vựng của màn này." : "Bạn đã mất hết HP. Chơi lại để giữ combo và vượt xa hơn."}</p>
      <div class="lesson-buttons match-result-actions">
        <button class="secondary-button" id="typing-run-leave">Quay lại</button>
        <button class="primary-button" id="typing-run-again">Chơi lại <span>→</span></button>
      </div>
    </section>
  `;

  opts.app.querySelector<HTMLButtonElement>("#typing-run-leave")!.addEventListener("click", opts.onExit);
  opts.app.querySelector<HTMLButtonElement>("#typing-run-again")!.addEventListener("click", () => {
    startTypingRun(opts, state.words.length);
  });
}