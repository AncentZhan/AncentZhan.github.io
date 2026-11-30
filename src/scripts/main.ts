import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import type { Cosmos } from './cosmos';
import { initGalaxy } from './galaxy';

gsap.registerPlugin(ScrollTrigger, SplitText);

const root = document.documentElement;
const $ = <T extends Element = HTMLElement>(sel: string, el: ParentNode = document) => el.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(sel: string, el: ParentNode = document) => [...el.querySelectorAll<T>(sel)];

// <head> 的內嵌腳本已經綜合「開關」與系統偏好，寫在 data-motion
const motionOff = root.dataset.motion === 'off';
const touch = window.matchMedia('(hover: none)').matches;

// ───────────── 不受動效開關影響的功能 ─────────────
initMotionToggle();
initCopy();
initFolio();
initHeader();

if (motionOff) {
  // 靜態模式：內容全部直接可見，只保留 CSS 星雲背景
  root.classList.add('is-static');
} else {
  const lenis = initSmoothScroll();
  initAnchors(lenis);
  initHero();
  initParallax();
  initReveals();
  initJourney();
  initRadar();
  initFeatured();
  initCursorGlow();
  initCosmos();
}

// ───────────── 平滑捲動 ─────────────
function initSmoothScroll(): Lenis | null {
  // 觸控裝置用原生捲動：不跟輔助技術與系統慣性搶
  if (touch) return null;
  const lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  return lenis;
}

function initAnchors(lenis: Lenis | null) {
  if (!lenis) return;
  $$<HTMLAnchorElement>('a[href^="#"]').forEach((a) =>
    a.addEventListener('click', (e) => {
      const target = $(a.getAttribute('href')!);
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target as HTMLElement, { offset: 0, duration: 1.6 });
      history.replaceState(null, '', a.getAttribute('href'));
    }),
  );
}

// ───────────── 頂列（凍結在頂端）：捲動進度、底色、目前段落 ─────────────
function initHeader() {
  const header = $('.site-header')!;
  const bar = $('.progress');
  const onScroll = () => {
    const y = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (bar) bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    // 頂列凍結：永遠顯示，只在捲動後加深底色
    header.classList.toggle('is-solid', y > 40);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const links = $$<HTMLAnchorElement>('.nav a');
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        links.forEach((l) => l.classList.toggle('is-active', l.getAttribute('href') === `#${en.target.id}`));
      }),
    { rootMargin: '-45% 0px -50% 0px' },
  );
  $$('main > section[id]').forEach((s) => io.observe(s));
}

// ───────────── Hero：逐字浮現、捲動時下沉淡出 ─────────────
function initHero() {
  const lines = $$('[data-split]');
  // 同時拆 words：字不會在單字中間斷行
  const split = SplitText.create(lines, { type: 'words,chars', wordsClass: 'word', charsClass: 'char', aria: 'none' });
  gsap.set(split.chars, { display: 'inline-block' });
  const tl = gsap.timeline({ delay: 0.25 });
  tl.from(split.chars, {
    yPercent: 115, rotateX: -70, opacity: 0, filter: 'blur(8px)',
    duration: 1.25, ease: 'expo.out', stagger: 0.035,
  }).from('[data-hero-fade]', { y: 24, opacity: 0, duration: 1, ease: 'power3.out', stagger: 0.12 }, '-=0.9')
    .from('.scroll-cue', { opacity: 0, duration: 0.8 }, '-=0.4');

  // 捲走時整塊一起下沉淡出：字母不各自移動，不會被行框切斷
  tl.add(() => gsap.set(lines, { overflow: 'visible' }));
  gsap.to('.hero-inner', {
    y: () => window.innerHeight * 0.22, autoAlpha: 0, ease: 'none',
    scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
  });
}

// ───────────── 多層視差：data-speed 越大，移動越多 ─────────────
function initParallax() {
  $$('[data-speed]').forEach((el) => {
    const speed = parseFloat(el.dataset.speed || '0');
    const travel = () => window.innerHeight * speed;
    gsap.fromTo(el, { y: () => travel() * 0.5 }, {
      y: () => -travel() * 0.5, ease: 'none',
      scrollTrigger: {
        trigger: el.closest('section') ?? el, start: 'top bottom', end: 'bottom top',
        scrub: true, invalidateOnRefresh: true,
      },
    });
  });
}

