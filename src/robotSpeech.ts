// Bong bóng lời nhắn của robot trợ lý (chào khi mở web, khen khi đúng, động viên khi sai).
// Bong bóng nằm trong #ai-chat, ngay phía trên nút robot.

let hideTimer = 0;

export function robotSay(text: string, durationMs = 4000): void {
  const host = document.querySelector<HTMLElement>("#ai-chat");
  if (!host) return;

  let bubble = host.querySelector<HTMLElement>(".robot-speech");
  if (!bubble) {
    bubble = document.createElement("div");
    bubble.className = "robot-speech";
    bubble.setAttribute("role", "status");
    bubble.setAttribute("aria-live", "polite");
    host.appendChild(bubble);
  }

  bubble.textContent = text; // textContent để tránh XSS
  bubble.classList.add("is-visible");
  window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    bubble?.classList.remove("is-visible");
  }, durationMs);
}
