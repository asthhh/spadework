// Films the live site: a real Chrome on a virtual screen, ffmpeg looking at that screen, and a drawn mouse pointer.
//   xvfb-run -s "-screen 0 1920x1080x24" node film/film.mjs [take ...]
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const Q = process.env.QUERY || '', SITE = process.env.SITE || 'https://asthhh.github.io/spadework/', only = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync('takes', { recursive: true });
const POINTER = () => {
  const add = () => {
    if (document.getElementById('film-pointer')) return;
    document.head?.append(Object.assign(document.createElement('style'), { textContent: '::-webkit-scrollbar{display:none}' }));
    const p = document.createElement('div'); p.id = 'film-pointer'; p.style.cssText = 'position:fixed;left:-60px;top:-60px;z-index:2147483647;pointer-events:none;width:0;height:0';
    p.innerHTML = '<svg width="30" height="36" viewBox="0 0 30 36" style="position:absolute;left:-3px;top:-2px;filter:drop-shadow(0 2px 3px #0006)"><path d="M4 3 L4 27 L10 21.5 L14 31 L18.5 29 L14.6 19.8 L23 19.4 Z" fill="#fff" stroke="#1c110a" stroke-width="2" stroke-linejoin="round"/></svg><i style="position:absolute;left:-26px;top:-26px;width:52px;height:52px;border-radius:50%;border:4px solid #ffffffe0;box-shadow:0 0 0 2px #1c110a70;opacity:0;transform:scale(.3)"></i>';
    // A dialog opened with showModal() covers everything else, so the pointer moves into it.
    const home = () => { const d = [...document.querySelectorAll('dialog[open]')].at(-1) || document.documentElement; if (p.parentNode !== d) d.append(p); };
    home(); new MutationObserver(home).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'], childList: true });
    addEventListener('mousemove', e => { p.style.left = `${e.clientX}px`; p.style.top = `${e.clientY}px`; }, true);
    addEventListener('mousedown', () => p.querySelector('i').animate([{ opacity: 1, transform: 'scale(.3)' }, { opacity: 0, transform: 'scale(1.1)' }], { duration: 450, easing: 'ease-out' }), true);
  };
  if (document.documentElement) add(); else document.addEventListener('DOMContentLoaded', add);
};

rmSync('profile', { recursive: true, force: true });
const context = await chromium.launchPersistentContext('profile', { headless: false, viewport: null, executablePath: process.env.CHROME || '/usr/bin/google-chrome', ignoreDefaultArgs: ['--enable-automation', '--hide-scrollbars'],
  args: ['--no-sandbox', '--kiosk', '--window-position=0,0', '--window-size=1440,810', '--force-device-scale-factor=1.33333', '--disable-infobars', '--no-first-run', '--disable-features=Translate', '--test-type', '--hide-scrollbars'] });
await context.addInitScript(POINTER);
let page = context.pages()[0] || await context.newPage(), at = [720, 405];
const errors = []; page.on('pageerror', e => errors.push(e.message));

const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
async function glide(x, y, ms = 650) {
  const [a, b] = at, t0 = performance.now(), bend = Math.min(60, Math.hypot(x - a, y - b) / 8);
  for (;;) { const t = Math.min((performance.now() - t0) / ms, 1), e = ease(t); await page.mouse.move(a + (x - a) * e, b + (y - b) * e - Math.sin(Math.PI * e) * bend); if (t === 1) break; await sleep(12); }
  at = [x, y];
}
const box = async sel => { const l = typeof sel === 'string' ? page.locator(sel).first() : sel; await l.waitFor({ state: 'visible', timeout: 60000 }); return l.boundingBox(); };
async function over(sel, ms, dx = 0, dy = 0) { const b = await box(sel); await glide(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, ms); }
async function click(sel, ms) { await over(sel, ms); await sleep(180); await page.mouse.down(); await sleep(90); await page.mouse.up(); }
const scroll = async (sel, end) => { await page.evaluate(([s, e]) => new Promise(done => { const n = document.querySelector(s), r = n.getBoundingClientRect(), from = scrollY, to = from + (e ? r.bottom - innerHeight + 14 : r.top - 14), t0 = performance.now(); const step = () => { const t = Math.min((performance.now() - t0) / 1400, 1), k = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; scrollTo(0, from + (to - from) * k); t < 1 ? requestAnimationFrame(step) : done(); }; step(); }), [sel, end]); };
const idle = () => page.waitForFunction(() => ![...document.querySelectorAll('.try-buttons button')].some(b => b.disabled), null, { timeout: 30000 });
const answered = () => page.waitForFunction(() => document.querySelector('.ns-inputbar').dataset.turnActive === 'false', null, { timeout: 120000 });

async function take(name, play) {
  if (only.length && !only.includes(name)) return;
  const t0 = performance.now(), marks = [], mark = what => marks.push([what, Math.round(performance.now() - t0) / 1000]);
  const cam = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'x11grab', '-framerate', '30', '-video_size', '1920x1080', '-draw_mouse', '0', '-i', process.env.DISPLAY, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '12', '-pix_fmt', 'yuv420p', `takes/${name}.mkv`], { stdio: ['pipe', 'inherit', 'inherit'] });
  await sleep(700); mark('start');
  try { await play(mark); mark('end'); } catch (e) { mark(`error ${e.message.slice(0, 300)}`); console.log(name, e.message); }
  cam.stdin.write('q'); await new Promise(r => cam.on('close', r));
  writeFileSync(`takes/${name}.json`, JSON.stringify({ marks, errors }, null, 1)); console.log(name, JSON.stringify(marks));
}
const open = async (url, wait = 2500) => { await page.goto(url, { waitUntil: 'load' }); await page.mouse.move(...at); await sleep(wait); };

