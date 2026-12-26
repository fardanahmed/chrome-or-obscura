// node examples.mjs: the smallest page for each cause of a failure. COLUMN says which browser, as in run.mjs.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const { chromium } = createRequire(new URL('work/stack-to-sheet/package.json', import.meta.url))('@playwright/test');
const file = (name) => ({ name, mimeType: 'text/plain', buffer: Buffer.from('x') });

/** How far down the page is, in thousands of pixels. */
const thousands = (page) => page.evaluate(() => Math.round(scrollY / 1000));

/** The real pdf.js and a form of Stack to Sheet. `first`: load the worker's file in the page, then pdf.js starts no worker. */
const readPdf = async (first) => {
  if (first) globalThis.pdfjsWorker = await import('/worker.js');
  const { getDocument, GlobalWorkerOptions } = await import('/pdf.js');
  GlobalWorkerOptions.workerSrc = '/worker.js';
  const data = new Uint8Array(await (await fetch('/form.pdf')).arrayBuffer());
  const read = getDocument({ data }).promise.then(
    async (pdf) => ((await (await pdf.getPage(1)).getTextContent()).items.length ? 'its text' : 'no text'),
    ({ message }) => message,
  );
  return Promise.race([read, new Promise((resolve) => setTimeout(resolve, 10_000, 'nothing in 10 seconds'))]);
};

