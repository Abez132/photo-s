/**
 * Prints docs/Project-Report.html to docs/Project-Report.pdf with headless
 * Chrome or Edge. Run after `npm run report` (which builds the HTML).
 *
 * Override the browser with CHROME_PATH if it is installed elsewhere.
 */
import { existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const html = path.resolve('docs/Project-Report.html');
const pdf = path.resolve('docs/Project-Report.pdf');

if (!existsSync(html)) {
  console.error('docs/Project-Report.html is missing. Run `npm run report` first.');
  process.exit(1);
}

const candidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const browser = candidates.find((candidate) => existsSync(candidate));
if (!browser) {
  console.error('No Chrome or Edge found. Set CHROME_PATH to the browser executable, or print docs/Project-Report.html to PDF manually.');
  process.exit(1);
}

const url = `file:///${html.replace(/\\/g, '/')}`;
execFileSync(
  browser,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-pdf-header-footer',
    '--virtual-time-budget=6000',
    `--print-to-pdf=${pdf}`,
    url,
  ],
  { stdio: 'inherit' },
);

const kb = (statSync(pdf).size / 1024).toFixed(0);
console.log(`wrote docs/Project-Report.pdf (${kb} KB) with ${path.basename(browser)}`);
