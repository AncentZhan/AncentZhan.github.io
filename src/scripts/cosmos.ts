// 背景粒子宇宙：一個 Points、四組目標形狀，由 uMorph（0..3）在 GPU 上插值切換。
//   0 星雲（Hero／簡介／歷程）  1 數據地形（作品／資歷）  2 能力雷達（能力）  3 光環（聯絡）
// 規則：粒子不得穿過文字。
//   - 每個形狀在 shader 裡各自定位：星雲偏右（手機偏下）自轉、地形壓在畫面下緣、
//     雷達對齊頁面上的 SVG 雷達、光環繞在聯絡文字區塊外圍
//   - 和 Lenis／ScrollTrigger 同一個 gsap.ticker 更新：對齊用的位置與頁面同一幀，不會落後
import { gsap } from 'gsap';
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, PerspectiveCamera,
  Points, Scene, ShaderMaterial, WebGLRenderer,
} from 'three';

/** SVG 雷達在螢幕上的中心與半徑（px） */
export type RadarAnchor = () => { x: number; y: number; r: number } | null;
/** 光環要繞住的區塊：中心與兩個半徑（px） */
export type RingAnchor = () => { x: number; y: number; rx: number; ry: number } | null;

export interface Cosmos {
  setMorph(target: number): void;
  setDim(target: number): void;
  setScroll(progress: number): void;
  setRadarAnchor(fn: RadarAnchor | null): void;
  setRingAnchor(fn: RingAnchor | null): void;
  destroy(): void;
}

const TAU = Math.PI * 2;

function rand(seed: number) {
  // 確定性亂數：每次載入同一個形狀
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function gauss(r: () => number) {
  return Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(TAU * r());
}

function nebula(n: number, r: () => number) {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const halo = r() < 0.16;
    const arm = i % 3;
    const rad = halo ? 2.5 + r() * 4 : Math.pow(r(), 0.7) * 4.6;
    const ang = halo ? r() * TAU : rad * 1.15 + (arm * TAU) / 3 + gauss(r) * 0.28;
    out[i * 3] = Math.cos(ang) * rad;
    out[i * 3 + 1] = gauss(r) * (halo ? 1.1 : 0.26 * (1 - rad / 5.6));
    out[i * 3 + 2] = Math.sin(ang) * rad;
  }
  return out;
}

function terrain(n: number, r: () => number) {
  const out = new Float32Array(n * 3);
  const cols = Math.ceil(Math.sqrt(n * 2.4));
  const rows = Math.ceil(n / cols);
  for (let i = 0; i < n; i++) {
    const x = ((i % cols) / cols - 0.5) * 20;
    const z = (Math.floor(i / cols) / rows - 0.5) * 7;
    const y = Math.sin(x * 0.6) * Math.cos(z * 0.9) * 0.6 + Math.sin(x * 0.21 + z * 0.4) * 0.4;
    out[i * 3] = x + (r() - 0.5) * 0.05;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

/**
 * 雷達星系：存極座標 (起始角 a0, 相對半徑 ρ, 種類)，位置在 shader 裡每幀算。
 *   種類 0：星系本體——三條旋臂，繞中心公轉（內圈快、外圈慢）；半徑 = ρ × 該角度上能力多邊形的邊界，
 *           所以星系永遠塞滿、也不超出雷達面積
 *   種類 1：沿多邊形邊緣流動的光帶
 *   種類 2：靜止的正多邊形網格環（淡）
 */
function radar(n: number, r: () => number) {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const kind = r();
    if (kind < 0.62) {
      const rho = Math.pow(r(), 0.55);
      const arm = Math.floor(r() * 3);
      out.set([arm * (TAU / 3) + rho * 3.4 + gauss(r) * 0.22, rho, 0], i * 3);
    } else if (kind < 0.86) {
      out.set([r() * TAU, 1 + gauss(r) * 0.012, 1], i * 3);
    } else {
      out.set([r() * TAU, [0.33, 0.66, 1][Math.floor(r() * 3)], 2], i * 3);
    }
  }
  return out;
}

/** 單位圓環；由 uRingOffset／uRingScale 撐成繞住聯絡區塊的橢圓 */
function ring(n: number, r: () => number) {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU;
    const rad = 1 + gauss(r) * 0.025;
    out[i * 3] = Math.cos(a) * rad;
    out[i * 3 + 1] = Math.sin(a) * rad;
    out[i * 3 + 2] = gauss(r) * 0.12;
  }
  return out;
}

