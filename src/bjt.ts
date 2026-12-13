import { bjtLessons, bjtSamples, bjtWeeks } from "./bjtData";

type Progress = { scores: Record<number, number>; hard: string[]; wrong: string[] };
const KEY = "survival-quiz:bjt-v2";

function load(): Progress {
  try {
    return { scores: {}, hard: [], wrong: [], ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { scores: {}, hard: [], wrong: [] };
  }
}

function save(progress: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Không lưu được tiến độ nếu trình duyệt chặn bộ nhớ cục bộ.
  }
}

export function renderBjt(app: HTMLElement, onBack: () => void): void {
  const page = (back: () => void, title: string, body: string) => {
    app.innerHTML = `<header class="page-header"><button class="back-button" id="bjt-back">← Quay lại</button><span class="header-tag">💼 BJT · J2</span></header>
      <section class="page-intro"><h1>${title}</h1></section><div class="bjt">${body}</div>`;
    app.querySelector("#bjt-back")!.addEventListener("click", back);
    window.scrollTo(0, 0);
  };
  const on = (selector: string, run: (el: HTMLButtonElement) => void) =>
    app.querySelectorAll<HTMLButtonElement>(selector).forEach((el) => el.addEventListener("click", () => run(el)));
  const home = () => renderBjt(app, onBack);

  function roadmap(): void {
    const p = load();
    const done = Object.keys(p.scores).length;
    page(onBack, "Lộ trình 56 ngày", `
      <p>Mỗi ngày 60 phút. Đã hoàn thành ${done}/56 ngày. App không có phần nghe nên không thay thế đề thi BJT đầy đủ.</p>
      ${p.wrong.length ? `<button class="primary-button" id="bjt-review">Ôn ${p.wrong.length} câu sai</button>` : ""}
      ${bjtWeeks.map((week, w) => `<details ${w === 0 ? "open" : ""}><summary>Tuần ${w + 1} · ${week.title}</summary>
        ${week.days.map((name, d) => {
          const day = w * 7 + d + 1;
          const status = !bjtLessons[day] ? "Sắp có" : day in p.scores ? `✓ ${p.scores[day]}%` : "Chưa học";
          return `<button class="bjt-row" data-day="${day}" ${bjtLessons[day] ? "" : "disabled"}><span>Ngày ${day} · ${name}</span><small>${status}</small></button>`;
        }).join("")}</details>`).join("")}`);
    on("[data-day]", (el) => lesson(Number(el.dataset.day)));
    on("#bjt-review", () => quiz(load().wrong, 0, 0));
  }

  function lesson(day: number): void {
    const data = bjtLessons[day];
    const p = load();
    page(home, `Ngày ${day}`, `
      <h2>Từ vựng</h2><p>Chạm vào thẻ để xem cách đọc và nghĩa.</p>
      ${data.words.map(([kanji, kana, vi, ja, exVi]) => `<div class="bjt-word">
        <details><summary lang="ja">${kanji}</summary><p>${kana} · ${vi}${ja ? `<br><span lang="ja">${ja}</span><br>${exVi}` : ""}</p></details>
        <button class="back-button" data-hard="${kanji}" aria-pressed="${p.hard.includes(kanji)}">${p.hard.includes(kanji) ? "★" : "☆"} Cần ôn</button></div>`).join("")}
      <h2>Kính ngữ & ngữ pháp</h2><ul>${data.notes.map((n) => `<li>${n}</li>`).join("")}</ul>
      <h2>Luyện viết</h2><ol>${data.writing.map((w) => `<li>${w}</li>`).join("")}</ol>
      <details><summary>Gợi ý đáp án</summary><ul lang="ja">${bjtSamples.map((a) => `<li>${a}</li>`).join("")}</ul></details>
      <button class="primary-button" id="bjt-quiz">Làm bài tập</button>`);
    on("[data-hard]", (el) => {
      const next = load();
      const word = el.dataset.hard!;
      const marked = !next.hard.includes(word);
      next.hard = marked ? [...next.hard, word] : next.hard.filter((w) => w !== word);
      save(next);
      el.textContent = `${marked ? "★" : "☆"} Cần ôn`;
      el.setAttribute("aria-pressed", String(marked));
    });
    on("#bjt-quiz", () => quiz(data.questions.map((_, i) => `${day}:${i}`), 0, 0, day));
  }

  // ids có dạng "ngày:số câu"; day chỉ có khi làm bài của một ngày (không phải ôn câu sai).
  function quiz(ids: string[], index: number, correct: number, day?: number): void {
    if (index >= ids.length) {
      const score = Math.round((correct / ids.length) * 100);
      if (day) {
        const p = load();
        p.scores[day] = score;
        save(p);
      }
      page(home, "Kết quả", `<p>Đúng ${correct}/${ids.length} câu (${score}%).</p><button class="primary-button" id="bjt-home">Về lộ trình</button>`);
      on("#bjt-home", home);
      return;
    }
    const [d, i] = ids[index].split(":").map(Number);
    const q = bjtLessons[d]?.questions[i];
    if (!q) return quiz(ids.filter((_, n) => n !== index), index, correct, day);
    page(home, `Câu ${index + 1}/${ids.length}`, `
      ${q.passage ? `<p class="bjt-passage" lang="ja">${q.passage}</p>` : ""}<p lang="ja"><strong>${q.prompt}</strong></p>
      ${q.choices.map((c, n) => [c, n] as const).sort(() => Math.random() - 0.5).map(([c, n]) => `<button class="bjt-row" data-choice="${n}" lang="ja">${c}</button>`).join("")}
      <div id="bjt-feedback" aria-live="polite"></div>`);
    on("[data-choice]", (el) => {
      const ok = Number(el.dataset.choice) === q.answer;
      const p = load();
      p.wrong = p.wrong.filter((id) => id !== ids[index]);
      if (!ok) p.wrong.push(ids[index]);
      save(p);
      app.querySelectorAll<HTMLButtonElement>("[data-choice]").forEach((b) => (b.disabled = true));
      app.querySelector("#bjt-feedback")!.innerHTML = `<p>${ok ? "✅ Đúng." : `❌ Sai. Đáp án: ${q.choices[q.answer]}`}<br>${q.explain}</p><button class="primary-button" id="bjt-next">Tiếp tục</button>`;
      on("#bjt-next", () => quiz(ids, index + 1, correct + Number(ok), day));
    });
  }

  roadmap();
}
