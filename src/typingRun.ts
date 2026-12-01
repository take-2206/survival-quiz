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
};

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

function isCorrectWord(lang: Lang, answer: string, pair: RunPair): boolean {
  const typed = normalizeInput(answer, lang);
  if (!typed) return false;
  const candidates = pair.answers?.length
    ? pair.answers
    : [pair.term, ...(pair.reading ? [pair.reading] : [])];
  return candidates.some((item) => normalizeInput(item, lang) === typed);
}

export function renderTypingRunSetup(opts: TypingRunOptions): void {
  const available = opts.pairs.length;
  const playable = available >= 10;

  opts.app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="typing-run-back">← Quay lại</button>
      <span class="header-tag">🏃 ${esc(opts.title)}</span>
    </header>
    <section class="page-intro compact-intro">
      <p class="eyebrow">🏃 TRÒ CHƠI GÕ TỪ</p>
      <h1>Đường đua từ vựng</h1>
      <p>${esc(opts.subtitle)} Gõ đúng từ để nhân vật tiến về đích, gõ sai sẽ dừng lại.</p>
    </section>
    ${playable ? `
      <section class="typing-run-setup">
        <h2>Sẵn sàng cho màn chơi</h2>
        <p class="study-hint">Màn này gồm ${available} từ vựng ngẫu nhiên từ Supabase.</p>
        <button class="primary-button" id="typing-run-start">Bắt đầu <span>→</span></button>
      </section>
    ` : `
      <p class="study-hint">Chưa đủ dữ liệu để tạo màn 10 từ. Vui lòng bổ sung thêm từ vựng trên Supabase.</p>
    `}
  `;

  opts.app.querySelector<HTMLButtonElement>("#typing-run-back")!.addEventListener("click", opts.onExit);
  opts.app.querySelector<HTMLButtonElement>("#typing-run-start")?.addEventListener("click", () => {
    startTypingRun(opts, available);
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
  };

  renderTypingRunRound(opts, state, "");
}

function renderTypingRunRound(opts: TypingRunOptions, state: RoundState, notice: string): void {
  if (state.finished) {
    renderTypingRunResult(opts, state);
    return;
  }

  const total = state.words.length;
  const current = state.words[state.currentIndex];
  const progress = Math.round((state.currentIndex / Math.max(1, total)) * 100);
  const elapsed = Math.floor((Date.now() - state.startedAt) / 1000);

  opts.app.innerHTML = `
    <div class="typing-run-shell">
      <div class="typing-run-bar">
        <span class="typing-run-chip">⏱ ${formatTime(elapsed)}</span>
        <span class="typing-run-chip">✅ ${state.currentIndex}/${total}</span>
        <span class="typing-run-chip">❌ ${state.mistakes}</span>
        <span class="typing-run-chip">🔥 ${state.streak}</span>
        <button class="typing-run-chip typing-run-exit" id="typing-run-exit">Thoát</button>
      </div>

      <section class="typing-run-track" aria-label="Đường đua tiến độ">
        <div class="typing-run-track-bg"></div>
        <div class="typing-run-finish" aria-hidden="true">🏁</div>
        <div class="typing-run-player" style="left:${progress}%" aria-hidden="true">🏃</div>
        <section class="typing-run-card typing-run-card--overlay">
          <p class="eyebrow">TRẠM ${state.currentIndex + 1}/${total}</p>
          <h1>${esc(current.meaning)}</h1>
          <p class="typing-run-hint">Gõ từ ${opts.lang === "ja" ? "tiếng Nhật" : "tiếng Anh"}${current.reading ? " (chấp nhận cả cách đọc)" : ""}</p>
          <form id="typing-run-form" class="typing-run-form" autocomplete="off">
            <input id="typing-run-input" class="typing-run-input" placeholder="Nhập từ ở đây..." autocapitalize="off" autocorrect="off" spellcheck="false" />
            <button class="primary-button" type="submit">Tiến lên</button>
          </form>
          ${notice ? `<p class="typing-run-notice">${esc(notice)}</p>` : ""}
        </section>
      </section>
    </div>
  `;

  opts.app.querySelector<HTMLButtonElement>("#typing-run-exit")!.addEventListener("click", opts.onExit);
  const input = opts.app.querySelector<HTMLInputElement>("#typing-run-input");
  input?.focus();

  opts.app.querySelector<HTMLFormElement>("#typing-run-form")!.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = input?.value ?? "";
    if (!value.trim()) return;

    if (isCorrectWord(opts.lang, value, current)) {
      state.currentIndex++;
      state.streak++;
      if (state.currentIndex >= total) {
        state.finished = true;
      }
      renderTypingRunRound(opts, state, "Chính xác! Bạn đang chạy rất tốt.");
      return;
    }

    state.mistakes++;
    state.streak = 0;
    renderTypingRunRound(opts, state, `Chưa đúng. Đáp án: ${current.term}${current.reading ? ` (${current.reading})` : ""}`);
  });
}

function renderTypingRunResult(opts: TypingRunOptions, state: RoundState): void {
  const elapsed = Math.floor((Date.now() - state.startedAt) / 1000);
  const score = Math.max(0, state.words.length * 10 - state.mistakes * 2);

  opts.app.innerHTML = `
    <section class="match-result">
      <p class="eyebrow">🏁 VỀ ĐÍCH</p>
      <h1>Hoàn thành đường đua!</h1>
      <div class="match-stats">
        <div><strong>${formatTime(elapsed)}</strong><small>thời gian</small></div>
        <div><strong>${state.words.length}</strong><small>từ đúng</small></div>
        <div><strong>${score}</strong><small>điểm</small></div>
      </div>
      <p class="study-hint">Mẹo: tăng độ dài đường đua để luyện nhớ từ lâu hơn.</p>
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
