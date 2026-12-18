import type { Lang } from "./quiz";

type RunPair = {
  term: string;
  reading?: string;
  meaning: string;
  answers?: string[];
};

export type TypingRunOptions = {
  app: HTMLElement;
  lang: Lang;
  pairs: RunPair[];
  title: string;
  subtitle: string;
  onExit: () => void;
};

type Box = {
  pair: RunPair;
  collected: boolean;
  x: number; // vị trí trên sân chơi (% từ trái)
  y: number; // vị trí trên sân chơi (% từ trên)
};

type RoundState = {
  boxes: Box[];
  active: number | null; // hộp đang được mở để trả lời
  startedAt: number;
  mistakes: number;
  streak: number;
  hp: number;
  score: number;
  finished: boolean;
  gameOver: boolean;
};

// ---------- dọn dẹp timer / viewport ----------
let timerId: number | undefined;
let outroTimer: number | undefined;
let viewportCleanup: (() => void) | undefined;

function stopTimer(): void {
  if (timerId !== undefined) window.clearInterval(timerId);
  if (outroTimer !== undefined) window.clearTimeout(outroTimer);
  timerId = outroTimer = undefined;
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

// rải hộp ngẫu nhiên khắp sân, cố gắng không chồng lên nhau
function scatterPositions(count: number): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  const minDx = 17;
  const minDy = 10;
  for (let i = 0; i < count; i++) {
    let best = { x: 50, y: 50 };
    let bestScore = -1;
    for (let attempt = 0; attempt < 60; attempt++) {
      const cand = { x: 8 + Math.random() * 84, y: 6 + Math.random() * 88 };
      const gap = points.length
        ? Math.min(
            ...points.map((p) =>
              Math.max(
                Math.abs(p.x - cand.x) / minDx,
                Math.abs(p.y - cand.y) / minDy,
              ),
            ),
          )
        : 99;
      if (gap >= 1) {
        best = cand;
        break;
      }
      if (gap > bestScore) {
        bestScore = gap;
        best = cand;
      }
    }
    points.push(best);
  }
  return points;
}

function normalizeInput(value: string, lang: Lang): string {
  const normalized = value.normalize("NFKC").trim().toLocaleLowerCase();
  return lang === "ja"
    ? normalized.replace(/\s+/g, "")
    : normalized.replace(/\s+/g, " ");
}

function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function hpIcons(hp: number): string {
  return [1, 2, 3]
    .map(
      (n) =>
        `<span class="${hp >= n ? "heart-full" : "heart-empty"}">${hp >= n ? "❤" : "♡"}</span>`,
    )
    .join("");
}

// ưu tiên giọng nữ: tên giọng nữ phổ biến trên Windows / macOS / iOS / Android / Chrome
const FEMALE_HINTS =
  /(female|woman|kyoko|o-ren|nanami|ayumi|haruka|mizuki|sayaka|samantha|zira|aria|jenny|karen|moira|tessa|victoria|fiona|susan|hazel|libby|sonia|emma|google (us|uk) english|google 日本語)/i;
const MALE_HINTS =
  /(male(?!.*female)|man\b|otoya|ichiro|hattori|keita|takumi|daniel|alex|fred|david|mark|george|james|guy|ryan|google uk english male)/i;

function pickFemaleVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  const prefix = lang === "ja" ? "ja" : "en";
  const voices = window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(prefix));
  return (
    voices.find((v) => FEMALE_HINTS.test(v.name) && !MALE_HINTS.test(v.name)) ??
    voices.find((v) => !MALE_HINTS.test(v.name))
  );
}

function speak(text: string, lang: Lang): void {
  if (!("speechSynthesis" in window)) return;
  const synth = window.speechSynthesis;
  const run = () => {
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === "ja" ? "ja-JP" : "en-US";
    const voice = pickFemaleVoice(lang);
    if (voice) utter.voice = voice;
    utter.pitch = 1.15; // cao hơn một chút để nghe giống giọng nữ
    utter.rate = 0.95;
    synth.speak(utter);
  };
  // danh sách giọng có thể chưa nạp xong ở lần bấm đầu tiên
  if (synth.getVoices().length === 0) {
    synth.addEventListener("voiceschanged", run, { once: true });
    return;
  }
  run();
}

