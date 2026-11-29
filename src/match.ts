import { addToNotebook, removeFromNotebook } from "./quiz";
import type { Lang, StudyPair } from "./quiz";

type Card = { key: number; pair: number; side: "term" | "meaning"; matched: boolean };

export type MatchOptions = {
  app: HTMLElement;
  lang: Lang;
  pairs: StudyPair[];
  title: string;
  subtitle: string;
  saveWrong: boolean;
  clearMastered?: boolean;
  onExit: () => void;
  onFinish?: () => void;
};

let soundOn = true;
let timerId: number | undefined;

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

function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function stopTimer(): void {
  if (timerId !== undefined) window.clearInterval(timerId);
  timerId = undefined;
}

function speak(text: string, lang: Lang): void {
  if (!soundOn || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang === "ja" ? "ja-JP" : "en-US";
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
}

export function renderMatchSetup(opts: MatchOptions): void {
  stopTimer();
  const available = opts.pairs.length;
  const base = [6, 8, 10, 12].filter((n) => n <= available);
  const counts = available < 2 ? [] : base.length ? base : [available];
  opts.app.innerHTML = `
    <header class="page-header">
      <button class="back-button" id="match-back">← Quay lại</button>
      <span class="header-tag">🃏 ${esc(opts.title)}</span>
    </header>
    <section class="page-intro compact-intro">
      <p class="eyebrow">🃏 TRÒ CHƠI</p>
      <h1>Ghép thẻ từ vựng</h1>
      <p>${esc(opts.subtitle)} Bấm vào thẻ ${opts.lang === "ja" ? "tiếng Nhật" : "tiếng Anh"} để nghe phát âm. Từ ghép sai sẽ được lưu vào Sổ từ.</p>
    </section>
    ${counts.length ? `
      <section class="match-setup">
        <h2>Chọn số từ muốn chơi</h2>
        <div class="match-count-list">
          ${counts.map((n) => `<button class="match-count" data-count="${n}"><strong>${n}</strong><small>cặp thẻ</small></button>`).join("")}
        </div>
      </section>
    ` : `<p class="study-hint">Cần ít nhất 2 từ để chơi ghép thẻ.</p>`}
  `;
  opts.app.querySelector<HTMLButtonElement>("#match-back")!.addEventListener("click", opts.onExit);
  opts.app.querySelectorAll<HTMLButtonElement>("[data-count]").forEach((button) => {
    button.addEventListener("click", () => startMatchGame(opts, Number(button.dataset.count)));
  });
}

function startMatchGame(opts: MatchOptions, count: number): void {
  stopTimer();
  const chosen = shuffle(opts.pairs).slice(0, count);
  const cards: Card[] = shuffle(chosen.flatMap((_, pair) => [
    { pair, side: "term" as const },
    { pair, side: "meaning" as const },
  ])).map((card, key) => ({ ...card, key, matched: false }));

  let selected: Card | undefined;
  let locked = false;
  let mistakes = 0;
  let remaining = chosen.length;
  const wrongPairs = new Set<number>();
  const startedAt = Date.now();
  const tag = opts.lang === "ja" ? "JP" : "EN";

  opts.app.innerHTML = `
    <div class="match-bar">
      <span class="match-chip" id="match-time">⏱ 0:00</span>
      <span class="match-chip" id="match-wrong">✕ sai 0</span>
      <span class="match-chip" id="match-left">còn ${remaining} cặp</span>
      <button class="match-chip match-sound" id="match-sound" aria-label="Bật hoặc tắt âm thanh">${soundOn ? "🔊" : "🔇"}</button>
      <button class="match-chip match-exit" id="match-exit">Thoát</button>
    </div>
    <div class="match-grid" id="match-grid">
      ${cards.map((card) => {
        const pair = chosen[card.pair];
        return card.side === "term"
          ? `<button class="match-card is-term" data-key="${card.key}"><small class="match-tag">${tag}</small><span class="match-main">${esc(pair.term)}</span>${pair.reading ? `<span class="match-sub">${esc(pair.reading)}</span>` : ""}</button>`
          : `<button class="match-card is-meaning" data-key="${card.key}"><small class="match-tag">VN</small><span class="match-main">${esc(pair.meaning)}</span></button>`;
      }).join("")}
    </div>
  `;

  const timeEl = opts.app.querySelector<HTMLElement>("#match-time")!;
  const wrongEl = opts.app.querySelector<HTMLElement>("#match-wrong")!;
  const leftEl = opts.app.querySelector<HTMLElement>("#match-left")!;
  const cardEl = (card: Card) => opts.app.querySelector<HTMLButtonElement>(`[data-key="${card.key}"]`)!;

  timerId = window.setInterval(() => {
    if (!timeEl.isConnected) return stopTimer();
    timeEl.textContent = `⏱ ${formatTime(Math.floor((Date.now() - startedAt) / 1000))}`;
  }, 500);

  opts.app.querySelector<HTMLButtonElement>("#match-sound")!.addEventListener("click", (event) => {
    soundOn = !soundOn;
    (event.currentTarget as HTMLElement).textContent = soundOn ? "🔊" : "🔇";
    if (!soundOn && "speechSynthesis" in window) window.speechSynthesis.cancel();
  });
  opts.app.querySelector<HTMLButtonElement>("#match-exit")!.addEventListener("click", () => {
    stopTimer();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    opts.onExit();
  });

  opts.app.querySelector<HTMLElement>("#match-grid")!.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-key]");
    if (!button || locked) return;
    const card = cards[Number(button.dataset.key)];
    if (!card || card.matched) return;
    if (card.side === "term") speak(chosen[card.pair].term, opts.lang);

    if (!selected) {
      selected = card;
      cardEl(card).classList.add("is-selected");
      return;
    }
    if (selected.key === card.key) {
      cardEl(card).classList.remove("is-selected");
      selected = undefined;
      return;
    }
    if (selected.side === card.side) {
      cardEl(selected).classList.remove("is-selected");
      selected = card;
      cardEl(card).classList.add("is-selected");
      return;
    }

    const first = selected;
    selected = undefined;
    if (first.pair === card.pair) {
      first.matched = card.matched = true;
      [first, card].forEach((item) => {
        cardEl(item).classList.remove("is-selected");
        cardEl(item).classList.add("is-matched");
        cardEl(item).disabled = true;
      });
      remaining--;
      leftEl.textContent = `còn ${remaining} cặp`;
      if (remaining === 0) window.setTimeout(finish, 600);
      return;
    }

    mistakes++;
    wrongPairs.add(first.pair);
    wrongPairs.add(card.pair);
    wrongEl.textContent = `✕ sai ${mistakes}`;
    locked = true;
    [first, card].forEach((item) => cardEl(item).classList.add("is-wrong"));
    window.setTimeout(() => {
      [first, card].forEach((item) => cardEl(item).classList.remove("is-wrong", "is-selected"));
      locked = false;
    }, 600);
  });

  function finish(): void {
    stopTimer();
    const seconds = Math.floor((Date.now() - startedAt) / 1000);
    const wrongList = [...wrongPairs].map((index) => chosen[index]);
    if (opts.saveWrong && wrongList.length) addToNotebook(opts.lang, wrongList);
    if (opts.clearMastered) {
      removeFromNotebook(opts.lang, chosen.filter((_, index) => !wrongPairs.has(index)).map((pair) => pair.term));
    }
    opts.onFinish?.();
    opts.app.innerHTML = `
      <section class="match-result">
        <p class="eyebrow">🎉 HOÀN THÀNH</p>
        <h1>${mistakes === 0 ? "Ghép đúng hết!" : "Làm tốt lắm!"}</h1>
        <div class="match-stats">
          <div><strong>${formatTime(seconds)}</strong><small>thời gian</small></div>
          <div><strong>${chosen.length}</strong><small>cặp thẻ</small></div>
          <div><strong>${mistakes}</strong><small>lần ghép sai</small></div>
        </div>
        ${wrongList.length ? `
          <h2>${opts.saveWrong ? `Đã lưu ${wrongList.length} từ vào Sổ từ` : `${wrongList.length} từ cần ôn thêm`}</h2>
          <div class="match-wrong-list">
            ${wrongList.map((pair) => `
              <div class="match-wrong-item">
                <strong>${esc(pair.term)}${pair.reading ? ` <small>${esc(pair.reading)}</small>` : ""}</strong>
                <span>${esc(pair.meaning)}</span>
              </div>
            `).join("")}
          </div>
        ` : `<p class="study-hint">Bạn không ghép sai từ nào.</p>`}
        <div class="lesson-buttons match-result-actions">
          <button class="secondary-button" id="match-leave">Quay lại</button>
          <button class="primary-button" id="match-again">Chơi lại <span>→</span></button>
        </div>
      </section>
    `;
    opts.app.querySelector<HTMLButtonElement>("#match-leave")!.addEventListener("click", opts.onExit);
    opts.app.querySelector<HTMLButtonElement>("#match-again")!.addEventListener("click", () => startMatchGame(opts, count));
  }
}
