// node table.mjs: reads results/, writes results.json and prints the tables. Every number in the README comes from here.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const read = (name) => JSON.parse(readFileSync(`results/${name}`, 'utf8'));
const names = readdirSync('results').filter((name) => name.endsWith('.json'));
const runs = names.filter((name) => !name.startsWith('examples')).map(read);
const columns = ['chromium', 'chromium-cdp', 'obscura'];
const projects = [...new Set(runs.map(({ project }) => project))].sort();
const middle = (all) => all.toSorted((a, b) => a - b)[all.length >> 1];
const range = (all) => (Math.min(...all) === Math.max(...all) ? `${all[0]}` : `${Math.min(...all)} to ${Math.max(...all)}`);
const row = (cells) => `| ${cells.join(' | ')} |`;

/** The first cause that stops a test in Obscura. The order matters: the first that fits is taken. */
const causes = [
  ['no `DataTransfer`, no `input.multiple`: files can\'t be given to the page', /DataTransfer is not defined|Non-multiple file input/],
  ['no download event', /waiting for event "download"/],
  ['`fetch` of a `data:` address', /AbortError: net::ERR_FAILED/],
  ['Tab moves no focus', /Tab never reached|^Error: "Stack to Sheet/],
  ['page.route: a script or a font is not held back, a module is not stopped or replaced', /returned HTTP 404|Review desk' \}\)\s+Expected: 0|"no question left"|locator\('\.tool \.before'\)|^>.*await opacity\(\)\)\.toEqual/m],
  ['`animationend` never comes', /locator\('\.play'\)/],
  ['`<meta http-equiv="refresh">` sends nobody on', /time-off-service/],
  ['"back" starts at the top of the page again', /Expected: > \d+\s+Received:\s+0/],
  ['a PDF in the size the page asks for: refused, with a clear message', /does not yet support CSS @page/],
  ['the page runs its scripts although JavaScript is off', /locator\('(\.off|noscript p)'\)/],
  ['no list of the files a page loaded', /toHaveLength[\s\S]*woff2/],
  ['a switch for Chromium, which Obscura can\'t know (letters twice as large)', /"32px"|"letters": 32/],
  ['`@media (scripting: none)` is applied, so the buttons are hidden', /waiting for getByRole\('button', \{ name: (\/Shown on the form\/|'Look at the form')/],
  ['a link to a place further down stays at the top', /Locator:\s+(locator\('#contact'\)|getByRole\('heading', \{ name: 'Quarter hours')/],
  // 33 and 34: the first point of a list takes two lines in Obscura.
  ['the layout is different', /expect\(locator\)\.toBeInViewport|fits\.ts|under the glass|expect\(received\)\.toBeCloseTo|188 x 58|\[data-answer="1"\] at 390|title - text\)|Expected: 33\s+Received: 34/],
  // Looked at one by one, on the real page and with the smallest page in examples.mjs.
  ['no file chooser event', /waiting for event "filechooser"/],
  ['long text is not split into CSS columns', /not\.toHaveCount\(expected\) failed\s+Locator:\s+locator\('\.tool \.paper'\)/],
  ['arrow keys do not move a slider', /Received: "Line 1 of 16/],
  ['pdf.js opens no PDF: its worker stops at `import.meta`, and the error is not heard', /^>.*const crossed = await page\.evaluate/m],
  ['`getComputedStyle(e, "::before")` gives the style of e', /^>.*expect\.poll\(\(\) => lit\(/m],
  ['a text or a line in a picture measures itself and gets other numbers', /^>.*(first\.top > tint\.top|of hand\) expect|'part-time'.*getClientRects)/m],
];
const other = 'other';
const cause = ({ errors = [] }) => causes.find(([, sign]) => sign.test(errors.join('\n')))?.[0] ?? other;

const summary = {};
for (const project of projects) {
  const of = (column) => runs.filter((run) => run.project === project && run.column === column).sort((a, b) => a.round - b.round);
  const always = (test) => columns.every((column) => of(column).every((run) => run.tests.find((one) => one.test === test).status === 'passed'));
  const shared = of('chromium')[0].tests.map(({ test }) => test).filter(always);
  summary[project] = { tests: of('chromium')[0].of, passInAll: shared.length, columns: {} };
  for (const column of columns) {
    summary[project].columns[column] = {
      passed: of(column).map(({ passed }) => passed),
      seconds: of(column).map(({ seconds }) => seconds),
      // Only the tests that pass everywhere. A test that fails waits up to 30 seconds, and that is no measure of speed.
      msOfShared: of(column).map(({ tests }) => tests.filter(({ test }) => shared.includes(test)).reduce((sum, { ms }) => sum + ms, 0)),
      mbMedian: of(column).map(({ mb }) => mb.median),
      mbHighest: of(column).map(({ mb }) => mb.highest),
    };
  }
  const counts = {};
  const last = of('obscura').at(-1);
  for (const test of last.tests.filter(({ status }) => status !== 'passed')) (counts[cause(test)] ??= []).push(test.test);
  summary[project].causes = counts;
}

console.log(row(['Project', 'Tests', 'Chromium', 'Chromium over CDP', 'Obscura']), `\n${row(Array(5).fill('---'))}`);
for (const [project, { tests, columns: found }] of Object.entries(summary)) console.log(row([project, tests, ...columns.map((column) => range(found[column].passed))]));
console.log(`\n${row(['Project', 'Tests that pass in all three', 'Chromium', 'Chromium over CDP', 'Obscura'])}\n${row(Array(5).fill('---'))}`);
for (const [project, { passInAll, columns: found }] of Object.entries(summary)) {
  console.log(row([`${project}, seconds`, passInAll, ...columns.map((column) => (middle(found[column].msOfShared) / 1000).toFixed(1))]));
  console.log(row([`${project}, MB, middle and highest`, '', ...columns.map((column) => `${middle(found[column].mbMedian)}, ${middle(found[column].mbHighest)}`)]));
}
console.log(`\n${row(['What stops a test in Obscura first', ...projects])}\n${row(Array(projects.length + 1).fill('---'))}`);
for (const [name] of [...causes, [other]]) {
  const counts = projects.map((project) => summary[project].causes[name]?.length ?? 0);
  if (counts.some(Boolean)) console.log(row([name, ...counts]));
}
const examples = Object.fromEntries(names.filter((name) => name.startsWith('examples')).map((name) => [name.slice(9, -5), read(name)]));
if (examples.obscura) {
  console.log(`\n${row(['Smallest example', 'Chromium', 'Obscura'])}\n${row(Array(3).fill('---'))}`);
  for (const name of Object.keys(examples.chromium)) {
    const [a, b, c] = [examples.chromium, examples['chromium-cdp'], examples.obscura].map((all) => JSON.stringify(all[name]) ?? 'undefined');
    if (a !== b) throw new Error(`${name}: Chromium says something else over CDP`);
    console.log(row([name, `\`${a}\``, a === c ? 'the same' : `\`${c}\``]));
  }
}
writeFileSync('results.json', `${JSON.stringify({ summary, examples }, null, 1)}\n`);
