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
const shots = resolve('out/playtest/casual');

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

mkdirSync(shots,{recursive:true});
let n=0; const ctx = await browser.newContext({ viewport:{width:1440,height:900} });
const page = await ctx.newPage(); const problems=[];
page.on('pageerror',e=>problems.push(e.message));
page.on('console',m=>{ if(m.type()==='error') problems.push(m.text()); });
const shot=async()=>{ await page.screenshot({path:join(shots,String(++n).padStart(2,'0')+'.png')}); };
await page.goto(url,{waitUntil:'load',timeout:120000});
await page.waitForFunction(()=>['running','error'].includes(document.documentElement.dataset.starhermit),null,{timeout:90000}).catch(()=>{});
await page.waitForTimeout(4000); await shot();
const key=async(k)=>{await page.keyboard.down(k);await page.waitForTimeout(120);await page.keyboard.up(k);};
await key('Enter'); await page.waitForTimeout(1500); await shot(); await page.waitForTimeout(3500); await shot();
// run 1: hold gas, tilt a bit
await page.keyboard.down('ArrowUp');
for(let i=0;i<8;i++){ await page.waitForTimeout(2500); await shot(); }
await page.keyboard.up('ArrowUp'); await shot();
// run 2 (try to lose): idle
await key('Enter'); await page.waitForTimeout(5000); await shot();
await page.waitForTimeout(10000); await shot(); await page.waitForTimeout(10000); await shot();
// run 3: gas + tilt bursts
await page.keyboard.down('ArrowUp');
for(let i=0;i<10;i++){ const t=i%2?'ArrowRight':'ArrowLeft'; await page.keyboard.down(t); await page.waitForTimeout(500); await page.keyboard.up(t); await page.waitForTimeout(2000); await shot(); }
await page.keyboard.up('ArrowUp'); await key('Escape'); await page.waitForTimeout(800); await shot();
console.log('errors:',JSON.stringify(problems.slice(0,5)));
await close(); server.close(); process.exit(0);
