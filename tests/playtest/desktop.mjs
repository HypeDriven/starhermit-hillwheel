import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const args = process.argv.slice(2);
const dir = resolve('.');
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const shots = resolve('out/playtest/desktop');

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

mkdirSync(shots, { recursive: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('console', (m) => console.log('c:', m.type(), m.text().slice(0,200)));
page.on('requestfailed', (r) => console.log('rf', r.url()));
page.on('console', (m) => console.log('c:', m.type(), m.text().slice(0,200)));
page.on('requestfailed', (r) => console.log('rf', r.url()));
page.on('pageerror', (e) => problems.push('pageerror ' + e.message));
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(5000);
console.log('state', await page.evaluate(() => document.documentElement.dataset.starhermit + ' | ' + document.body.innerText.slice(0,300) + ' | canv ' + document.querySelectorAll('canvas').length));
console.log('state', await page.evaluate(() => document.documentElement.dataset.starhermit + ' | ' + document.body.innerText.slice(0,300) + ' | canv ' + document.querySelectorAll('canvas').length));
let n = 0;
const shot = async (t = '') => { await page.screenshot({ path: join(shots, String(n++).padStart(2, '0') + '.png') }); console.log('shot', n - 1, t); };
const key = async (k, ms = 120) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); await page.waitForTimeout(300); };
const click = async (x, y) => { await page.mouse.move(x, y); await page.waitForTimeout(150); await page.mouse.click(x, y); await page.waitForTimeout(600); };
const drive = async (keys, ms) => { for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(ms); for (const k of keys) await page.keyboard.up(k); };
const steps = JSON.parse(process.env.STEPS || 'null');
await shot('title');
await key('Tab'); await shot('tab1');
await key('Enter'); await page.waitForTimeout(1500); await shot('after enter');
await page.waitForTimeout(3500); await shot('countdown');
// drive: gas with tilt tweaks
for (let i = 0; i < 6; i++) { await drive(['ArrowUp'], 3000); await shot('drive' + i); }
await drive(['ArrowUp', 'ArrowRight'], 1500); await shot('tilt');
await drive(['ArrowUp'], 15000); await shot('later');
await key('Escape'); await shot('pause');
await key('Escape'); await page.waitForTimeout(500);
await drive(['ArrowUp'], 20000); await shot('more');
await drive(['ArrowUp'], 20000); await shot('more2');
console.log('problems', problems.slice(0, 5));
await close(); server.close();
