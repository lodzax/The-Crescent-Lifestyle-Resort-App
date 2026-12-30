// Shared helpers for the training-guide screenshot steps. capture.sh sets the environment:
//   CAPTURE_BASE   address of the throwaway server, e.g. http://127.0.0.1:8099
//   CAPTURE_CREDS  file with ADMIN_EMAIL, ADMIN_PASSWORD and (after 01-seed) STAFF_PASSWORD
//   CAPTURE_SHOTS  folder the raw screenshots are written to
//   CAPTURE_CHROME optional path to a Chromium or Chrome binary
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright-core');

function setting(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: run the steps through capture.sh`);
  return value;
}

const BASE = process.env.CAPTURE_BASE || 'http://127.0.0.1:8099';

function creds() {
  const env = fs.readFileSync(setting('CAPTURE_CREDS'), 'utf8');
  return Object.fromEntries(env.trim().split('\n').map(l => l.split(/=(.*)/s).slice(0, 2)));
}

// Playwright's own Chromium if it is installed, else any Playwright Chromium in the cache, else one on the PATH
function chromePath() {
  if (process.env.CAPTURE_CHROME) return process.env.CAPTURE_CHROME;
  const own = chromium.executablePath();
  if (own && fs.existsSync(own)) return own;
  const cache = path.join(os.homedir(), '.cache', 'ms-playwright');
  const cached = fs.existsSync(cache) ? fs.readdirSync(cache).filter(d => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]))
    .map(d => path.join(cache, d, 'chrome-linux64', 'chrome')).find(f => fs.existsSync(f)) : undefined;
  if (cached) return cached;
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
      if (fs.existsSync(path.join(dir, name))) return path.join(dir, name);
    }
  }
  throw new Error('No Chromium found: run "npx playwright-core install chromium" in this folder, or set CAPTURE_CHROME');
}

async function launch() {
  return chromium.launch({ executablePath: chromePath(), headless: true });
}

async function newPage(browser, opts = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, ...opts });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  return page;
}

async function login(page, email, password) {
  await page.goto(BASE + '/');
  await page.getByPlaceholder('name@crescent.com').first().fill(email);
  await page.locator('input[type="password"]').first().fill(password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.locator('aside').waitFor();
  await page.waitForTimeout(800);
}

async function logout(page) {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByPlaceholder('name@crescent.com').waitFor();
}

// Opens a page from the left-hand menu by its exact label
async function tab(page, label) {
  await page.locator('aside').getByRole('button', { name: label, exact: true }).click();
  await page.waitForTimeout(700);
}

// Saves <name>.png. Options: locator (one element), full (the whole page, up to 1500 px tall),
// clip (a region), wait (ms before the capture), keepMouse (leave the pointer where it is)
async function shot(page, name, opts = {}) {
  const dir = setting('CAPTURE_SHOTS');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name + '.png');
  // Park the pointer on the menu's logo so no button shows a hover highlight
  if (!opts.keepMouse) await page.mouse.move(120, 40);
  await page.waitForTimeout(opts.wait ?? 400);
  if (opts.locator) await opts.locator.screenshot({ path: file });
  else if (opts.full) {
    // A taller window instead of a full-page capture, so the sticky menu and header draw correctly
    const height = Math.min(1500, await page.evaluate(() => document.documentElement.scrollHeight));
    await page.setViewportSize({ width: 1280, height: Math.max(800, height) });
    await page.waitForTimeout(400);
    await page.screenshot({ path: file });
    await page.setViewportSize({ width: 1280, height: 800 });
  } else await page.screenshot({ path: file, clip: opts.clip });
  console.log('  shot', name);
  return file;
}

// Outlines what the trainee should look at or press; unmark() removes every outline
async function mark(locator) {
  await locator.first().evaluate(el => {
    el.setAttribute('data-train-mark', '1');
    el.style.outline = '3px solid #e11d48';
    el.style.outlineOffset = '3px';
    el.style.borderRadius = el.style.borderRadius || '6px';
  });
}

async function unmark(page) {
  await page.evaluate(() => document.querySelectorAll('[data-train-mark]').forEach(el => {
    el.removeAttribute('data-train-mark');
    el.style.outline = '';
    el.style.outlineOffset = '';
  }));
}

// Runs one step's body with a fresh browser, and exits non-zero with a short message if it fails
function step(name, body) {
  (async () => {
    const browser = await launch();
    try {
      const page = await newPage(browser);
      page.on('dialog', d => d.accept());
      await body(page, creds());
    } finally {
      await browser.close();
    }
    console.log(`${name} done`);
  })().catch(e => { console.error(`${name} FAILED:`, (e.message || String(e)).split('\n').filter(l => l.trim()).slice(0, 6).join('\n') || e.stack); if (process.env.CAPTURE_DEBUG) console.error(e); process.exit(1); });
}

module.exports = { BASE, creds, launch, newPage, login, logout, tab, shot, mark, unmark, step };
