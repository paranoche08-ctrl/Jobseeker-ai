// node render.mjs <startFrame> <endFrame>  -> build/frames/fNNNNN.jpg
import { createRequire } from 'node:module'; import { serve } from './server.mjs'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const [a, b] = process.argv.slice(2).map(Number); const FPS = 30;
const port = 8800 + Math.floor(a / 7);
const srv = await serve(port);
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await br.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('pageerror', (e) => console.log('pageerror:', e.message));
await p.goto(`http://localhost:${port}/index.html`);
await p.waitForFunction(() => window.ready || window.bootError, null, { timeout: 300000 });
fs.mkdirSync('build/frames', { recursive: true });
const t0 = Date.now();
for (let f = a; f < b; f++) {
  const out = `build/frames/f${String(f).padStart(5, '0')}.jpg`;
  if (fs.existsSync(out)) continue;
  await p.evaluate(([t, f]) => window.renderFrame(t, f), [f / FPS, f]);
  await p.screenshot({ path: out + '.tmp', type: 'jpeg', quality: 93 });
  fs.renameSync(out + '.tmp', out);
  if (f % 60 === 0) console.log(`[${a}-${b}] frame ${f} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
await br.close(); srv.close();
