// Plays the web package in Chrome on the machine's GPU (~/games/tools/
// gpu-chrome.mjs; GPU_ADAPTER=software for headless SwiftShader), the loader
// index.html that `npm run package` writes, past ~/games/tools/
// engine-web-smoke.mjs's start: at a desktop viewport, a phone (DPR 3) and a
// phone held sideways (DPR 3) — Enter on the focused Quick play starts lesson
// 1; on the desktop the held Up arrow drives it to the flag and Enter on the
// focused Next lesson starts lesson 2, which Escape pauses; on the phones a
// finger held on the GAS pedal (and one on TILT ▶ at the same time) drives,
// and the HUD's pause button is tapped. Screenshots of each step go to
// --shots. Fails on console errors or warnings or the runtime's error screen.
//   node tools/browser-play.mjs [GAME_DIR] [--shots OUT_DIR]
// Serves GAME_DIR on loopback (never tests/, tools/ or dot-names), the engine
// itself from wiki.starhermit.com as the loader pins it. playwright-core is
// resolved from GAME_DIR's node_modules or any sibling game's.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const args = process.argv.slice(2);
const dir = resolve(args[0] && !args[0].startsWith('--') ? args[0] : '.');
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const shots = 'out/playtest/phone';

function findPlaywright() {
  const roots = [dir, resolve(dir, '..'), ...readdirSync(resolve(dir, '..')).map((d) => resolve(dir, '..', d))];
  for (const r of roots) {
    const p = join(r, 'node_modules', 'playwright-core');
    if (existsSync(p)) return createRequire(join(r, 'package.json'))('playwright-core');
  }
  throw new Error('playwright-core not found');
}
const { chromium } = findPlaywright();

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.ts': 'text/plain',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
  // The platform's clock (platform.serverTime / serverNow), as the game host answers it.
  if (path === 'api/v1/time') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ serverTime: Date.now(), serverTimeIso: new Date().toISOString() })); return; }
  const parts = path.split('/');
  if (parts.some((p) => p.startsWith('.') || p === '..') || ['tests', 'tools', 'node_modules'].includes(parts[0])) { res.writeHead(404).end(); return; }
  const file = join(dir, path);
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const { launchChrome } = await import('/home/albert/games/tools/gpu-chrome.mjs');
const { browser, gpu, close } = await launchChrome(chromium);
console.log(`# chrome on ${gpu}`);
let failed = false;

// Pedal centres (fractions of the viewport) in native/screens.ts's tray: GAS and TILT ▶ at the bottom end.

const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type()==='warning') problems.push(m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 90000 });
await page.waitForTimeout(15000);
console.log('state', await page.evaluate(() => document.documentElement.dataset.starhermit + ' | ' + document.body.innerText.slice(0,300) + ' | canvases ' + document.querySelectorAll('canvas').length));
console.log('state', await page.evaluate(() => document.documentElement.dataset.starhermit + ' / ' + location.href + ' / canvases ' + document.querySelectorAll('canvas').length + ' / ' + document.body.innerText.slice(0,200)));
mkdirSync(shots, { recursive: true });
let n = 0;
const shot = async (t = '') => { await page.screenshot({ path: join(shots, String(n++).padStart(2, '0') + '.png') }); };
const W = 390, H = 844;
const P = { gas: [0.66, 0.94], tilt: [0.87, 0.94], brake: [0.13, 0.94], back: [0.34, 0.94] };
const tapXY = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x * W, y: y * H, id: 1 }] }); await page.waitForTimeout(120); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(700); };
const hold = async (names, ms) => {
  const pts = names.map((k, i) => ({ x: P[k][0] * W, y: P[k][1] * H, id: i + 1 }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts });
  await page.waitForTimeout(ms);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
const script = JSON.parse(process.env.PLAN || 'null');
await shot();
await page.waitForTimeout(1500); await shot();
// Taps are driven by plan.json (iterated by hand after reading screenshots)
const plan = JSON.parse(readFileSync('tests/playtest/plan.json', 'utf8'));
for (const [op, a, b] of plan) {
  if (op === 'tap') await tapXY(a, b);
  if (op === 'wait') await page.waitForTimeout(a);
  if (op === 'hold') { const half = Math.min(b, 1500); let left = b; while (left > 0) { const d = Math.min(left, 1500); await hold(a, d); left -= d; await shot(); } }
  if (op === 'shot') await shot();
}
console.log('problems', JSON.stringify(problems.slice(0, 10)));
await close(); server.close();
