// 歷程「詞雲星系」：每個經歷是一顆星，在傾斜的星系盤上緩慢公轉、上下漂浮。
// 越早的越靠近核心、越近的在越外圈（半徑 = 時間）。點擊 → 那顆星飛到眼前放大並展開細節，其餘退後變暗。
// 3D 投影自己算（只用 2D translate/scale），深度直接決定 z-index：前面的字永遠蓋在後面的字上，不會被遮住。
import { gsap } from 'gsap';

interface Star { el: HTMLElement; btn: HTMLButtonElement; r: number; theta: number; h: number; phase: number }

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function initGalaxy(root: HTMLElement) {
  const nodes = [...root.querySelectorAll<HTMLElement>('.jnode')];
  const n = nodes.length;
  if (!n) return;
  root.classList.add('is-galaxy');

  // 共用的細節面板（不跟著星星縮放，字才會清楚）
  const panel = document.createElement('div');
  panel.className = 'jpanel';
  panel.setAttribute('aria-live', 'polite');
  root.append(panel);

  const stars: Star[] = nodes.map((el, i) => {
    const t = n > 1 ? i / (n - 1) : 0;
    return {
      el,
      btn: el.querySelector('button')!,
      r: 0.3 + 0.7 * Math.sqrt(t) + (hash(i + 3) - 0.5) * 0.06, // 時間 → 半徑（開根號：外圈不會比內圈擁擠）
      theta: t * Math.PI * 3.1 + (i % 2) * Math.PI + (hash(i) - 0.5) * 0.35, // 兩條旋臂
      h: (hash(i + 31) - 0.5) * 0.5,
      phase: hash(i + 7) * Math.PI * 2,
    };
  });

  const focus = stars.map(() => ({ v: 0 })); // 每顆星的「拉近程度」0..1
  let active = -1;
  let hover = -1;
  let phi = 0;
  let spin = 1;
  let ptr = 0, ptrS = 0;
  let W = 0, H = 0, Rx = 0, Ry = 0, small = false;
  // 每個詞的框大小（未縮放），供避讓用；字型載入或視窗改變時重量
  let sizes = stars.map(() => ({ w: 0, h: 0 }));
  const offY = stars.map(() => 0);

  const measure = () => {
    W = root.clientWidth;
    H = root.clientHeight;
    small = W < 700;
    Rx = Math.min(W * (small ? 0.38 : 0.42), 620);
    Ry = Math.min(H * 0.4, 330);
    sizes = stars.map((s) => ({ w: s.btn.offsetWidth, h: s.btn.offsetHeight }));
  };
  measure();
  document.fonts?.ready.then(measure);
  window.addEventListener('resize', measure);

  const tick = (time: number, deltaMs: number) => {
    const dt = Math.min(deltaMs / 1000, 0.05);
    // 滑過或拉近時停下公轉，方便點；離開後慢慢恢復
    spin += ((hover >= 0 || active >= 0 ? 0 : 1) - spin) * Math.min(dt * 3, 1);
    phi += dt * 0.08 * spin;
    ptrS += (ptr - ptrS) * Math.min(dt * 2.5, 1);
    const maxF = Math.max(...focus.map((f) => f.v));
    const lift = -H * (small ? 0.14 : 0.1);
    const big = small ? 1.55 : 2.1;

    const px: number[] = [], py: number[] = [], ps: number[] = [], po: number[] = [], pd: number[] = [];
    stars.forEach((s, i) => {
      const ang = s.theta + phi + ptrS * 0.4;
      const depth = (Math.sin(ang) + 1) / 2; // 0 後 → 1 前
      px[i] = Math.cos(ang) * s.r * Rx;
      py[i] = (Math.sin(ang) * s.r * 0.8 + s.h * 0.3) * Ry + Math.sin(time * 0.9 + s.phase) * 5;
      ps[i] = 0.62 + 0.48 * depth;
      po[i] = 0.5 + 0.5 * depth; // 最遠也保留一半亮度：仍有景深，字看得清楚
      pd[i] = depth;
    });

    // 避讓：兩個詞的框重疊就上下推開（目標值），實際位移平滑追上，不會抖
    const push = new Array(n).fill(0);
    for (let a = 0; a < n; a++) {
      if (focus[a].v > 0.01) continue;
      for (let b = a + 1; b < n; b++) {
        if (focus[b].v > 0.01) continue;
        const w = (sizes[a].w * ps[a] + sizes[b].w * ps[b]) / 2 + 10;
        const h = (sizes[a].h * ps[a] + sizes[b].h * ps[b]) / 2 + 2;
        const dx = px[b] - px[a];
        const dy = py[b] + offY[b] - (py[a] + offY[a]);
        if (Math.abs(dx) < w && Math.abs(dy) < h) {
          const d = (h - Math.abs(dy)) / 2;
          const sgn = dy >= 0 ? 1 : -1;
          push[b] += d * sgn;
          push[a] -= d * sgn;
        }
      }
    }

    stars.forEach((s, i) => {
      // 有衝突時往推開的方向追；沒衝突時慢慢回到軌道
      offY[i] += push[i] * Math.min(dt * 14, 1);
      offY[i] *= 1 - Math.min(dt * 0.8, 1);
      let x = px[i];
      let y = py[i] + offY[i];
      let sc = ps[i];
      let op = po[i];
      const depth = pd[i];
      if (i === hover && active < 0) { sc *= 1.15; op = 1; }
      const f = focus[i].v;
      if (f > 0) {
        x *= 1 - f;
        y = y * (1 - f) + lift * f;
        sc += (big - sc) * f;
        op += (1 - op) * f;
      }
      op *= 1 - 0.8 * Math.max(0, maxF - f);
      s.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${sc.toFixed(3)})`;
      s.el.style.opacity = op.toFixed(3);
      s.el.style.zIndex = String(f > 0.01 ? 1000 : i === hover ? 999 : Math.round(depth * 100));
    });
  };

  // 只有在畫面內才跑
  let running = false;
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !running) { gsap.ticker.add(tick); running = true; }
    else if (!e.isIntersecting && running) { gsap.ticker.remove(tick); running = false; }
  }).observe(root);
  tick(0, 16);

  const open = (i: number) => {
    if (i < 0 || i >= n) return;
    active = i;
    root.classList.add('has-focus');
    stars.forEach((s, k) => {
      s.el.classList.toggle('is-focus', k === i);
      s.btn.setAttribute('aria-expanded', String(k === i));
      gsap.to(focus[k], { v: k === i ? 1 : 0, duration: k === i ? 1.1 : 0.6, ease: 'expo.out', overwrite: true });
    });
    stars[i].btn.focus({ preventScroll: true }); // 鍵盤焦點跟著拉近的那顆星，不留舊的焦點框
    panel.innerHTML = nodes[i].querySelector('.jdetail')?.innerHTML ?? '';
    panel.className = `jpanel is-open k-${[...nodes[i].classList].find((c) => c.startsWith('k-'))?.slice(2) ?? ''}`;
    gsap.fromTo(panel, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.7, delay: 0.25, ease: 'power3.out', overwrite: true });
  };

  const close = () => {
    if (active < 0) return;
    const was = active;
    active = -1;
    root.classList.remove('has-focus');
    stars.forEach((s) => { s.el.classList.remove('is-focus'); s.btn.setAttribute('aria-expanded', 'false'); });
    focus.forEach((f) => gsap.to(f, { v: 0, duration: 0.9, ease: 'expo.inOut', overwrite: true }));
    gsap.to(panel, { autoAlpha: 0, y: 16, duration: 0.35, overwrite: true, onComplete: () => panel.classList.remove('is-open') });
    stars[was].btn.focus({ preventScroll: true });
  };

  stars.forEach((s, i) => {
    s.btn.setAttribute('aria-expanded', 'false');
    s.btn.addEventListener('click', (e) => { e.stopPropagation(); active === i ? close() : open(i); });
    s.btn.addEventListener('pointerenter', () => { hover = i; });
    s.btn.addEventListener('pointerleave', () => { if (hover === i) hover = -1; });
    s.btn.addEventListener('focus', () => { hover = i; });
    s.btn.addEventListener('blur', () => { if (hover === i) hover = -1; });
  });
  root.querySelector('[data-galaxy-close]')?.addEventListener('click', (e) => { e.stopPropagation(); close(); });
  root.querySelector('[data-galaxy-prev]')?.addEventListener('click', (e) => { e.stopPropagation(); open(Math.max(active - 1, 0)); });
  root.querySelector('[data-galaxy-next]')?.addEventListener('click', (e) => { e.stopPropagation(); open(Math.min(active + 1, n - 1)); });
  // 點星系空白處回去
  root.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('.jpanel, .jcontrols')) close();
  });
  window.addEventListener('keydown', (e) => {
    if (active < 0) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') open(Math.max(active - 1, 0));
    else if (e.key === 'ArrowRight') open(Math.min(active + 1, n - 1));
  });
  root.addEventListener('pointermove', (e) => {
    const b = root.getBoundingClientRect();
    ptr = ((e.clientX - b.left) / b.width - 0.5) * 2;
  }, { passive: true });
}
