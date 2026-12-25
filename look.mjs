import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('work/stack-to-sheet/package.json', import.meta.url))('@playwright/test');
const browser = await chromium.launch();
const say = async (name, run) => console.log(name, JSON.stringify(await run().catch((error) => `Error: ${error.message.split('\n')[0]}`))?.slice(0, 600));
for (const reducedMotion of ['no-preference', 'reduce']) {
  const page = await (await browser.newContext({ reducedMotion, viewport: { width: 1280, height: 720 } })).newPage();
  await page.goto('http://localhost:4180/stack-to-sheet/');
  await page.waitForFunction(() => window.started).catch(() => {});
  for (const ms of [0, 4000]) {
    await page.waitForTimeout(ms);
    console.log('--', reducedMotion, ms);
    await say('class', () => page.evaluate(() => document.querySelector('.first')?.className));
    await say('buttons in the page', () => page.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.textContent.slice(0, 30))));
    await say('buttons by role', () => page.getByRole('button').evaluateAll((all) => all.map((b) => b.textContent.slice(0, 30))));
    await say('role, hidden ones too', () => page.getByRole('button', { includeHidden: true }).count());
    await say('by name', () => page.getByRole('button', { name: /Shown on the form/ }).count());
    await say('styles above the button', () => page.evaluate(() => { const out = []; for (let e = document.querySelector('[data-answer]'); e; e = e.parentElement) { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); out.push([e.tagName, e.className, s.display, s.visibility, s.opacity, Math.round(r.width), Math.round(r.height), e.getAttribute('aria-hidden')].join(' ')); } return out; }));
    await say('aria tree', async () => (await page.locator('#ask').ariaSnapshot({ timeout: 3000 })));
  }
}
await browser.close();
process.exit();