const has = name => !only.length || only.includes(name), top = () => page.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' }));
if (has('real')) await open(`${SITE}?at=lyon&lang=en${Q}`, 5000);
await take('real', async mark => {
  await sleep(2600); mark('pit'); await over('#garden .job', 1200); await sleep(1600);
  mark('ask'); await click('#next [data-do=ask]', 1100); await page.waitForSelector('#next [data-do=take]', { timeout: 60000 }); mark('said'); await sleep(1100); await over('#owners li.fibre', 900); await sleep(3600);
  mark('lines'); await click('#next [data-do=reveal]', 1000); await sleep(10000);
  mark('take'); await click('#next [data-do=take]', 1000); await page.waitForFunction(() => document.querySelectorAll('#owners li.yes').length === 4, null, { timeout: 60000 }); mark('four'); await sleep(1300); await over('#owners li.water', 1000); await sleep(6000);
});
if (has('wish')) await open(`${SITE}?at=lyon&lang=en&wish${Q}`, 5000);
await take('wish', async mark => {
  await click('#next [data-do=ask]', 500); await page.waitForSelector('#next [data-do=take]', { timeout: 60000 }); await sleep(1600);
  mark('say'); await click('#sayings button:nth-child(2)', 1000); mark('sent'); await page.waitForSelector('#garden .spots circle', { timeout: 90000 }); mark('dots'); await answered(); mark('answer'); await sleep(7500);
  mark('yes'); await click('#ns-input', 800); await page.keyboard.type('Yes, put it there and ask everyone again.', { delay: 48 }); await sleep(350); await click('#ns-send', 500); mark('sent yes');
  await page.waitForSelector('dialog.assistant-review[open]', { timeout: 90000 }); mark('asks me'); await sleep(2800); await click('dialog.assistant-review button:not(.assistant-decline)'); mark('agreed'); await answered(); mark('moved'); await sleep(8000);
});
if (has('why') || has('tries')) await open(`${SITE}?lang=en&why${Q}`);
await take('why', async mark => {
  await sleep(2600); mark('ask'); await click('#next [data-do=ask]', 1000); await page.waitForSelector('#next [data-do=take]', { timeout: 60000 }); mark('said'); await sleep(2800);
  mark('why'); await click('#owners li.gas button.why', 1000); mark('sent'); await page.waitForSelector('.ns-consent-actions button', { timeout: 90000 }); mark('card'); await sleep(4500);
  await click(page.locator('.ns-consent-actions button').first(), 900); mark('allowed'); await page.waitForFunction(() => document.querySelector('#owners li.gas .voice')?.textContent.length > 40, null, { timeout: 90000 }); mark('voice'); await answered(); mark('answer'); await sleep(9000);
});
await take('tries', async mark => {
  if (!has('why')) { await click('#next [data-do=ask]'); await page.waitForSelector('#next [data-do=take]', { timeout: 60000 }); }
  await top(); await sleep(1200); await click('#next [data-do=take]', 800); await page.waitForSelector('#next [data-do=reveal]', { timeout: 60000 }); mark('open'); await sleep(4000);
  mark('reveal'); await click('#next [data-do=reveal]', 900); await sleep(6500); await click('#next [data-do=reveal]', 500); await sleep(1500);
  for (const what of ['Slip in a fake', 'Turn a no', 'Move it 10', 'Switch off', 'Come back']) { mark(what); await click(`#tries button:has-text("${what}")`, 900); await sleep(300); await idle(); mark(`${what} done`); await sleep(5200); }
});
if (has('desk')) { await open(`${SITE}?lang=en&desk${Q}`); await click('#next [data-do=ask]'); await page.waitForSelector('#next [data-do=take]', { timeout: 60000 }); await open('https://town-gas.jamaltopimbakaif.workers.dev/', 4000); }
await take('desk', async mark => { await sleep(1400); mark('map'); await over('.street-map', 1100); await sleep(2600); mark('question'); await over('.asked li', 1000); await sleep(4000); });
if (only.includes('check')) await context.exposeFunction('shoot', async id => { await page.addStyleTag({ content: '#film-pointer{display:none}' }); await page.evaluate(() => document.activeElement?.blur()); await page.screenshot({ path: `takes/talk ${id.replace(/\W+/g, ' ')}.png` }); });
if (only.includes('check')) for (let n = 1; n <= Number(process.env.RUNS || 1); n++) { // the ten talks of eval/talk.js, with the real model
  await open(`${SITE}?lang=en&check${n}${Q}`);
  const result = await page.evaluate(ids => import('./eval/talk.js').then(m => m.run(ids || undefined, {}, id => window.shoot(id))), process.env.TALKS ? process.env.TALKS.split(';') : null).catch(e => ({ error: e.message }));
  writeFileSync(`takes/talk-${n}.json`, JSON.stringify(result, null, 1)); console.log('talks', result.passed, 'of', result.of, result.neurons, result.error || '', JSON.stringify((result.rows || []).filter(r => !r.ok).map(r => [r.id, r.wrong, r.said])));
}
console.log('page errors', errors.length, errors.slice(0, 5)); await context.close();
