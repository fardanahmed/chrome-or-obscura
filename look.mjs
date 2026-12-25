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
await say('one-column: lines with and without the blank places', async () => {
  const page = await open(one, 1280, 720);
  await page.locator('.tool a[href="#write"]').click();
  await page.waitForTimeout(2500);
  return page.evaluate(() => [false, true].map((skip) => {
    const paper = document.querySelector('.tool .paper');
    const box = paper.getBoundingClientRect(); const lines = []; const texts = [];
    const walker = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT); const range = document.createRange();
    while (walker.nextNode()) {
      if (skip && !walker.currentNode.data.trim()) continue;
      range.selectNodeContents(walker.currentNode);
      for (const r of range.getClientRects()) { const y = r.top - box.top + r.height / 2 + r.height * 0.82 * 0.35; if (!r.width) continue; if (lines.length && Math.abs(lines.at(-1) - y) < 6) continue; lines.push(y); texts.push(walker.currentNode.data.trim().slice(0, 8)); }
    }
    return [lines.length, texts.join('|')];
  }));
});
await say('one-column: is a held font asked for', async () => {
  const page = await open(one, 1280, 720);
  const asked = [];
  await page.route(/carlito.*woff2?$/, (route) => { asked.push(route.request().url().split('/').pop()); });
  await page.goto(`${one}?again#write`, { waitUntil: 'commit' });
  await page.waitForTimeout(3000);
  return { asked, papers: await page.locator('.tool .paper h1').count(), status: await page.evaluate(() => document.fonts.status) };
});
process.exit();
