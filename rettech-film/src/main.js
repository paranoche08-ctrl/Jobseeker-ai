import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { W, H, makeEnvironment, materials } from './assets.js';
import { buildShots } from './shots.js';
import { clamp, ramp, smooth, easeOut, rng, logoOutline } from './util.js';

export const DURATION = 86;

// ---- shot timeline (global seconds) ----
const MONTAGE = [['phone', 2.2], ['laptop', 3.2], ['watch', 3.0], ['robot', 4.0], ['headset', 3.0], ['chip', 3.4], ['vision', 6.5]];
function shotAt(t) {
  const T = [
    [0, 6, 'opening'], [6, 12, 'earthIntro'], [12, 17, 'face'], [17, 22, 'aiSystems'],
    [22, 26, 'phone'], [26, 30, 'laptop'], [30, 34, 'watch'],
    [34, 39, 'robot'], [39, 43, 'headset'], [43, 47, 'chip'],
    [47, 55, 'ecosystem'], [55, 59, 'macroLens'], [59, 61, 'macroEdge'], [61, 63, 'chipMacro'],
    [63, 71, 'vision'], [71, 73.5, 'montage'], [73.5, 76, 'converge'], [76, 86, 'closing'],
  ];
  for (const [a, b, n] of T) if (t >= a && t < b) return { name: n, lt: t - a };
  return { name: 'closing', lt: t - 76 };
}

// dips to black around cuts: [time, half-width]
const DIPS = [[6, 0.45], [12, 0.3], [17, 0.25], [22, 0.3], [26, 0.22], [30, 0.22], [34, 0.3], [39, 0.22], [43, 0.22], [47, 0.35], [55, 0.35], [59, 0.12], [61, 0.12], [63, 0.4], [71, 0.15]];
const FLASHES = [[73.5, 0.35, 0.35], [76, 0.9, 0.55]]; // [time, decay, peak]

// ---- typography ----
const TITLES = [
  { t0: 7.0, t1: 11.7, title: 'RetTech', sub: 'Technology for what’s next.', x: 0.5, y: 0.36, align: 'center', size: 132, weight: 500, subSize: 30, wordmark: true },
  { t0: 12.6, t1: 16.8, title: 'RetTech AI', sub: 'A personal intelligence for a more capable you.', x: 0.085, y: 0.70, align: 'left' },
  { t0: 17.8, t1: 21.8, kicker: 'INTELLIGENCE, BUILT IN.', x: 0.5, y: 0.12, align: 'center' },
  { t0: 22.5, t1: 25.8, title: 'RetTech One', sub: 'Our most intelligent device yet.', x: 0.09, y: 0.47, align: 'left' },
  { t0: 26.6, t1: 29.8, title: 'RetTech Book', sub: 'Power. Intelligence. Portability.', x: 0.91, y: 0.30, align: 'right' },
  { t0: 30.5, t1: 33.8, title: 'RetTech Watch', sub: 'Health. Performance. Intelligence on your wrist.', x: 0.09, y: 0.47, align: 'left' },
  { t0: 35.0, t1: 38.8, title: 'RetTech Robotics', sub: 'Machines that understand the world around them.', x: 0.085, y: 0.47, align: 'left' },
  { t0: 39.6, t1: 42.8, title: 'RetTech Vision', sub: 'Spatial computing without limits.', x: 0.5, y: 0.13, align: 'center' },
  { t0: 43.6, t1: 46.8, title: 'RetTech Core', sub: 'The intelligence behind it all.', x: 0.09, y: 0.78, align: 'left' },
  { t0: 48.2, t1: 54.7, title: 'One ecosystem.', sub: 'Devices, AI and services — working as one.', x: 0.5, y: 0.12, align: 'center' },
  { t0: 56.4, t1: 62.7, kicker: 'ENGINEERED TO THE LAST DETAIL.', x: 0.5, y: 0.88, align: 'center' },
  { t0: 64.0, t1: 67.4, title: 'We build for what’s next.', x: 0.5, y: 0.17, align: 'center', size: 64, weight: 300 },
  { t0: 67.6, t1: 70.8, title: 'Shaping the technology of tomorrow.', sub: 'For everyone. Everywhere.', x: 0.5, y: 0.17, align: 'center', size: 64, weight: 300 },
  { t0: 77.0, t1: 84.6, title: 'RetTech', x: 0.5, y: 0.655, align: 'center', size: 112, weight: 500, wordmark: true },
  { t0: 79.0, t1: 84.6, kicker: 'INTELLIGENCE.  INNOVATION.  INFINITE POSSIBILITIES.', x: 0.5, y: 0.775, align: 'center', kickSize: 24 },
];

function drawText(g, s, x, y, { font, spacing, alpha, blur, align }) {
  g.save();
  g.font = font;
  g.letterSpacing = spacing + 'px';
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.globalAlpha = alpha;
  if (blur > 0.3) g.filter = `blur(${blur.toFixed(2)}px)`;
  g.fillStyle = '#fff';
  // letterSpacing adds trailing space; compensate for centred/right text
  const dx = align === 'center' ? spacing / 2 : align === 'right' ? spacing : 0;
  g.fillText(s, x + dx, y);
  g.restore();
}

