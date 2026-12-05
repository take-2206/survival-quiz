import { mountRobotMascot } from "./robotMascot";
type Msg = { role: "user" | "assistant"; content: string };

let sendMessage: ((text: string) => Promise<void>) | undefined;
let openPanel: (() => void) | undefined;

/** Bỏ các ký hiệu Markdown (**, *, ###, `...`) để hiển thị chữ thuần. */
function stripMarkdown(text: string): string {
  return text
    .replace(/```[a-z]*\n?([\s\S]*?)```/gi, "$1")   // khối code
    .replace(/`([^`]+)`/g, "$1")                    // `code`
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")             // ### tiêu đề
    .replace(/^\s*[*\-+]\s+/gm, "• ")               // * gạch đầu dòng -> •
    .replace(/(\*\*|__)(.*?)\1/g, "$2")             // **đậm**
    .replace(/(\*|_)(.*?)\1/g, "$2")                // *nghiêng*
    .replace(/\*+/g, "")                            // dấu * còn sót
    .replace(/\n{3,}/g, "\n\n")                     // bớt dòng trống thừa
    .trim();
}

/** Mở khung chat và gửi sẵn một câu hỏi. */
export function askAI(text: string): void {
  openPanel?.();
  void sendMessage?.(text);
}

export function initChat(getContext: () => string): void {
  if (document.querySelector("#ai-chat")) return;
  const history: Msg[] = [];

  const root = document.createElement("div");
  root.id = "ai-chat";
  root.innerHTML = `
  <button id="ai-chat-toggle" type="button" aria-label="Mở trợ lý AI"></button>
  
    <section id="ai-chat-panel" hidden>
      <header><strong>Trợ lý AI</strong><button id="ai-chat-close" type="button" aria-label="Đóng">✕</button></header>
      <div id="ai-chat-log" aria-live="polite"></div>
      <form id="ai-chat-form" autocomplete="off">
        <input id="ai-chat-input" placeholder="Hỏi về từ, ngữ pháp, câu đang làm…" maxlength="500" />
        <button type="submit">Gửi</button>
      </form>
    </section>
  `;
    document.body.appendChild(root);
  mountRobotMascot(root.querySelector<HTMLElement>("#ai-chat-toggle")!, { size: 56 });

 
  const panel = root.querySelector<HTMLElement>("#ai-chat-panel")!;
  const log = root.querySelector<HTMLDivElement>("#ai-chat-log")!;
  const input = root.querySelector<HTMLInputElement>("#ai-chat-input")!;
  const form = root.querySelector<HTMLFormElement>("#ai-chat-form")!;
  const submitBtn = form.querySelector<HTMLButtonElement>("button")!;
  let busy = false;

  function addLine(role: "user" | "ai" | "sys", text: string): HTMLDivElement {
    const el = document.createElement("div");
    el.className = `ai-msg ai-msg-${role}`;
    el.textContent = text; // textContent để tránh XSS
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  addLine("sys", "Xin chào! Mình có thể giải thích từ, ngữ pháp hoặc gợi ý cho câu bạn đang làm.");

  async function send(text: string): Promise<void> {
    const content = text.trim();
    if (!content || busy) return;
    busy = true;
    submitBtn.disabled = true;
    addLine("user", content);
    history.push({ role: "user", content });
    const pending = addLine("sys", "Đang trả lời…");
  
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history,
          context: getContext(),
        }),
      });

      const responseText = await res.text();

      let data: any;
      try {
        data = JSON.parse(responseText);
      } catch {
        throw new Error(
          `Server trả về dữ liệu không hợp lệ: ${responseText}`
        );
      }

      if (!res.ok) {
        throw new Error(
          data.error || `HTTP ${res.status}: ${responseText}`
        );
      }

      if (typeof data.reply !== "string") {
        throw new Error("Backend không trả về data.reply hợp lệ");
      }

      history.push({
        role: "assistant",
        content: data.reply,
      });

      pending.className = "ai-msg ai-msg-ai";
      pending.textContent = stripMarkdown(data.reply);

    } catch (error) {
      console.error("[AI Chat Error]", error);

      history.pop();

      pending.textContent =
        error instanceof Error
          ? `Lỗi AI: ${error.message}`
          : "Không gọi được AI, thử lại nhé.";

    } finally {
      busy = false;
      submitBtn.disabled = false;
      log.scrollTop = log.scrollHeight;
    }

  }

  sendMessage = send;
  openPanel = () => { panel.hidden = false; };

  root.querySelector("#ai-chat-toggle")!.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) input.focus();
  });
  root.querySelector("#ai-chat-close")!.addEventListener("click", () => { panel.hidden = true; });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value;
    input.value = "";
    void send(text);
  });
}