const vertex = /* glsl */ `
  attribute vec3 aP1;
  attribute vec3 aP2;
  attribute vec3 aP3;
  attribute float aSeed;
  uniform float uMorph;
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform float uSpin;
  uniform vec2 uNebulaOffset;
  uniform float uTerrainY;
  uniform vec2 uRadarOffset;
  uniform float uRadarScale;
  uniform float uShape[8];
  uniform float uAxes;
  uniform vec2 uRingOffset;
  uniform vec2 uRingScale;
  varying float vSeed;
  varying float vTwinkle;

  vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
  vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }

  float shapeAt(float k) {
    float v = 1.0;
    for (int j = 0; j < 8; j++) { if (float(j) == k) v = uShape[j]; }
    return v;
  }

  // 角度 a（與 SVG 同一套：第一軸朝上、順時針）射線打到多邊形邊上的半徑
  float polyR(float a, float regular) {
    float stp = 6.2831853 / uAxes;
    float u = mod(a + 1.5707963, 6.2831853) / stp;
    float k = floor(u);
    float d = (u - k) * stp;
    float s0 = mix(shapeAt(k), 1.0, regular);
    float s1 = mix(shapeAt(mod(k + 1.0, uAxes)), 1.0, regular);
    return s0 * s1 * sin(stp) / (s0 * sin(d) + s1 * sin(stp - d));
  }

  vec3 radarPos() {
    float a0 = aP2.x, rho = aP2.y, kind = aP2.z;
    float a; float r;
    if (kind < 0.5) {
      a = a0 + uTime * (0.16 + 0.22 * (1.0 - rho));   // 星系公轉：內圈快
      r = rho * polyR(a, 0.0);
    } else if (kind < 1.5) {
      a = a0 + uTime * 0.07;                           // 邊緣光帶
      r = rho * polyR(a, 0.0);
    } else {
      a = a0;                                          // 網格環
      r = rho * polyR(a, 1.0);
    }
    vec2 p = vec2(cos(a), -sin(a)) * r;
    return vec3(p * uRadarScale + uRadarOffset, (aSeed - 0.5) * 0.05);
  }

  vec3 pick(float i) {
    if (i < 0.5) {
      // 星雲：原地自轉、微傾，整團放在不擋字的位置
      return rotX(rotY(position, uSpin), 0.42) + vec3(uNebulaOffset, 0.0);
    }
    if (i < 1.5) {
      // 地形：緩慢起伏，壓在畫面下緣
      vec3 p = aP1;
      p.y += sin(p.x * 0.5 + uTime * 0.6) * 0.2;
      return rotX(p, 0.5) + vec3(0.0, uTerrainY, 0.0);
    }
    if (i < 2.5) return radarPos();
    return vec3(aP3.xy * uRingScale + uRingOffset, aP3.z);
  }

  void main() {
    float m = clamp(uMorph, 0.0, 3.0);
    float a = floor(m);
    float b = min(a + 1.0, 3.0);
    float f = m - a;
    // 每顆粒子錯開出發時間，形變像一陣風掃過
    float t = smoothstep(0.0, 1.0, clamp(f * 1.6 - aSeed * 0.6, 0.0, 1.0));
    vec3 p = mix(pick(a), pick(b), t);

    float swirl = sin(t * 3.14159);
    p += swirl * vec3(sin(aSeed * 40.0 + uTime), cos(aSeed * 31.0 + uTime * 0.8), sin(aSeed * 17.0)) * 0.7;
    p += vec3(sin(uTime * 0.6 + aSeed * 20.0), cos(uTime * 0.5 + aSeed * 13.0), sin(uTime * 0.4 + aSeed * 7.0)) * 0.03;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPixelRatio * (0.45 + aSeed) / -mv.z;
    vSeed = aSeed;
    vTwinkle = 0.55 + 0.45 * sin(uTime * 1.7 + aSeed * 60.0);
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uC1;
  uniform vec3 uC2;
  uniform vec3 uC3;
  uniform float uOpacity;
  varying float vSeed;
  varying float vTwinkle;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    float s = smoothstep(0.5, 0.0, d);
    s *= s;
    vec3 col = vSeed < 0.62 ? mix(uC1, uC2, vSeed / 0.62) : mix(uC2, uC3, (vSeed - 0.62) / 0.38);
    gl_FragColor = vec4(col, s * vTwinkle * uOpacity);
  }
`;