/** `html` is the page, `see` is what a test would look at. The right answer is what Chromium says. */
const examples = {
  'one file into an input': {
    html: '<input type="file">',
    see: async (page) => {
      await page.locator('input').setInputFiles([file('a.txt')]);
      return page.evaluate(() => document.querySelector('input').files.length);
    },
  },
  'two files into an input with multiple': {
    html: '<input type="file" multiple>',
    see: async (page) => {
      await page.locator('input').setInputFiles([file('a.txt'), file('b.txt')]);
      return page.evaluate(() => document.querySelector('input').files.length);
    },
  },
  'one file from the disk': {
    html: '<input type="file">',
    see: async (page) => {
      await page.locator('input').setInputFiles('README.md');
      return page.evaluate(() => document.querySelector('input').files.length);
    },
  },
  'input.multiple': {
    html: '<input type="file" multiple>',
    see: (page) => page.evaluate(() => document.querySelector('input').multiple),
  },
  'new DataTransfer(), for a drop': {
    html: '',
    see: (page) => page.evaluate(() => typeof new DataTransfer().items),
  },
  'a download from a blob': {
    html: `<button>Save</button><script>document.querySelector('button').onclick = () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['x'])); a.download = 'a.txt'; a.click(); }</script>`,
    see: async (page) => {
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.locator('button').click()]);
      return download.suggestedFilename();
    },
  },
  'a download from the server': {
    html: '<a href="/file" download="a.txt">Save</a>',
    see: async (page) => {
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.locator('a').click()]);
      return download.suggestedFilename();
    },
  },
  'fetch of a data: address': {
    html: '',
    see: (page) => page.evaluate(async () => (await fetch('data:text/plain,abc')).text()),
  },
  'JavaScript switched off': {
    html: '<noscript><p>No script</p></noscript><script>document.body.append("ran")</script>',
    context: { javaScriptEnabled: false },
    see: (page) => page.locator('body').innerText(),
  },
  'a style for pages without JavaScript': {
    html: '<style>@media (scripting: none) { button { display: none } }</style><button>Go</button>',
    see: (page) => page.locator('button').isVisible(),
  },
  'media rules that do not fit this browser': {
    html: '',
    see: (page) =>
      page.evaluate(() =>
        ['(scripting: none)', '(hover: none)', '(pointer: coarse)', '(forced-colors: active)', '(prefers-contrast: more)', '(prefers-color-scheme: dark)', '(no-such-thing: 1)'].filter(
          (rule) => matchMedia(rule).matches,
        ),
      ),
  },
  'Tab goes from button to button': {
    html: '<a href="#a">A</a><button>B</button><input aria-label="C"><button>D</button>',
    see: async (page) => {
      const seen = [];
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('Tab');
        seen.push(await page.evaluate(() => document.activeElement.tagName));
      }
      return seen;
    },
  },
  'Tab from a field that has the focus': {
    html: '<input aria-label="A"><button>B</button>',
    see: async (page) => {
      await page.locator('input').focus();
      await page.keyboard.press('Tab');
      return page.evaluate(() => document.activeElement.tagName);
    },
  },
  'animationend': {
    html: `<style>@keyframes in { from { opacity: 0 } } p { animation: in .2s both .2s }</style><p>x</p>
      <script>addEventListener('animationend', (event) => (window.ended = event.animationName))</script>`,
    see: async (page) => {
      await page.waitForTimeout(1500);
      return page.evaluate(() => window.ended ?? 'never');
    },
  },
  'what a slow animation shows before it starts': {
    html: '<style>@keyframes in { from { opacity: 0 } } p { animation: in .2s both 5s }</style><p>x</p>',
    see: (page) => page.evaluate(() => getComputedStyle(document.querySelector('p')).opacity),
  },
  'a page that sends you on (meta refresh)': {
    html: '<meta http-equiv="refresh" content="0;url=/file">',
    see: async (page) => {
      await page.waitForTimeout(1500);
      return new URL(page.url()).pathname === '/file';
    },
  },
  'a link to a place further down, after a click': {
    html: '<a href="#down">Down</a><div style="height:3000px"></div><h2 id="down">Here</h2><div style="height:3000px"></div>',
    see: async (page) => {
      await page.locator('a').click();
      await page.waitForTimeout(500);
      return thousands(page);
    },
  },
  'an address with a place further down': {
    html: '<div style="height:3000px"></div><h2 id="down">Here</h2><div style="height:3000px"></div>',
    see: async (page) => {
      await page.goto(`${page.url()}?again#down`);
      await page.waitForTimeout(500);
      return thousands(page);
    },
  },
  'scrolled down, gone to another page, and back': {
    html: '<div style="height:6000px"></div>',
    see: async (page) => {
      await page.evaluate(() => scrollTo(0, 3000));
      const down = await thousands(page);
      await page.goto(`${base}/file`);
      await page.goBack();
      await page.waitForTimeout(500);
      return [down, await thousands(page)];
    },
  },
  'a PDF in the size the page asks for': {
    html: '<style>@page { size: A5 }</style>x',
    see: async (page) => (await page.pdf({ preferCSSPageSize: true })).subarray(0, 4).toString(),
  },
  'a PDF in A4': {
    html: 'x',
    see: async (page) => (await page.pdf({ format: 'A4' })).subarray(0, 4).toString(),
  },
  'a click that opens the file chooser': {
    html: '<input type="file">',
    see: async (page) => {
      const chooser = page.waitForEvent('filechooser', { timeout: 5000 }).then(() => 'filechooser');
      await Promise.all([chooser, page.locator('input').click()]);
      return chooser;
    },
  },
  'arrow keys on a slider': {
    html: '<input type="range" min="0" max="9" value="4">',
    see: async (page) => {
      const slider = page.locator('input');
      await slider.press('ArrowRight');
      const right = await slider.inputValue();
      await slider.press('Home');
      return [right, await slider.inputValue()];
    },
  },
  'long text in columns: how many are there': {
    html: `<div style="width:200px;height:100px;column-width:200px;column-gap:0;column-fill:auto;font:20px/20px sans-serif">${'<p style="margin:0">x</p>'.repeat(18)}</div>`,
    see: (page) => page.evaluate(() => document.querySelector('div').scrollWidth / 200),
  },
  'an animation while it runs, and after it': {
    html: '<style>@keyframes hide { from, to { opacity: 0 } } p { animation: hide 3s }</style><p>x</p>',
    see: async (page) => {
      const opacity = () => page.evaluate(() => getComputedStyle(document.querySelector('p')).opacity);
      const first = await opacity();
      await page.waitForTimeout(4000);
      return [first, await opacity()];
    },
  },
  'the style of ::before': {
    html: '<style>p::before { content: "a"; opacity: 0 }</style><p>x</p>',
    see: (page) => page.evaluate(() => getComputedStyle(document.querySelector('p'), '::before').opacity),
  },
  'a short text in a wide box: how wide is the text': {
    html: '<p style="width:500px">ab</p>',
    see: (page) =>
      page.evaluate(() => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector('p'));
        return range.getBoundingClientRect().width < 100 ? 'as wide as the letters' : 'as wide as the box';
      }),
  },
  'a word that may not break: in how many pieces is it': {
    html: '<p style="width:270px;font:16px sans-serif">Software Engineer at Somewhere, <span style="white-space:nowrap">part-time</span></p>',
    see: (page) => page.evaluate(() => document.querySelector('span').getClientRects().length),
  },
  'a font held back with page.route': {
    html: '<style>@font-face { font-family: Late; src: url(/late.woff2) }</style><p style="font-family:Late">x</p>',
    before: (page) => page.route('**/late.woff2', () => {}),
    goto: { waitUntil: 'commit' },
    see: async (page) => {
      await page.waitForTimeout(1500);
      return page.evaluate(() => document.fonts.status);
    },
  },
  'a script that route.abort() should stop': {
    html: '<script src="/late.js"></script>',
    before: (page) => page.route('**/late.js', (route) => route.abort()),
    see: (page) => page.evaluate(() => window.late ?? 'stopped'),
  },
  'a module that route.abort() should stop': {
    html: '<script type="module" src="/late.js"></script>',
    before: (page) => page.route('**/late.js', (route) => route.abort()),
    see: (page) => page.evaluate(() => window.late ?? 'stopped'),
  },
  'the place of a line in an SVG picture': {
    html: '<svg width="100" height="100" style="display:block"><path d="M10 10H60V40" fill="none" stroke="red"/></svg>',
    see: (page) => page.evaluate(() => { const { width, height } = document.querySelector('path').getBoundingClientRect(); return [width, height]; }),
  },
  'a title beside a long text, on one baseline: how many pixels lower is it': {
    html: `<div style="display:grid;grid-template-columns:100px 300px;align-items:baseline;font:20px/20px sans-serif"><b>a</b><p style="margin:0">${'word '.repeat(60)}</p></div>`,
    see: (page) => page.evaluate(() => { const [title, text] = ['b', 'p'].map((name) => document.querySelector(name).getBoundingClientRect().top); return Math.round(title - text); }),
  },
  'a module worker that uses import.meta': {
    html: 'x',
    see: (page) =>
      page.evaluate(
        () =>
          new Promise((resolve) => {
            const worker = new Worker('/meta.js', { type: 'module' });
            worker.onmessage = ({ data }) => resolve(data);
            worker.onerror = ({ message }) => resolve(message || 'error');
            setTimeout(resolve, 3000, 'no answer');
          }),
      ),
  },
  'a worker that fails, heard with addEventListener': {
    html: 'x',
    see: (page) =>
      page.evaluate(
        () =>
          new Promise((resolve) => {
            new Worker('/fails.js').addEventListener('error', () => resolve('heard'));
            setTimeout(resolve, 3000, 'nothing');
          }),
      ),
  },
  'structuredClone that hands over a buffer': {
    html: 'x',
    see: (page) =>
      page.evaluate(() => {
        const bytes = new Uint8Array([1, 2, 3]);
        try {
          return structuredClone(bytes, { transfer: [bytes.buffer] }).length;
        } catch ({ message }) {
          return message;
        }
      }),
  },
  'the worker of pdf.js by itself': {
    html: 'x',
    see: (page) =>
      page.evaluate(
        () =>
          new Promise((resolve) => {
            const worker = new Worker('/worker.js', { type: 'module' });
            worker.onmessage = ({ data }) => resolve(data.action);
            worker.onerror = ({ message }) => resolve(message || 'error');
            setTimeout(resolve, 3000, 'no answer');
          }),
      ),
  },
  'the text of a PDF with pdf.js': { html: 'x', see: (page) => page.evaluate(readPdf, false) },
  'the same without its worker': { html: 'x', see: (page) => page.evaluate(readPdf, true) },
  'a button that fades in, by its role': {
    html: '<style>@keyframes in { from { opacity: 0 } } div { animation: in .2s both .2s }</style><div><button>Go</button></div>',
    see: (page) => page.getByRole('button', { name: 'Go' }).count(),
  },
  'a button by role, name in two parts': {
    html: '<button><span>Shown on the form</span><b>1,050.00</b></button>',
    see: (page) => page.getByRole('button', { name: /Shown on the form/ }).count(),
  },
  'a script held back with page.route': {
    html: '<script src="/late.js"></script>',
    before: (page) =>
      page.route('**/late.js', async (route) => {
        await new Promise((done) => setTimeout(done, 1500));
        await route.continue();
      }),
    goto: { waitUntil: 'commit' },
    see: async (page) => {
      await page.waitForTimeout(500);
      const early = await page.evaluate(() => window.late ?? 'not yet');
      await page.waitForTimeout(2500);
      return [early, await page.evaluate(() => window.late ?? 'never')];
    },
  },
  'a module made up with route.fulfill': {
    html: '',
    before: (page) =>
      page.route('**/made-up.js', (route) =>
        route.fulfill({ contentType: 'text/javascript', body: 'export const x = 7' }),
      ),
    see: (page) => page.evaluate(async () => (await import('/made-up.js')).x),
  },
  'a fetch answered with route.fulfill': {
    html: '',
    before: (page) => page.route('**/made-up.txt', (route) => route.fulfill({ body: 'seven' })),
    see: (page) => page.evaluate(async () => (await fetch('/made-up.txt')).text()),
  },
  'which files the page loaded': {
    html: '<link rel="stylesheet" href="/a.css"><script src="/a.js"></script>',
    see: (page) => page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => new URL(name).pathname).sort()),
  },
};