// ───────────── 區塊浮入 ─────────────
function initReveals() {
  // 提早觸發、位移小：捲到時字已經就位，不會「跳」出來
  $$('[data-reveal]').forEach((el) =>
    gsap.from(el, {
      // 用 opacity 不用 autoAlpha：visibility:hidden 會讓讀屏與標題結構在捲到之前「不存在」
      y: 24, opacity: 0, duration: 0.9, ease: 'power2.out',
      scrollTrigger: { trigger: el, start: 'top 94%', once: true },
    }),
  );
  $$('[data-stagger]').forEach((group) =>
    gsap.from(group.children, {
      y: 18, opacity: 0, duration: 0.7, ease: 'power2.out', stagger: 0.04,
      scrollTrigger: { trigger: group, start: 'top 94%', once: true },
    }),
  );
  // 簡介那句話：浮入後依序畫出強調詞的底線
  $$('[data-intro]').forEach((el) =>
    ScrollTrigger.create({ trigger: el, start: 'top 80%', once: true, onEnter: () => el.classList.add('is-drawn') }),
  );
  $$('[data-split-scroll]').forEach((el) => {
    const split = SplitText.create(el, { type: 'words,chars', charsClass: 'char', aria: 'auto' });
    gsap.from(split.chars, {
      opacity: 0.08, y: 20, stagger: 0.02, ease: 'none',
      scrollTrigger: { trigger: el, start: 'top 85%', end: 'top 35%', scrub: true },
    });
  });
}

// ───────────── 歷程：詞雲星系（點擊拉近），見 galaxy.ts ─────────────
function initJourney() {
  const root = $('[data-galaxy]');
  if (root) initGalaxy(root);
}

// ───────────── 雷達：描邊畫出形狀 ─────────────
function initRadar() {
  const shape = $<SVGPolygonElement>('[data-radar-shape]');
  if (!shape) return;
  const len = shape.getTotalLength();
  gsap.set(shape, { strokeDasharray: len, strokeDashoffset: len, fillOpacity: 0 });
  const tl = gsap.timeline({ scrollTrigger: { trigger: shape.closest('svg'), start: 'top 75%', once: true } });
  tl.from('.radar .grid, .radar .axis', { opacity: 0, scale: 0.6, transformOrigin: '210px 210px', duration: 0.9, stagger: 0.04, ease: 'expo.out' })
    .from('.radar text', { opacity: 0, y: 8, stagger: 0.05, duration: 0.5 }, '-=0.6')
    .to(shape, { strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut' }, '-=0.5')
    .to(shape, { fillOpacity: 1, duration: 0.6 }, '-=0.4')
    .from('.radar .vertex', { scale: 0, transformOrigin: 'center', transformBox: 'fill-box', stagger: 0.06, duration: 0.4, ease: 'back.out(3)' }, '-=0.7');
}

// ───────────── 代表作品：卡片疊放，後一張進來時前一張縮小後退 ─────────────
function initFeatured() {
  const mm = gsap.matchMedia();
  mm.add('(min-width: 900px)', () => {
    const cards = $$('.fcard');
    cards.forEach((card, i) => {
      const next = cards[i + 1];
      if (next) {
        // 用不透明的遮罩變暗（--shade），不用 opacity：卡片變半透明會讓下面那張的字透出來
        gsap.to(card, {
          scale: 0.9, '--shade': 0.7, y: -30, ease: 'none',
          scrollTrigger: { trigger: next, start: 'top bottom', end: 'top 14%', scrub: true },
        });
      }
      // 流程節點由上而下依序出現
      gsap.from($$('.vnode, .vfan li', card), {
        y: -12, opacity: 0, stagger: 0.09, duration: 0.6, ease: 'power3.out',
        scrollTrigger: { trigger: card, start: 'top 70%', once: true },
      });
    });
  });
}

function initCursorGlow() {
  const glow = $('.cursor-glow');
  if (!glow || touch) return;
  const x = gsap.quickTo(glow, 'x', { duration: 0.8, ease: 'power3' });
  const y = gsap.quickTo(glow, 'y', { duration: 0.8, ease: 'power3' });
  window.addEventListener('pointermove', (e) => { x(e.clientX); y(e.clientY); }, { passive: true });
}

// ───────────── 背景粒子：段落決定形狀，整頁進度決定旋轉 ─────────────
function initCosmos() {
  const canvas = $<HTMLCanvasElement>('#cosmos');
  if (!canvas) return;
  const shape = JSON.parse(canvas.dataset.shape || '[]') as number[];
  const boot = () =>
    import('./cosmos').then(({ startCosmos }) => {
      const cosmos: Cosmos | null = startCosmos(canvas, shape);
      if (!cosmos) return;
      // 粒子雷達對齊頁面上的 SVG 雷達。幾何常數與 Capabilities.astro 一致：
      // viewBox 從 x=-120 開始、寬 660；圓心 (210, 210)；半徑 150
      const radar = $<SVGSVGElement>('svg.radar');
      if (radar) {
        radar.classList.add('has-particles');
        cosmos.setRadarAnchor(() => {
          const b = radar.getBoundingClientRect();
          const k = b.width / 660;
          return { x: b.left + (210 + 120) * k, y: b.top + 210 * k, r: 150 * k };
        });
      }
      // 聯絡段的光環繞在文字區塊外圍（橢圓），不穿過標題與按鈕
      const contact = $('#contact .wrap');
      if (contact) {
        cosmos.setRingAnchor(() => {
          const b = contact.getBoundingClientRect();
          return { x: b.left + b.width / 2, y: b.top + b.height / 2, rx: b.width / 2 + 70, ry: b.height / 2 + 60 };
        });
      }
      // 以「目前在畫面中央的段落」決定形狀。不用 onEnter：一次跳過好幾段（點導覽連結）時，
      // 各段 onEnter 的觸發順序不可靠，可能停在錯的形狀
      // 先宣告再填：create() 當下就可能觸發 onToggle
      let triggers: ScrollTrigger[] = [];
      const sections = $$('main section[data-morph]');
      triggers = sections.map((sec) => {
        // 被釘住的段落（歷程）本身的上下緣不代表停留時間；外層 .pin-spacer 才包含釘住的整段距離
        const box = sec.parentElement?.classList.contains('pin-spacer') ? sec.parentElement : sec;
        return ScrollTrigger.create({ trigger: box, start: 'top 55%', end: 'bottom 45%', onToggle: pick });
      });
      function pick() {
        const i = triggers.map((st) => st.isActive).lastIndexOf(true);
        const sec = sections[i];
        if (!sec) return;
        cosmos!.setMorph(parseFloat(sec.dataset.morph || '0'));
        cosmos!.setDim(parseFloat(sec.dataset.dim || '0.9'));
      }
      pick();
      ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (st) => cosmos.setScroll(st.progress) });
    });
  // 先讓文字動畫跑：頁面載入完、主執行緒閒下來才載入 Three.js（約 500KB，解析與建形狀都不擋首屏互動）
  const idle = () =>
    'requestIdleCallback' in window ? requestIdleCallback(boot, { timeout: 2500 }) : setTimeout(boot, 600);
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
}

