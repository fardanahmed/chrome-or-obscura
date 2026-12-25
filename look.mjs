// Temporary: what the failing tests see on the real pages.
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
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
for (const width of [390, 1024]) await say(`one-column ${width}: tint, glass, paper`, async () => {
  const page = await open(one, width, 844);
  return page.evaluate((round) => Object.fromEntries(['.close', '.close > i', '.glass', '.close img', '.hop'].map((s) => [s, [...document.querySelectorAll(s)].slice(0, 1).map((e) => eval(round)(e.getBoundingClientRect()))])), round);
});
await say('one-column: lines of the written resume', async () => {
  const page = await open(one, 1280, 720);
  await page.locator('.tool a[href="#write"]').click();
  await page.waitForTimeout(2500);
  return page.evaluate(() => { const box = document.querySelector('.tool .paper').getBoundingClientRect(); const flow = document.querySelector('.flow'); const seen = []; const walker = document.createTreeWalker(document.querySelector('.tool .paper'), NodeFilter.SHOW_TEXT); const range = document.createRange(); while (walker.nextNode()) { range.selectNodeContents(walker.currentNode); const rects = [...range.getClientRects()]; if (rects.length) seen.push(`${rects.length}x${Math.round(rects[0].left - box.left)},${Math.round(rects[0].top - box.top)},${Math.round(rects[0].width)} ${walker.currentNode.data.trim().slice(0, 14)}`); } return { font: document.fonts.check('16px Carlito'), go: document.querySelectorAll('.tool .paper .go').length, points: document.querySelector('.tool .paper .go')?.getAttribute('d').split('L').length, seen }; });
});
await say('one-column: pages of a long resume', async () => {
  const page = await open(one, 1280, 720);
  await page.locator('.tool a[href="#write"]').click();
  await page.fill('#text', `# Long\n\na@b.co · +1 555 0100\n\n## Experience\n${Array.from({ length: 14 }, (_, i) => `### Job ${i} | Company | ${2020 - i} – ${2021 - i}\n- One thing.\n- Another thing.\n- A third thing.`).join('\n')}`);
  await page.waitForTimeout(1500);
  return page.evaluate(() => { const f = document.querySelector('.flow'); return { papers: document.querySelectorAll('.tool .paper').length, scrollWidth: f.scrollWidth, clientWidth: f.clientWidth, scrollHeight: f.scrollHeight, clientHeight: f.clientHeight }; });
});
{
  const page = await open(one, 1280, 720);
  const folder = 'work/one-column/measure/files';
  for (const file of ['../../examples/two-columns.pdf', ...readdirSync(folder).slice(0, 3)]) await say(`one-column: reading ${file}`, () => page.evaluate(async (data) => {
    const t = [performance.now()];
    const [{ loadPdfjs, readPdf }, { wayThrough }] = await Promise.all([import('./pdf.js'), import('./way.js')]);
    t.push(performance.now());
    const pdfjs = await loadPdfjs();
    t.push(performance.now());
    const { pages } = await readPdf(pdfjs, Uint8Array.from(atob(data), (l) => l.charCodeAt(0)));
    t.push(performance.now());
    pages.map(({ lines, width }) => wayThrough(lines, width));
    t.push(performance.now());
    return { pages: pages.length, ms: t.slice(1).map((x, i) => Math.round(x - t[i])) };
  }, readFileSync(`${folder}/${file}`).toString('base64')));
}
for (const width of [768, 1024, 1440]) await say(`portfolio ${width}: glass and handwriting`, async () => {
  const page = await open(`${mine}/`, width, 900, { reducedMotion: 'reduce' });
  return page.evaluate((round) => ({ glass: eval(round)(document.querySelector('.glass').getBoundingClientRect()), dd: [...document.querySelectorAll('.paper dd')].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return [eval(round)(r.getBoundingClientRect()), eval(round)(e.getBoundingClientRect())]; }) }), round);
});
for (const width of [1440, 390]) await say(`portfolio ${width}: part-time`, async () => {
  const page = await open(`${mine}/`, width, 900);
  return page.getByText('part-time', { exact: true }).evaluate((e, round) => ({ ws: getComputedStyle(e).whiteSpace, rects: [...e.getClientRects()].map(eval(round)), parent: eval(round)(e.parentElement.getBoundingClientRect()), before: getComputedStyle(document.querySelector('.paper dl > div'), '::before').opacity }), round);
});
await say('portfolio: the list of articles', async () => {
  const page = await open(`${mine}/writing/`, 1440, 900);
  return page.evaluate((round) => [...document.querySelectorAll('.list.big > div')].slice(0, 2).map((d) => ({ css: [getComputedStyle(d).display, getComputedStyle(d).gridTemplateColumns], row: eval(round)(d.getBoundingClientRect()), a: [...d.querySelector('h2 a').getClientRects()].map(eval(round)), p: [...d.querySelector('p').getClientRects()].map(eval(round)), kids: [...d.children].map((k) => `${k.tagName}.${k.className} ${eval(round)(k.getBoundingClientRect())}`) })), round);
});
process.exit();
