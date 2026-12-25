// node run.mjs <project> <column> <round>: all browser tests of one project, once. Writes results/<project>-<column>-<round>.json
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [project, column, round] = process.argv.slice(2);
const { arguments: more } = JSON.parse(readFileSync('projects.json', 'utf8'))[project];
const name = `${project}-${column}-${round}`;
const report = resolve(`results/${name}.report.json`);
mkdirSync('results', { recursive: true });

/** Memory of all processes of the browser, in MB. Linux splits what they share between them (PSS), so nothing counts twice. */
function memory() {
  let kb = 0;
  for (const pid of readdirSync('/proc').filter((one) => /^\d+$/.test(one))) {
    try {
      if (!/\/(chrome[^/]*|headless_shell|obscura[^/]*)$/.test(readlinkSync(`/proc/${pid}/exe`))) continue;
      kb += Number(/^Pss:\s+(\d+)/m.exec(readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8'))[1]);
    } catch {
      // It ended while we looked.
    }
  }
  return kb / 1024;
}
const samples = [];
const sampler = existsSync('/proc') && setInterval(() => samples.push(memory()), 250);

const child = spawn('npx', ['playwright', 'test', ...more, '--trace', 'off', '--retries', '0', '--workers', '1', '--reporter', 'json'], {
  cwd: `work/${project}`,
  shell: process.platform === 'win32',
  stdio: ['ignore', 'ignore', 'inherit'],
  env: {
    ...process.env,
    COLUMN: column,
    BROWSER_LOG: resolve(`results/${name}.log`),
    PLAYWRIGHT_JSON_OUTPUT_NAME: report,
    NODE_OPTIONS: `--require ${resolve('over-cdp.cjs').replaceAll('\\', '/')}`,
  },
});
await new Promise((done) => child.on('exit', done));
clearInterval(sampler);

const { suites, stats, errors } = JSON.parse(readFileSync(report, 'utf8'));
rmSync(report);
const plain = (text) => text.replace(/\x1b\[[0-9;]*m/g, '');
const tests = [];
const walk = (suite, above) => {
  const path = suite.title === suite.file ? [suite.file] : [...above, suite.title];
  for (const spec of suite.specs) {
    if (spec.tests.length !== 1) throw new Error(`${spec.title} ran in ${spec.tests.length} browsers`);
    const { status, duration, errors } = spec.tests[0].results.at(-1);
    tests.push({
      test: [...path, spec.title].join(' > '),
      status,
      ms: duration,
      ...(errors.length && { errors: errors.map(({ message }) => plain(message ?? '').slice(0, 900)) }),
    });
  }
  for (const inner of suite.suites ?? []) walk(inner, path);
};
for (const suite of suites) walk(suite, []);
const busy = samples.filter((mb) => mb > 0).sort((a, b) => a - b);
const result = {
  project,
  column,
  round: Number(round),
  passed: tests.filter(({ status }) => status === 'passed').length,
  skipped: tests.filter(({ status }) => status === 'skipped').length,
  of: tests.length,
  seconds: Math.round(stats.duration / 1000),
  mb: busy.length ? { median: Math.round(busy[busy.length >> 1]), highest: Math.round(busy.at(-1)) } : null,
  errors: errors.map(({ message }) => plain(message ?? '')),
  tests,
};
writeFileSync(`results/${name}.json`, `${JSON.stringify(result, null, 1)}\n`);
console.log(name, `${result.passed} of ${result.of} passed, ${result.skipped} skipped, ${result.seconds} s`, result.mb ?? '');