function isCorrectWord(lang: Lang, answer: string, pair: RunPair): boolean {
  const typed = normalizeInput(answer, lang);
  if (!typed) return false;
  const candidates = pair.answers?.length
    ? pair.answers
    : [pair.term, ...(pair.reading ? [pair.reading] : [])];
  return candidates.some((item) => normalizeInput(item, lang) === typed);
}

// ---------- màn chọn số hộp ----------
export function renderTypingRunSetup(opts: TypingRunOptions): void {
  stopTimer();
  const available = opts.pairs.length;
  const counts = [6, 8, 10, 12].filter((count) => count <= available);
  const playable = available >= 4;

  opts.app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="typing-run-back">← Quay lại</button>
      <span class="header-tag">${esc(opts.title)}</span>
    </header>
    <section class="page-intro compact-intro">
      <p class="eyebrow">TRÒ CHƠI GÕ TỪ</p>
      <h1>Hộp mù từ vựng</h1>
      <p>${esc(opts.subtitle)} Click từng hộp quà để xem nghĩa tiếng Việt, gõ đúng từ để hộp biến mất và nhận một ngôi sao. Gõ sai sẽ mất tim.</p>
    </section>
    ${
      playable
        ? `
      <section class="typing-run-setup">
        <h2>Chọn số hộp cần thu</h2>
        <div class="typing-run-count-list">
          ${counts.map((count) => `<button class="typing-run-count" data-count="${count}"><strong>${count}</strong><small>hộp</small></button>`).join("")}
        </div>
      </section>
    `
        : `
      <p class="study-hint">Cần ít nhất 4 từ để chơi. Hãy hoàn thành thêm bài từ vựng.</p>
    `
    }
  `;

  opts.app
    .querySelector<HTMLButtonElement>("#typing-run-back")!
    .addEventListener("click", opts.onExit);
  opts.app
    .querySelectorAll<HTMLButtonElement>("[data-count]")
    .forEach((button) => {
      button.addEventListener("click", () =>
        startTypingRun(opts, Number(button.dataset.count)),
      );
    });
}

function startTypingRun(opts: TypingRunOptions, count: number): void {
  const words = shuffle(opts.pairs).slice(0, count);
  const spots = scatterPositions(words.length);
  const state: RoundState = {
    boxes: words.map((pair, i) => ({
      pair,
      collected: false,
      x: spots[i].x,
      y: spots[i].y,
    })),
    active: null,
    startedAt: Date.now(),
    mistakes: 0,
    streak: 0,
    hp: 3,
    score: 0,
    finished: false,
    gameOver: false,
  };
  renderRound(opts, state, "");
}

// ---------- màn chơi ----------
function renderRound(
  opts: TypingRunOptions,
  state: RoundState,
  notice: string,
  hurt = false,
): void {
  stopTimer();

  const total = state.boxes.length;
  const got = state.boxes.filter((b) => b.collected).length;
  const elapsed = Math.floor((Date.now() - state.startedAt) / 1000);
  const activeBox = state.active !== null ? state.boxes[state.active] : null;

  const boxesHtml = state.boxes
    .map((box, i) => {
      if (box.collected) return ""; // trả lời đúng thì hộp biến mất
      const cls = ["bb-box", state.active === i ? "is-active" : ""]
        .filter(Boolean)
        .join(" ");
      const disabled = state.finished ? "disabled" : "";
      return `
        <button type="button" class="${cls}" data-box="${i}" style="left:${box.x}%;top:${box.y}%;--i:${i}" ${disabled} aria-label="Hộp quà ${i + 1}">
          <span class="bb-box-lid"></span>
          <span class="bb-box-body"></span>
        </button>`;
    })
    .join("");

  const trayHtml = state.boxes
    .map(
      (box) =>
        `<span class="bb-slot${box.collected ? " is-filled" : ""}">${box.collected ? "⭐" : ""}</span>`,
    )
    .join("");

  const stageClass = [
    "typing-run-stage",
    "bb-stage",
    hurt ? "is-hurt" : "",
    state.gameOver ? "is-dead" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const modalHtml = activeBox
    ? `
      <div class="bb-modal" role="dialog" aria-modal="true">
        <form id="bb-form" class="bb-card" autocomplete="off">
          <div class="bb-card-top">
            <span class="bb-card-char"></span>
            <button type="button" class="typing-run-speak" id="bb-speak" aria-label="Nghe phát âm">🔊</button>
            <button type="button" class="bb-close" id="bb-close" aria-label="Đóng hộp">✕</button>
          </div>
          <h1 class="bb-meaning">${esc(activeBox.pair.meaning)}</h1>
          <p class="typing-run-hint">Gõ từ ${opts.lang === "ja" ? "tiếng Nhật" : "tiếng Anh"}${activeBox.pair.reading ? " (chấp nhận kana)" : ""}</p>
          <p class="typing-run-notice${hurt ? " is-wrong" : ""}" id="bb-notice">${esc(notice || "Gõ đúng để thu nhân vật.")}</p>
          <div class="typing-run-dock">
            <input id="bb-input" class="typing-run-input" placeholder="Nhập đáp án..." autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" />
            <button class="typing-run-ok" type="submit">OK</button>
          </div>
          <button type="button" class="typing-run-hint-btn" id="bb-hint">ヒント</button>
        </form>
      </div>`
    : "";

  opts.app.innerHTML = `
    <div class="${stageClass}" aria-label="Màn chơi hộp mù">
      <header class="typing-run-hud">
        <div class="typing-run-pill typing-run-hp">
          <b>HP</b><span class="typing-run-hearts">${hpIcons(state.hp)}</span>
        </div>
        <div class="typing-run-stat">
          <span><small>SCORE</small><strong>${state.score}</strong></span>
        </div>
        <div class="typing-run-level"><span>Đã thu ${got} / ${total}</span></div>
        <div class="typing-run-stat">
          <span><small>TIME</small><strong id="typing-run-time">${formatTime(elapsed)}</strong></span>
        </div>
        <button class="typing-run-pause" id="typing-run-exit" aria-label="Thoát trò chơi">Ⅱ</button>
      </header>

      <p class="bb-prompt">${
        state.finished ? "" : "Tìm và click các hộp quà rải khắp sân."
      }</p>

      <section class="bb-field">${boxesHtml}</section>

      <footer class="bb-tray" aria-label="Bộ sưu tập">
        <span class="bb-tray-label">Bộ sưu tập</span>
        <div class="bb-tray-slots">${trayHtml}</div>
      </footer>

      ${modalHtml}
    </div>
  `;

  const stageEl = opts.app.querySelector<HTMLElement>(".typing-run-stage")!;
  bindViewport(stageEl);

  opts.app
    .querySelector<HTMLButtonElement>("#typing-run-exit")!
    .addEventListener("click", () => {
      stopTimer();
      opts.onExit();
    });

  // kết thúc: chờ một chút cho người chơi thấy hộp cuối rồi sang màn kết quả
  if (state.finished) {
    outroTimer = window.setTimeout(
      () => renderResult(opts, state),
      state.gameOver ? 1200 : 1400,
    );
    return;
  }

  timerId = window.setInterval(() => {
    const el = opts.app.querySelector<HTMLElement>("#typing-run-time");
    if (!el) {
      stopTimer();
      return;
    }
    el.textContent = formatTime(
      Math.floor((Date.now() - state.startedAt) / 1000),
    );
  }, 1000);

  // click hộp để mở
  opts.app
    .querySelectorAll<HTMLButtonElement>("[data-box]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        state.active = Number(button.dataset.box);
        renderRound(opts, state, "");
      });
    });

  if (!activeBox) return;

  const input = opts.app.querySelector<HTMLInputElement>("#bb-input");
  input?.focus();

  opts.app
    .querySelector<HTMLButtonElement>("#bb-close")!
    .addEventListener("click", () => {
      state.active = null;
      renderRound(opts, state, "");
    });

  opts.app
    .querySelector<HTMLButtonElement>("#bb-speak")!
    .addEventListener("click", () => {
      speak(activeBox.pair.term, opts.lang);
      input?.focus();
    });

  opts.app
    .querySelector<HTMLButtonElement>("#bb-hint")!
    .addEventListener("click", () => {
      const chars = [...activeBox.pair.term];
      const box = opts.app.querySelector<HTMLElement>("#bb-notice");
      if (box)
        box.textContent = `Gợi ý: bắt đầu bằng "${chars[0]}" · ${chars.length} ký tự`;
      input?.focus();
    });

  opts.app
    .querySelector<HTMLFormElement>("#bb-form")!
    .addEventListener("submit", (event) => {
      event.preventDefault();
      const value = input?.value ?? "";
      if (!value.trim()) return;

      if (isCorrectWord(opts.lang, value, activeBox.pair)) {
        activeBox.collected = true;
        state.streak++;
        state.score += 100 + (state.streak - 1) * 20;
        state.active = null;
        if (state.boxes.every((b) => b.collected)) state.finished = true;
        renderRound(opts, state, "");
        return;
      }

      // sai: mất tim, hộp vẫn đóng, người chơi thử lại hoặc đóng hộp để chọn hộp khác
      state.mistakes++;
      state.hp = Math.max(0, state.hp - 1);
      state.streak = 0;
      state.score = Math.max(0, state.score - 40);
      if (state.hp <= 0) {
        state.finished = true;
        state.gameOver = true;
        state.active = null;
      }
      renderRound(
        opts,
        state,
        `Sai rồi. Đáp án: ${activeBox.pair.term}${activeBox.pair.reading ? ` (${activeBox.pair.reading})` : ""}`,
        true,
      );
    });
}

// ---------- màn kết quả ----------
function renderResult(opts: TypingRunOptions, state: RoundState): void {
  stopTimer();
  const elapsed = Math.floor((Date.now() - state.startedAt) / 1000);
  const total = state.boxes.length;
  const got = state.boxes.filter((b) => b.collected).length;
  const cleared = !state.gameOver && got >= total;

  opts.app.innerHTML = `
    <section class="match-result">
      <div class="bb-result-collection">
        ${state.boxes.map((b) => `<span class="bb-slot ${b.collected ? "is-filled" : ""}">${b.collected ? "⭐" : ""}</span>`).join("")}
      </div>
      <p class="eyebrow">${cleared ? "THU ĐỦ BỘ" : "HẾT HP"}</p>
      <h1>${cleared ? "Bạn đã thu đủ ngôi sao!" : "Thử lại nào!"}</h1>
      <div class="match-stats">
        <div><strong>${formatTime(elapsed)}</strong><small>thời gian</small></div>
        <div><strong>${got}/${total}</strong><small>ngôi sao</small></div>
        <div><strong>${state.score}</strong><small>điểm</small></div>
      </div>
      <p class="study-hint">${cleared ? "Bạn đã mở hết các hộp mù của màn này." : "Bạn đã mất hết HP. Chơi lại để thu nốt các hộp còn lại."}</p>
      <div class="lesson-buttons match-result-actions">
        <button class="secondary-button" id="typing-run-leave">Quay lại</button>
        <button class="primary-button" id="typing-run-again">Chơi lại <span>→</span></button>
      </div>
    </section>
  `;

  opts.app
    .querySelector<HTMLButtonElement>("#typing-run-leave")!
    .addEventListener("click", opts.onExit);
  opts.app
    .querySelector<HTMLButtonElement>("#typing-run-again")!
    .addEventListener("click", () => {
      startTypingRun(opts, total);
    });
}