// ───────────── 聯絡方式：一鍵複製 ─────────────
function initCopy() {
  document.querySelectorAll<HTMLButtonElement>('[data-copy-text]').forEach((btn) => {
    const label = btn.textContent;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copyText || '');
        btn.textContent = btn.dataset.copied || 'Copied';
        btn.classList.add('is-done');
        setTimeout(() => { btn.textContent = label; btn.classList.remove('is-done'); }, 1600);
      } catch {
        const v = btn.parentElement?.querySelector('.cc-value');
        if (v) window.getSelection()?.selectAllChildren(v);
      }
    });
  });
}

// ───────────── 作品集：每個主題一條橫向滑動列 ─────────────
function initFolio() {
  document.querySelectorAll<HTMLElement>('[data-folio]').forEach((row) => {
    const track = row.querySelector<HTMLElement>('.folio-track');
    const [prev, next] = Array.from(row.querySelectorAll<HTMLButtonElement>('.folio-nav'));
    if (!track || !prev || !next) return;
    const update = () => {
      const max = track.scrollWidth - track.clientWidth - 2;
      prev.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft >= max;
      track.classList.toggle('at-end', track.scrollLeft >= max);
    };
    const step = () => {
      const li = track.querySelector('li');
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      return li ? li.getBoundingClientRect().width + gap : track.clientWidth * 0.8;
    };
    [prev, next].forEach((b) => b.addEventListener('click', () => {
      track.scrollBy({ left: Number(b.dataset.dir) * step(), behavior: motionOff ? 'auto' : 'smooth' });
    }));
    track.addEventListener('scroll', update, { passive: true });
    // 觸控板左右滑：不讓 Lenis（只管直向）吃掉橫向手勢；直向滾輪照常捲頁面
    track.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) e.stopPropagation();
    }, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  });
}

// ───────────── 動效開關：存在本機，重新載入套用 ─────────────
function initMotionToggle() {
  const btn = $<HTMLButtonElement>('[data-motion-toggle]');
  if (!btn) return;
  const on = !motionOff;
  btn.setAttribute('aria-pressed', String(on));
  const b = $('b', btn);
  if (b) b.textContent = on ? btn.dataset.on! : btn.dataset.off!;
  btn.addEventListener('click', () => {
    try {
      localStorage.setItem('motion', on ? 'off' : 'on');
    } catch {}
    location.reload();
  });
}
