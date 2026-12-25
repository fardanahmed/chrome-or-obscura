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
const rules = {
  'as it is': '',
  'align-items: start': '.list.big > div { align-items: start !important }',
  'title in one row': '.list.big h2 { grid-row: auto !important }',
  'no space around the link': '.list.big h2 a { padding-block: 0 !important }',
  'no gap': '.list.big > div { gap: 0 !important }',
  'one-line titles': '.list.big h2 { white-space: nowrap; overflow: hidden }',
  'plain font': '.list.big * { font: 20px/24px sans-serif !important }',
  'columns in pixels': '.list.big > div { grid-template-columns: 600px 700px !important }',
};
for (const [name, css] of Object.entries(rules)) await say(`list, ${name}`, async () => {
  const page = await open(`${mine}/writing/`, 1440, 900);
  await page.evaluate((css) => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }, css);
  await page.waitForTimeout(300);
  return page.evaluate(() => [...document.querySelectorAll('.list.big > div')].slice(0, 3).map((d) => { const top = (e) => Math.round(e.getBoundingClientRect().top - d.getBoundingClientRect().top); return { height: Math.round(d.getBoundingClientRect().height), title: top(d.querySelector('h2')), text: top(d.querySelector('p')) }; }));
});
await say('list, its HTML', async () => (await open(`${mine}/writing/`, 1440, 900)).evaluate(() => document.querySelector('.list.big > div').outerHTML));
process.exit();
