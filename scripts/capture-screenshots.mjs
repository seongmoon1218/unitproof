#!/usr/bin/env node
/**
 * Local visual verification for UnitProof (dev tool).
 *  - serves ./out with scripts/serve-out.mjs
 *  - drives headless Chromium (Playwright) through the real user flow
 *  - writes the two preview screenshots to ../../downloads/ and copies to docs/screenshots/
 *
 * Usage: node scripts/capture-screenshots.mjs
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(__dirname, '..');
const workspace = path.resolve(project, '..', '..');
const downloadsDir = path.join(workspace, 'downloads');
const docsShotsDir = path.join(project, 'docs', 'screenshots');
fs.mkdirSync(downloadsDir, { recursive: true });
fs.mkdirSync(docsShotsDir, { recursive: true });

const PORT = Number(process.env.PORT || 4173);
const EXE =
  process.env.CHROMIUM_PATH ||
  '/workspace/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell';
const LIB_PATH = process.env.EXTRA_LIB_PATH || '/workspace/.sysroot/usr/lib/x86_64-linux-gnu';
const FONTS_CONF = process.env.FONTCONFIG_FILE || '/workspace/.tmp/fonts.conf';

const server = spawn(process.execPath, [path.join(__dirname, 'serve-out.mjs')], {
  cwd: project,
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stdout.on('data', (d) => process.stdout.write(`[server] ${d}`));
server.stderr.on('data', (d) => process.stderr.write(`[server:err] ${d}`));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(900);

const consoleErrors = [];
const pageErrors = [];

let browser;
try {
  browser = await chromium.launch({
    executablePath: EXE,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    env: {
      ...process.env,
      LD_LIBRARY_PATH: LIB_PATH,
      ...(fs.existsSync(FONTS_CONF) ? { FONTCONFIG_FILE: FONTS_CONF } : {}),
    },
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  // ---------- 1. landing page ----------
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: path.join(downloadsDir, 'unitproof-preview-1.png') });
  await page.screenshot({ path: path.join(docsShotsDir, '01-landing.png') });
  console.log('shot: landing');

  // ---------- 2. insulated cup sample → review ----------
  await page.getByRole('button', { name: /Review sample/i }).first().click();
  await page.waitForURL('**/review/', { timeout: 20000 });
  await page.waitForSelector('.flag-row', { timeout: 10000 });
  await sleep(300);
  await page.setViewportSize({ width: 1440, height: 1320 });

  // select the C13 flag (mm used as m) and ask for the offline explanation
  await page.locator('.flag-row', { hasText: 'C13' }).first().click();
  await sleep(200);
  await page.getByRole('button', { name: /Explain \(offline\)/i }).click();
  await page.waitForSelector('.assistant-output', { timeout: 10000 });
  await sleep(300);
  await page.screenshot({ path: path.join(downloadsDir, 'unitproof-preview-2.png') });
  await page.screenshot({ path: path.join(docsShotsDir, '02-review-insulated-cup.png') });
  await page.setViewportSize({ width: 1440, height: 1150 });
  const reviewText = await page.locator('body').innerText();
  console.log('review has C13 fix:', reviewText.includes('=C9*C12*C7/(C8/1000)'));
  console.log('review has score 35:', reviewText.includes('35'));

  // JSON download works
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 8000 }),
    page.getByRole('button', { name: /JSON/ }).click(),
  ]);
  console.log('download:', download.suggestedFilename());

  // share link round-trip
  await page.getByRole('button', { name: /Copy share link/i }).click();
  await page.waitForSelector('.share-link-row input', { timeout: 5000 });
  const shareUrl = await page.locator('.share-link-row input').inputValue();
  console.log('share url length:', shareUrl.length);

  // save review locally
  await page.getByRole('button', { name: /Save review/i }).click();
  await sleep(300);

  // ---------- 3. share page ----------
  const sharePage = await context.newPage();
  sharePage.on('pageerror', (err) => pageErrors.push(err.message));
  await sharePage.goto(shareUrl, { waitUntil: 'networkidle' });
  await sharePage.waitForSelector('.flag-row', { timeout: 10000 });
  const shareText = await sharePage.locator('body').innerText();
  console.log('share snapshot has banner:', shareText.includes('Shared snapshot'));
  console.log('share snapshot has C13:', shareText.includes('C13'));
  await sharePage.screenshot({ path: path.join(docsShotsDir, '05-share-snapshot.png') });
  await sharePage.close();

  // ---------- 4. beam sample ----------
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Review sample/i }).nth(1).click();
  await page.waitForURL('**/review/', { timeout: 20000 });
  await page.waitForSelector('.flag-row', { timeout: 10000 });
  await sleep(300);
  await page.locator('.flag-row', { hasText: 'C25' }).first().click();
  await sleep(200);
  await page.screenshot({ path: path.join(docsShotsDir, '03-review-beam-check.png') });
  const beamText = await page.locator('body').innerText();
  console.log('beam has U8:', beamText.includes('U8'), '| has score 65:', beamText.includes('65'));

  // ---------- 5. circuit sample ----------
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Review sample/i }).nth(2).click();
  await page.waitForURL('**/review/', { timeout: 20000 });
  await page.waitForSelector('.flag-row', { timeout: 10000 });
  await sleep(300);
  await page.locator('.flag-row', { hasText: 'C8' }).first().click();
  await sleep(200);
  await page.screenshot({ path: path.join(docsShotsDir, '04-review-circuit-power.png') });
  const circuitText = await page.locator('body').innerText();
  console.log('circuit has U7:', circuitText.includes('U7'), '| has score 25:', circuitText.includes('25'));

  // ---------- 6. saved reviews page ----------
  await page.goto(`http://localhost:${PORT}/reviews/`, { waitUntil: 'networkidle' });
  await sleep(300);
  const reviewsText = await page.locator('body').innerText();
  console.log('saved reviews lists insulated-cup:', reviewsText.includes('insulated-cup.xlsx'));
  await page.screenshot({ path: path.join(docsShotsDir, '06-saved-reviews.png') });

  // ---------- 6b. paste table mode ----------
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: /Paste table/i }).click();
  await page
    .getByLabel('Paste a table')
    .fill('Parameter\tSymbol\tValue\tUnit\tNotes\nAmbient temperature\tT_amb\t-300\t°C\ttypo\n');
  await page.getByRole('button', { name: /Review pasted table/i }).click();
  await page.waitForURL('**/review/', { timeout: 20000 });
  await page.waitForSelector('.flag-row', { timeout: 10000 });
  const pasteText = await page.locator('body').innerText();
  console.log('pasted table review flags U6:', pasteText.includes('U6') && pasteText.includes('absolute zero'));

  // ---------- 7. mobile viewport sanity ----------
  const mobile = await context.newPage();
  await mobile.setViewportSize({ width: 390, height: 844 });
  await mobile.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await mobile.screenshot({ path: path.join(docsShotsDir, '07-mobile-landing.png') });
  await mobile.close();

  console.log('console errors:', consoleErrors.length, consoleErrors.slice(0, 5));
  console.log('page errors:', pageErrors.length, pageErrors.slice(0, 5));
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
