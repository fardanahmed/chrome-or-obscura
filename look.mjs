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
await say('portfolio: part-time in the order of the test', async () => {
  const page = await open(`${mine}/`, 1440, 900);
  const out = [];
  for (const [width, height] of [[1440, 900], [390, 780], [360, 740]]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${mine}/`);
    out.push([width, await page.getByText('part-time', { exact: true }).evaluate((e, round) => [...e.getClientRects()].map(eval(round)), round)]);
  }
  return out;
});
await say('one-column: arrows in the pictures, slider', async () => {
  const page = await open(one, 1280, 720);
  return page.evaluate(() => ({ hop: document.querySelector('.hop').getBoundingClientRect().toJSON(), svg: document.querySelector('.hop').ownerSVGElement.getBoundingClientRect().toJSON() }));
});
const steps = {
  'import pdf.min.mjs': `import('./vendor/pdf.min.mjs').then((m) => Object.keys(m).length)`,
  'import the worker file in the page': `import('./vendor/pdf.worker.min.mjs').then((m) => Object.keys(m))`,
  'worker starts and answers': `new Promise((resolve) => { const w = new Worker('./vendor/pdf.worker.min.mjs', { type: 'module' }); w.onmessage = (e) => resolve(JSON.stringify(e.data).slice(0, 120)); w.onerror = (e) => resolve('error ' + e.message); setTimeout(resolve, 5000, 'nothing in 5 s'); })`,
  'open a PDF, 10 s': `import('./vendor/pdf.min.mjs').then((m) => { m.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs'; const task = m.getDocument({ data: Uint8Array.from(atob(DATA), (l) => l.charCodeAt(0)), isEvalSupported: false, useWasm: false }); return Promise.race([task.promise.then((p) => p.numPages + ' pages', (e) => 'fails: ' + e.message), new Promise((r) => setTimeout(r, 10000, 'nothing in 10 s'))]); })`,
  'one page: text': `import('./vendor/pdf.min.mjs').then(async (m) => { m.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs'; const pdf = await m.getDocument({ data: Uint8Array.from(atob(DATA), (l) => l.charCodeAt(0)), isEvalSupported: false, useWasm: false }).promise; const page = await pdf.getPage(1); return (await page.getTextContent()).items.length; })`,
};
const data = readFileSync('work/one-column/examples/two-columns.pdf').toString('base64');
for (const [name, code] of Object.entries(steps)) await say(`pdf.js: ${name}`, async () => (await open(one, 1280, 720)).evaluate(code.replace('DATA', JSON.stringify(data))));
process.exit();