export function startCosmos(canvas: HTMLCanvasElement, shape: number[]): Cosmos | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null; // 沒有 WebGL：留著 CSS 星雲
  }
  const small = window.matchMedia('(max-width: 768px)').matches;
  const count = small ? 4500 : 16000;
  const dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75);
  renderer.setPixelRatio(dpr);

  const scene = new Scene();
  const camera = new PerspectiveCamera(55, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  const r = rand(20261129);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(nebula(count, r), 3));
  geo.setAttribute('aP1', new BufferAttribute(terrain(count, r), 3));
  geo.setAttribute('aP2', new BufferAttribute(radar(count, r), 3));
  geo.setAttribute('aP3', new BufferAttribute(ring(count, r), 3));
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) seeds[i] = r();
  geo.setAttribute('aSeed', new BufferAttribute(seeds, 1));

  const u = {
    uMorph: { value: 0 },
    uTime: { value: 0 },
    uSize: { value: small ? 70 : 60 },
    uPixelRatio: { value: dpr },
    uOpacity: { value: 0.9 },
    uSpin: { value: 0 },
    uNebulaOffset: { value: [3.6, -0.3] },
    uTerrainY: { value: -3.4 },
    uRadarOffset: { value: [-4.2, -0.3] },
    uRadarScale: { value: 3.6 },
    // 能力多邊形各軸的相對程度（只決定形狀，F-SKL-010）
    uShape: { value: Array.from({ length: 8 }, (_, i) => shape[i] ?? 1) },
    uAxes: { value: Math.max(3, Math.min(8, shape.length || 6)) },
    uRingOffset: { value: [0, 0] },
    uRingScale: { value: [4.4, 3.2] },
    uC1: { value: new Color('#7c6cf2') },
    uC2: { value: new Color('#5ee7ff') },
    uC3: { value: new Color('#ff6ad5') },
  };
  const mat = new ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: u,
  });
  const points = new Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  const state = { morph: 0, morphT: 0, dim: 0.9, dimT: 0.9, scroll: 0, px: 0, py: 0, pxT: 0, pyT: 0 };
  let radarAnchor: RadarAnchor | null = null;
  let ringAnchor: RingAnchor | null = null;
  let halfH = 1; // z=0 平面上，畫面半高對應的世界單位

  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const portrait = w < h;
    camera.position.z = portrait ? 15 : 10;
    camera.updateProjectionMatrix();
    halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const halfW = halfH * camera.aspect;
    // 橫向：星雲放右半邊（左邊是文字）；直向：放畫面下方
    u.uNebulaOffset.value = portrait ? [0, -halfH * 0.55] : [halfW * 0.42, -halfH * 0.05];
    u.uTerrainY.value = -halfH * 0.72;
  };
  resize();
  window.addEventListener('resize', resize);

  const onPointer = (e: PointerEvent) => {
    state.pxT = (e.clientX / window.innerWidth - 0.5) * 2;
    state.pyT = (e.clientY / window.innerHeight - 0.5) * 2;
  };
  window.addEventListener('pointermove', onPointer, { passive: true });

  // 螢幕 px → z=0 平面的世界座標
  const toWorld = (x: number, y: number) => {
    const unit = (2 * halfH) / window.innerHeight;
    return [(x - window.innerWidth / 2) * unit, (window.innerHeight / 2 - y) * unit, unit] as const;
  };

  let time = 0;
  const frame = (_t: number, deltaMs: number) => {
    if (document.hidden) return;
    const dt = Math.min(deltaMs / 1000, 0.05);
    time += dt;
    const k = 1 - Math.pow(0.0025, dt); // 與幀率無關的緩動
    state.morph += (state.morphT - state.morph) * k * 0.9;
    state.dim += (state.dimT - state.dim) * k;
    state.px += (state.pxT - state.px) * k * 0.8;
    state.py += (state.pyT - state.py) * k * 0.8;

    u.uTime.value = time;
    u.uMorph.value = state.morph;
    u.uOpacity.value = state.dim;
    u.uSpin.value = time * 0.05 + state.scroll * 1.4;

    // 雷達與光環要和頁面元素重合：靠近這兩個形狀時相機回正，不跟滑鼠晃
    const free = Math.min(Math.abs(state.morph - 2), Math.abs(state.morph - 3), 1);
    camera.position.x = state.px * 0.6 * free;
    camera.position.y = -state.py * 0.4 * free;
    camera.lookAt(0, 0, 0);

    const ra = state.morph > 1 ? radarAnchor?.() : null;
    if (ra) {
      const [x, y, unit] = toWorld(ra.x, ra.y);
      u.uRadarOffset.value = [x, y];
      u.uRadarScale.value = ra.r * unit;
    }
    const ga = state.morph > 2 ? ringAnchor?.() : null;
    if (ga) {
      const [x, y, unit] = toWorld(ga.x, ga.y);
      u.uRingOffset.value = [x, y];
      u.uRingScale.value = [ga.rx * unit, ga.ry * unit];
    }

    renderer.render(scene, camera);
  };

  gsap.ticker.add(frame);
  requestAnimationFrame(() => canvas.classList.add('is-ready'));

  return {
    setMorph: (v) => { state.morphT = v; },
    setDim: (v) => { state.dimT = v; },
    setScroll: (v) => { state.scroll = v; },
    setRadarAnchor: (fn) => { radarAnchor = fn; },
    setRingAnchor: (fn) => { ringAnchor = fn; },
    destroy() {
      gsap.ticker.remove(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
      geo.dispose();
      mat.dispose();
      renderer.dispose();
    },
  };
}