const library = 'work/stack-to-sheet/node_modules/pdfjs-dist/legacy/build';
const files = {
  '/late.js': 'window.late = "came"',
  '/meta.js': 'postMessage(typeof import.meta.url)',
  '/fails.js': 'throw new Error("on purpose")',
  '/pdf.js': readFileSync(`${library}/pdf.min.mjs`),
  '/worker.js': readFileSync(`${library}/pdf.worker.min.mjs`),
  '/form.pdf': readFileSync('work/stack-to-sheet/public/samples/grant-01.pdf'),
};
const server = createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const types = { css: 'text/css', js: 'text/javascript', pdf: 'application/pdf' };
  if (pathname.startsWith('/page/')) {
    response.setHeader('content-type', 'text/html; charset=utf-8');
    return response.end(`<!doctype html><title>x</title><body>${examples[decodeURIComponent(pathname.slice(6))].html}`);
  }
  const type = types[pathname.split('.')[1]];
  response.statusCode = type || pathname === '/file' ? 200 : 404;
  response.setHeader('content-type', type ?? 'text/plain');
  response.end(files[pathname] ?? '');
}).listen(0);
const base = `http://localhost:${server.address().port}`;

const browser = await chromium.launch();
const results = {};
for (const [name, { context: options, before, goto, see }] of Object.entries(examples)) {
  const context = await browser.newContext(options);
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await before?.(page);
    await page.goto(`${base}/page/${encodeURIComponent(name)}`, goto);
    results[name] = await see(page);
  } catch (error) {
    results[name] = `Error: ${error.message.replace(/\x1b\[[0-9;]*m/g, '').split('\n')[0].slice(0, 200)}`;
  }
  console.log(`${name}: ${JSON.stringify(results[name])}`);
  await context.close().catch(() => {});
}
mkdirSync('results', { recursive: true });
writeFileSync(`results/examples-${process.env.COLUMN ?? 'chromium'}.json`, `${JSON.stringify(results, null, 1)}\n`);
await browser.close();
server.close();
process.exit();