function drawTitles(g, t) {
  for (const T of TITLES) {
    if (t < T.t0 - 0.05 || t > T.t1 + 0.05) continue;
    const x = T.x * W, y = T.y * H;
    const lt = t - T.t0;
    const outK = smooth(ramp(t, T.t1 - 0.55, T.t1));
    if (T.title) {
      const p = easeOut(ramp(lt, 0, 1.1));
      const size = T.size || 76;
      drawText(g, T.title, x, y + (1 - p) * 18, {
        font: `${T.weight || 400} ${size}px Sora`, spacing: (T.wordmark ? -2 : -1) + (1 - p) * 14,
        alpha: p * (1 - outK), blur: (1 - p) * 10 + outK * 8, align: T.align,
      });
      if (T.wordmark) {
        // trademark
        g.save(); g.font = `400 ${size * 0.17}px Inter`; g.globalAlpha = p * (1 - outK) * 0.8; g.fillStyle = '#fff';
        g.letterSpacing = '0px';
        const tw = (() => { g.font = `${T.weight || 400} ${size}px Sora`; g.letterSpacing = '-2px'; const m = g.measureText(T.title).width; return m; })();
        g.font = `400 ${size * 0.17}px Inter`; g.letterSpacing = '0px';
        g.fillText('™', x + tw / 2 + 6, y - size * 0.6 + (1 - p) * 18);
        g.restore();
      }
      if (T.sub) {
        const q = easeOut(ramp(lt, 0.35, 1.4));
        const ss = T.subSize || 30;
        drawText(g, T.sub, x, y + ss * 1.9 + (1 - q) * 12, {
          font: `300 ${ss}px Inter`, spacing: 0.5 + (1 - q) * 6, alpha: q * (1 - outK) * 0.82, blur: (1 - q) * 6 + outK * 6, align: T.align,
        });
      }
    }
    if (T.kicker) {
      const p = easeOut(ramp(lt, 0, 1.6));
      drawText(g, T.kicker, x, y, {
        font: `300 ${T.kickSize || 22}px Inter`, spacing: 9 + (1 - p) * 10, alpha: p * (1 - outK) * 0.9, blur: (1 - p) * 6 + outK * 6, align: T.align,
      });
    }
  }
}

// ---- boot ----
async function loadFonts() {
  const list = [['Sora', 200], ['Sora', 300], ['Sora', 400], ['Sora', 500], ['Sora', 600], ['Inter', 300], ['Inter', 400], ['Inter', 500]];
  await Promise.all(list.map(async ([fam, w]) => {
    const f = new FontFace(fam, `url(/node_modules/@fontsource/${fam.toLowerCase()}/files/${fam.toLowerCase()}-latin-${w}-normal.woff2)`, { weight: String(w) });
    await f.load();
    document.fonts.add(f);
  }));
}
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }

async function boot() {
  await loadFonts();
  const faceImg = await loadImg('/assets/ref-face.png');
  const canvas = document.getElementById('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const env = makeEnvironment(renderer);
  const m = materials(env);
  const shots = buildShots({ env, m, faceImg });
  shots.chipMacro = (lt) => shots.chip(lt + 1.2, { macro: true });
  shots.montage = (lt) => {
    const i = Math.min(MONTAGE.length - 1, Math.floor(lt / (2.5 / MONTAGE.length)));
    const [n, at] = MONTAGE[i];
    return shots[n](at + (lt % (2.5 / MONTAGE.length)));
  };

  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(1);
  composer.setSize(W, H);
  const rp = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.8, 0.5, 0.75);
  composer.addPass(rp);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // 2D overlay: vignette + grain + titles + dips
  const ov = document.getElementById('ov');
  ov.width = W; ov.height = H;
  const g = ov.getContext('2d');
  const grains = [];
  const r = rng(1234);
  for (let k = 0; k < 6; k++) {
    const c = document.createElement('canvas');
    c.width = W / 2; c.height = H / 2;
    const gg = c.getContext('2d');
    const id = gg.createImageData(c.width, c.height);
    for (let i = 0; i < id.data.length; i += 4) {
      const v = r() * 255;
      id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
      id.data[i + 3] = 255;
    }
    gg.putImageData(id, 0, 0);
    grains.push(c);
  }

  window.renderFrame = (t, frame = 0) => {
    const { name, lt } = shotAt(t);
    const out = shots[name](lt);
    rp.scene = out.scene;
    rp.camera = out.camera;
    out.camera.updateProjectionMatrix();
    bloom.strength = out.bloom[0] * 0.8; bloom.radius = out.bloom[1]; bloom.threshold = out.bloom[2];
    renderer.toneMappingExposure = out.exposure ?? 1;
    composer.render();

    g.clearRect(0, 0, W, H);
    // vignette
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 1.05);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
    // grain
    g.save();
    g.globalAlpha = 0.045;
    g.globalCompositeOperation = 'overlay';
    g.imageSmoothingEnabled = true;
    g.drawImage(grains[frame % grains.length], 0, 0, W, H);
    g.restore();
    drawTitles(g, t);
    // fades
    let dark = 0;
    if (t < 0.01) dark = 1;
    for (const [c, hw] of DIPS) {
      const d = Math.abs(t - c);
      if (d < hw) dark = Math.max(dark, smooth(1 - d / hw));
    }
    dark = Math.max(dark, smooth(ramp(t, 84.4, 85.9)));
    let flash = 0;
    for (const [c, dec, pk] of FLASHES) if (t >= c && t < c + dec) flash = Math.max(flash, pk * Math.pow(1 - (t - c) / dec, 2));
    if (flash > 0) { g.fillStyle = `rgba(255,255,255,${flash})`; g.fillRect(0, 0, W, H); }
    if (dark > 0) { g.fillStyle = `rgba(0,0,0,${dark})`; g.fillRect(0, 0, W, H); }
    return name;
  };
  window.DURATION = DURATION;
  window.ready = true;
}
boot().catch((e) => { window.bootError = String(e && e.stack || e); console.error(e); });
