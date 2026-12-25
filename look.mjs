// Temporary: what the failing tests see on the real pages.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(new URL('work/one-column/package.json', import.meta.url))('@playwright/test');
const browser = await chromium.launch();
const say = async (name, run) => {
  const start = Date.now();
  let out;
  try { out = await Promise.race([run(), new Promise((_, no) => setTimeout(no, 60000, new Error('60 s')))]); } catch (e) { out = `Error: ${e.message.split('\n')[0]}`; }
  console.log(`## ${name} (${Date.now() - start} ms)\n${JSON.stringify(out)}`);
};
const round = `(r) => [r.left, r.top, r.right, r.bottom].map(Math.round)`;
const open = async (url, width, height, options) => { const page = await (await browser.newContext({ viewport: { width, height }, ...options })).newPage(); await page.goto(url); await page.waitForTimeout(1500); return page; };
const one = 'http://127.0.0.1:4173/';
const mine = 'http://127.0.0.1:4330';
for (const abort of [false, true]) await say(`one-column: opened ${abort ? 'without app.js' : 'as it is'}`, async () => {
  const page = await open(one, 1280, 720);
  if (abort) await page.route('**/app.js', (route) => route.abort());
  await page.reload();
  const look = () => page.evaluate(() => ({ main: document.querySelector('main').className, state: document.querySelector('main').dataset.state, app: performance.getEntriesByType('resource').length, media: ['(scripting: enabled)', '(prefers-reduced-motion: no-preference)', 'screen'].map((m) => matchMedia(m).matches), css: ['.tool .paper svg', '#got'].map((s) => { const c = getComputedStyle(document.querySelector(s)); return [c.opacity, c.animationName, c.animationDuration]; }) }));
  const first = await look();
  await page.waitForTimeout(3500);
  return [first, await look()];
});
await say('one-column: text places after writing', async () => {
  const page = await open(one, 1280, 720);
  await page.locator('.tool a[href="#write"]').click();
  await page.waitForTimeout(2500);
  return page.evaluate(() => { const walker = document.createTreeWalker(document.querySelector('.tool .paper'), NodeFilter.SHOW_TEXT); const range = document.createRange(); let blank = 0, all = 0; while (walker.nextNode()) { range.selectNodeContents(walker.currentNode); const n = range.getClientRects().length; all += n; if (!walker.currentNode.data.trim()) blank += n; } return { all, blank }; });
});
process.exit();
