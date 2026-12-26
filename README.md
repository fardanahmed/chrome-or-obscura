# Chrome or Obscura?

Obscura v0.2.9, measured on 26 December 2026. [Obscura](https://github.com/h4ckf0r0day/obscura) is a new, small browser for AI agents, written in Rust. Playwright can drive it like Chrome, over CDP, the protocol of Chrome's developer tools. So the question is: **can I swap it in for Chrome in the tests I already have?**

I took the browser tests of four of my own projects and ran them unchanged, five times each, in Chromium and in Obscura.

**Read this before the numbers:** three of the four projects are tools that work with files. You drop a PDF or a text in, and get a file out. Obscura can't take a file from Playwright yet, so many of their tests stop there. The fourth, my portfolio, is a site of ordinary pages.

| Project | Tests | Chromium | Chromium over CDP | Obscura |
|---|---|---|---|---|
| Portfolio: pages, a few small demos | 89 | 89 | 89 | **72** |
| One Column: checks a resume, makes a PDF | 43 | 43 | 43 | **9** |
| Review Desk: a person checks what a scanner read | 46 | 46 | 46 | **15** |
| Stack to Sheet: PDF forms into one spreadsheet | 40 | 40 | 40 | **2** |

In all five rounds the same number of tests passed. I saw no crash of Obscura. Six of its failures come from a switch in my tests that only Chromium knows. The middle column is there to be fair: it is the same Chromium, connected in the way Obscura is. It passes everything, so the connection is not to blame.

## Use it, or not?

**Worth a try** for reading pages: open, wait, find by role and text, click, type, read what is there. On the portfolio it needed about a third of the memory. I judge this from the tests that pass; I did not measure reading alone.

**Not yet** in place of Chrome in a test suite, when the tests

- put a file into the page or wait for a download,
- go through the page with the Tab key,
- jump to a place on a page, or go back and expect to be where they were,
- hold back scripts or fonts with `page.route`, or replace modules,
- switch JavaScript off,
- read PDFs with pdf.js, or split a long text into CSS columns,
- measure the layout. Some differences were one pixel, others put a button outside the screen.

## Time and memory

| | Chromium | Chromium over CDP | Obscura |
|---|---|---|---|
| Memory, portfolio: median, peak | 203, 303 MB | 203, 314 MB | **74, 117 MB** |
| Memory, Review Desk | 240, 407 MB | 243, 418 MB | **77, 314 MB** |
| Memory, One Column | 254, 371 MB | 253, 388 MB | **69, 102 MB** |
| Memory, Stack to Sheet | 246, 442 MB | 247, 439 MB | **78, 108 MB** |
| The 72 tests of the portfolio that pass in all three | 27.8 s | 31.7 s | **21.5 s** |
| The 9 of One Column | 9.5 s | 9.6 s | 9.8 s |
| The 15 of Review Desk | 8.6 s | 9.2 s | 9.3 s |

Each number is the median of five rounds. The memory is that of the whole run, and Obscura did less work in it, because a test that fails stops early. So only the portfolio, where 72 of 89 pass, is a fair guide.

On the portfolio Obscura was faster in all five rounds. On One Column and Review Desk it was usually a little slower, by less than a second. Stack to Sheet has no row, because only two tests pass. Only tests that pass everywhere count, because a test that fails waits up to 30 seconds. One thing may count against Obscura here: after a failed test Playwright starts a new browser.

## What stops the tests

A test stops at its first problem, so there may be more behind it.

| First problem | Portfolio | One Column | Review Desk | Stack to Sheet | Known to them |
|---|---|---|---|---|---|
| A file can't be given to the page (`DataTransfer`, `input.multiple`) | | 22 | 12 | 15 | [#1406](https://github.com/h4ckf0r0day/obscura/issues/1406) (fix open), [#1831](https://github.com/h4ckf0r0day/obscura/issues/1831) |
| `@media (scripting: none)` is applied although JavaScript runs, and hides the buttons | | | | 15 | not found |
| A link to a place further down stays at the top | 10 |  |  |  | not found |
| The layout is different | 1 | 1 | 8 |  | "long-tail CSS" is on their list of limits |
| No download event | | 1 | 4 | | [#1541](https://github.com/h4ckf0r0day/obscura/issues/1541) |
| `fetch()` of a `data:` address | | | 2 | 1 | [#907](https://github.com/h4ckf0r0day/obscura/issues/907) |
| A PDF in the size the page asks for. It says so clearly |  | 1 |  |  | "full CSS paged media" is on their list of limits |
| Tab moves no focus | | | 1 | 1 | a fix, [#1354](https://github.com/h4ckf0r0day/obscura/pull/1354), was closed without a merge |
| `page.route` doesn't hold back a script or a font, or stop or replace a module |  | 2 | 1 | 1 | [#643](https://github.com/h4ckf0r0day/obscura/issues/643) is close |
| JavaScript can't be switched off | | | 1 | 1 | not found |
| `<meta http-equiv="refresh">`, `animationend`, "back" at the old place, list of loaded files | 2 | | 1 | 1 | [#2006](https://github.com/h4ckf0r0day/obscura/issues/2006) and [#2034](https://github.com/h4ckf0r0day/obscura/issues/2034), each with a fix waiting; the others not found |
| My test starts Chromium with a switch that Obscura can't know | 1 | 1 | 1 | 3 | not their fault |
| A text, or a line in an SVG picture, asks for its own place and gets another one | 2 | 1 |  |  | not found |
| A long text isn't split into CSS columns |  | 2 |  |  | not found |
| No file chooser event |  | 1 |  |  | not found |
| The arrow keys don't move a slider |  | 1 |  |  | [#1096](https://github.com/h4ckf0r0day/obscura/issues/1096) |
| pdf.js opens no PDF: three gaps in a row, see below |  | 1 |  |  | not found |
| `getComputedStyle(e, '::before')` gives the style of `e` itself | 1 |  |  |  | not found |

"Not found" means: not in their issues when I searched on 26 December 2026.

One of these looked like the whole story of Stack to Sheet: the style rule that hides 15 tests' buttons. So I took that one rule out of my page and ran everything again. It didn't help: 1 test passed instead of 2, and the tests stopped by files went from 15 to 27. Chromium lost one as well (39 of 40), because my test for pages without JavaScript needs that rule.

Behind the PDF that didn't open there are three gaps in a row. The worker of pdf.js stops with "Cannot use 'import.meta' outside a module". pdf.js is prepared for a broken worker and would do the work in the page instead. But it listens for the failure with `addEventListener`, and Obscura tells only `onerror`. So nothing came in 10 seconds. Then I loaded the worker's code into the page myself, and the third gap showed: `structuredClone` can't hand over a buffer.

## The smallest page for each

`examples.mjs` has a page of a few lines for each cause. 45 small things, 7 of them the same in both browsers:

| | Chromium | Obscura |
|---|---|---|
| Find a button by its role and name | yes | yes |
| Answer a `fetch()` with `route.fulfill` | yes | yes |
| A PDF in A4 | yes | yes |
| One file into `<input type="file">` | 1 file | error: `DataTransfer is not defined` |
| A click on a link with `download` | download | nothing |
| Tab, four times | link, button, field, button | stays on the page's body |
| A link to `#down`, 3,000 pixels below | goes there | stays at the top |
| `javaScriptEnabled: false` | scripts don't run | scripts run |

The list is made of things that failed, so 7 of 45 is not a score.

## How it was done

- **Obscura:** the official Linux build with rendering, `obscura-x86_64-linux.tar.gz`, sha256 `c96b3997f6a9993b113d3f680d4c0799583dace51bc6329803b34d9ec9c71b25`, started with `serve --allow-private-network` and nothing else. No stealth mode, no proxy, no pages of other people.
- **Playwright 1.66.1**, in the portfolio 1.61.1: each project brings its own. `over-cdp.cjs` changes only what happens when a test asks for a browser. The tests don't know.
- All three browsers run one after the other on the same GitHub machine (Ubuntu 24.04), one test at a time.
- **Memory** is the PSS of all processes of the browser, four times a second. What two processes share is counted once.
- The projects are pinned to a commit in `projects.json`. Every number comes from `results/`: `node table.mjs` prints the tables.

## Run it yourself

Fork it, open Actions, choose "Measure" and press "Run workflow". With `[1]` as rounds it takes about 15 minutes. The tables are in the summary of the run. Nothing of Obscura runs on your own computer.

Four projects of one person are a small sample, and Obscura gets a new version every two weeks. If you read this much later, run it again.

Built with the help of AI coding tools. MIT license. I have nothing to do with Obscura or with any company that sells browsers.
