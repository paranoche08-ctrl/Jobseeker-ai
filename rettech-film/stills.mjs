// Render selected stills for review: node stills.mjs 3 14.5 25 ...
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)(require_path());
function require_path(){ return process.env.PW || 'playwright'; } import { serve } from './server.mjs'; import fs from 'node:fs';
const times = process.argv.slice(2).map(Number);
const srv = await serve(8766);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()));
p.on('pageerror', (e) => console.log('pageerror:', e.message));
await p.goto('http://localhost:8766/index.html');
await p.waitForFunction(() => window.ready || window.bootError, null, { timeout: 180000 });
const err = await p.evaluate(() => window.bootError); if (err) { console.log(err); process.exit(1); }
fs.mkdirSync('stills', { recursive: true });
for (const t of times) {
  const t0 = Date.now();
  const name = await p.evaluate((t) => window.renderFrame(t, Math.round(t * 30)), t);
  await p.screenshot({ path: `stills/t${String(t).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 88 });
  console.log(t, name, Date.now() - t0, 'ms');
}
await b.close(); srv.close();
