/**
 * Loaded into Playwright's own process, so that no test has to change. When a test asks for a browser, it gets
 *   chromium-cdp: the Chromium that Playwright starts, with the same switches, but connected over CDP
 *   obscura:      Obscura, connected over CDP
 * Everything after that is the same Playwright.
 */
const { spawn } = require('node:child_process');
const { appendFileSync } = require('node:fs');
const Module = require('node:module');
const net = require('node:net');

const { COLUMN, OBSCURA, BROWSER_LOG } = process.env;

const freePort = () =>
  new Promise((done) => {
    const server = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });

async function listening(port, child) {
  for (let i = 0; i < 200; i++) {
    if (child && child.exitCode !== null) break;
    const open = await new Promise((done) => {
      const socket = net.connect(port, '127.0.0.1', () => (socket.destroy(), done(true))).on('error', () => done(false));
    });
    if (open) return;
    await new Promise((done) => setTimeout(done, 50));
  }
  throw new Error(`${COLUMN} did not start`);
}

function change(chromium) {
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async (options = {}) => {
    const port = await freePort();
    let stop;
    let address;
    if (COLUMN === 'chromium-cdp') {
      // Where Playwright keeps the `launchOptions` of a test. Our one switch must not replace them.
      const args = options.args ?? chromium._playwright._defaultLaunchOptions?.args ?? [];
      const real = await launch({ ...options, args: [...args, `--remote-debugging-port=${port}`] });
      stop = () => real.close();
      address = `http://127.0.0.1:${port}`;
      await listening(port);
    } else {
      const child = spawn(OBSCURA, ['serve', '--port', String(port), '--allow-private-network']);
      const log = (text) => BROWSER_LOG && appendFileSync(BROWSER_LOG, text);
      child.stdout.on('data', log);
      child.stderr.on('data', log);
      child.on('exit', (code, signal) => log(`\n[ended: ${code ?? signal}]\n`));
      stop = () => child.kill();
      address = `ws://127.0.0.1:${port}`;
      await listening(port, child);
    }
    const browser = await chromium.connectOverCDP(address);
    const close = browser.close.bind(browser);
    browser.close = async (...args) => {
      await close(...args).catch(() => {});
      await stop();
    };
    return browser;
  };
}

if (COLUMN && COLUMN !== 'chromium') {
  const load = Module._load;
  let done = false;
  Module._load = function (name, ...rest) {
    const loaded = load.call(this, name, ...rest);
    if (!done && /^playwright-core$/.test(name) && loaded.chromium) {
      done = true;
      change(loaded.chromium);
    }
    return loaded;
  };
}
