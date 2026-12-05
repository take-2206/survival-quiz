// Robot mascot thuần SVG + JavaScript (không cần ảnh, không thư viện).
// Dùng: mountRobotMascot(document.querySelector("#chat-button")!, { size: 56 });

export type RobotOptions = {
  size?: number; // px
  uid?: string; // tiền tố id, tránh trùng khi đặt nhiều robot trong một trang
};

// Superellipse |x/a|^n + |y/b|^n = 1 (n=2 là ellipse, n lớn hơn càng gần hình vuông bo mềm)
function superellipse(cx: number, cy: number, a: number, b: number, n: number, steps = 96): string {
  const points: string[] = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const x = cx + a * Math.sign(c) * Math.abs(c) ** (2 / n);
    const y = cy + b * Math.sign(s) * Math.abs(s) ** (2 / n);
    points.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return `M${points.join("L")}Z`;
}

export function robotMascotSvg({ size = 96, uid = "rm" }: RobotOptions = {}): string {
  const body = superellipse(100, 114, 62, 56, 4.2);
  const visor = superellipse(100, 109, 47, 31, 3.4);
  const ear = (cx: number) => superellipse(cx, 116, 9, 17, 3);
  const foot = (cx: number) => superellipse(cx, 175, 17, 10, 3);
  const eye = (cx: number) => `
      <g class="rm-eye">
        <ellipse cx="${cx}" cy="109" rx="8" ry="10" fill="#5ff0ff" filter="url(#${uid}-glow)"/>
        <ellipse cx="${cx}" cy="109" rx="6" ry="8" fill="#b8fbff"/>
        <circle cx="${cx - 2.2}" cy="105" r="2.2" fill="#fff"/>
      </g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${size}" height="${size}" role="img" aria-label="Robot trợ lý">
  <defs>
    <linearGradient id="${uid}-body" x1="0" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="#ffe6f0"/><stop offset="1" stop-color="#ffa9cb"/>
    </linearGradient>
    <linearGradient id="${uid}-visor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#232838"/><stop offset="1" stop-color="#07080c"/>
    </linearGradient>
    <radialGradient id="${uid}-led" cx="0.4" cy="0.35" r="0.7">
      <stop offset="0" stop-color="#ffd7a8"/><stop offset="0.45" stop-color="#ff8a1f"/><stop offset="1" stop-color="#e55f08"/>
    </radialGradient>
    <filter id="${uid}-glow" x="-120%" y="-120%" width="340%" height="340%">
      <feGaussianBlur stdDeviation="3.4" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="${uid}-soft" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="5"/></filter>
  </defs>
  <style>
    .rm-float{animation:rm-float 3.2s ease-in-out infinite}
    .rm-hop{animation:rm-hop .5s ease-out}
    .rm-shadow{transform-box:fill-box;transform-origin:center;animation:rm-shadow 3.2s ease-in-out infinite}
    .rm-eye{transform-box:fill-box;transform-origin:center;animation:rm-blink 4.8s infinite}
    .rm-led{animation:rm-led 1.8s ease-in-out infinite}
    .rm-led-glow{transform-box:fill-box;transform-origin:center;animation:rm-glow 1.8s ease-in-out infinite}
    @keyframes rm-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
    @keyframes rm-hop{0%{transform:translateY(0)}35%{transform:translateY(-14px)}70%{transform:translateY(0)}85%{transform:translateY(-3px)}100%{transform:translateY(0)}}
    @keyframes rm-shadow{0%,100%{transform:scaleX(1);opacity:1}50%{transform:scaleX(.86);opacity:.65}}
    @keyframes rm-blink{0%,91%,100%{transform:scaleY(1)}94.5%{transform:scaleY(.08)}}
    @keyframes rm-led{0%,100%{opacity:1}50%{opacity:.7}}
    @keyframes rm-glow{0%,100%{transform:scale(1);opacity:.5}50%{transform:scale(1.35);opacity:.2}}
    @media (prefers-reduced-motion:reduce){.rm-float,.rm-hop,.rm-shadow,.rm-eye,.rm-led,.rm-led-glow{animation:none}}
  </style>
  <ellipse class="rm-shadow" cx="100" cy="191" rx="46" ry="6" fill="#8a3a5c" opacity="0.2"/>
  <g class="rm-float"><g class="rm-bounce">
    <rect x="97.5" y="38" width="5" height="24" rx="2.5" fill="#f2a0c0"/>
    <circle class="rm-led-glow" cx="100" cy="30" r="12" fill="#ff8a1f" filter="url(#${uid}-soft)"/>
    <circle class="rm-led" cx="100" cy="30" r="7.5" fill="url(#${uid}-led)"/>
    <circle cx="97.6" cy="27.4" r="2" fill="#fff" opacity="0.8"/>
    <path d="${ear(30)}" fill="#f78fb7"/>
    <path d="${ear(170)}" fill="#f78fb7"/>
    <path d="${foot(78)}" fill="#f78fb7"/>
    <path d="${foot(122)}" fill="#f78fb7"/>
    <path d="${body}" fill="url(#${uid}-body)" stroke="#f58db5" stroke-width="2"/>
    <ellipse cx="62" cy="76" rx="14" ry="6" fill="#fff" opacity="0.8" transform="rotate(-25 62 76)"/>
    <ellipse cx="58" cy="149" rx="10" ry="5.5" fill="#ff6fa3" opacity="0.5"/>
    <ellipse cx="142" cy="149" rx="10" ry="5.5" fill="#ff6fa3" opacity="0.5"/>
    <path d="${visor}" fill="url(#${uid}-visor)"/>
    <path d="M62 94 Q100 84 138 94" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="3" stroke-linecap="round"/>
    <g class="rm-eyes">${eye(82)}${eye(118)}</g>
    <path d="M91 128 Q100 134 109 128" fill="none" stroke="#5ff0ff" stroke-opacity="0.55" stroke-width="3" stroke-linecap="round"/>
  </g></g>
</svg>`;
}

// Gắn robot vào một phần tử: mắt nhìn theo con trỏ, bấm vào thì robot nhảy lên.
export function mountRobotMascot(container: HTMLElement, options: RobotOptions = {}): () => void {
  const uid = options.uid ?? `rm${Math.random().toString(36).slice(2, 7)}`;
  container.innerHTML = robotMascotSvg({ ...options, uid });
  const svg = container.querySelector<SVGSVGElement>("svg")!;
  const eyes = svg.querySelector<SVGGElement>(".rm-eyes")!;
  const bounce = svg.querySelector<SVGGElement>(".rm-bounce")!;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let frame = 0;
  const lookAt = (event: PointerEvent): void => {
    if (reduce || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const rect = svg.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      const dist = Math.hypot(dx, dy) || 1;
      const strength = Math.min(1, dist / 220);
      const x = (dx / dist) * 6 * strength;
      const y = (dy / dist) * 4 * strength;
      eyes.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
    });
  };
  const hop = (): void => {
    if (reduce) return;
    bounce.classList.remove("rm-hop");
    void bounce.getBoundingClientRect(); // khởi động lại animation
    bounce.classList.add("rm-hop");
  };
  window.addEventListener("pointermove", lookAt);
  container.addEventListener("click", hop);
  return () => {
    window.removeEventListener("pointermove", lookAt);
    container.removeEventListener("click", hop);
    if (frame) cancelAnimationFrame(frame);
  };
}
