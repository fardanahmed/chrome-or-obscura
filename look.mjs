// Temporary: why pdf.js doesn't carry on in the page when its worker stops, and one line with 34 points.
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
const one = 'http://127.0.0.1:4173/';
const open = async (said) => { const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); if (said) page.on('console', (m) => said.push(m.text().slice(0, 160))); await page.goto(one); await page.waitForTimeout(1500); return page; };
const DATA = JSON.stringify(readFileSync('work/one-column/examples/two-columns.pdf').toString('base64'));

// 1. Who hears that a module worker failed?
for (const [name, listen] of Object.entries({
  onerror: `w.onerror = (e) => done('heard: ' + e.message)`,
  addEventListener: `w.addEventListener('error', (e) => done('heard: ' + e.message))`,
  'addEventListener with a signal': `w.addEventListener('error', (e) => done('heard: ' + e.message), { signal: new AbortController().signal })`,
})) for (const [what, code] of Object.entries({ 'import.meta': 'postMessage(typeof import.meta.url)', 'a plain throw': 'throw new Error("mine")' }))
  await say(`worker with ${what}: ${name}`, async () => (await open()).evaluate(`new Promise((done) => { const w = new Worker(URL.createObjectURL(new Blob([${JSON.stringify(code)}], { type: 'text/javascript' })), { type: 'module' }); w.onmessage = (e) => done('answers: ' + e.data); ${listen}; setTimeout(done, 4000, 'nothing in 4 s'); })`));

// 2. Does pdf.js reach its own way out ("Setting up fake worker")? 3. And does it read when the worker's code is already in the page?
const get = (before) => `Promise.all([import('./vendor/pdf.min.mjs'), ${before}]).then(async ([m, w]) => { if (w) globalThis.pdfjsWorker = w; m.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs'; const task = m.getDocument({ data: Uint8Array.from(atob(${DATA}), (l) => l.charCodeAt(0)), isEvalSupported: false, useWasm: false, verbosity: 5 }); const end = new Promise((r) => setTimeout(r, 15000, 'nothing in 15 s')); return Promise.race([end, task.promise.then(async (pdf) => { const page = await pdf.getPage(1); return pdf.numPages + ' pages, ' + (await page.getTextContent()).items.length + ' pieces of text'; }, (e) => 'fails: ' + e.message)]); })`;
await say('pdf.js as it is', async () => { const said = []; const out = await (await open(said)).evaluate(get('null')); return { out, said }; });
await say('pdf.js with the worker file imported in the page first', async () => { const said = []; const out = await (await open(said)).evaluate(get(`import('./vendor/pdf.worker.min.mjs')`)); return { out, said }; });

// 4. The bullet and the text beside it.
await say('one-column: first three points of the list', async () => {
  const page = await open();
  await page.locator('.tool a[href="#write"]').click();
  await page.waitForTimeout(2500);
  return page.evaluate(() => {
    const paper = document.querySelector('.tool .paper'); const top = paper.getBoundingClientRect().top;
    return [...paper.querySelectorAll('li')].slice(0, 3).map((e) => {
      const out = []; const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); const range = document.createRange();
      while (walk.nextNode()) { range.selectNodeContents(walk.currentNode); for (const c of range.getClientRects()) out.push([walk.currentNode.data.trim().slice(0, 10), +(c.top - top).toFixed(2), +c.height.toFixed(2), +c.left.toFixed(1), +c.width.toFixed(1)]); }
      const b = e.getBoundingClientRect();
      return { li: [+(b.top - top).toFixed(2), +b.height.toFixed(2)], font: `${getComputedStyle(e).fontSize} ${getComputedStyle(e).lineHeight} ${getComputedStyle(e).display}`, out, html: e.innerHTML.slice(0, 160) };
    });
  });
});
process.exit();
