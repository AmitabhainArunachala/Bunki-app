/* global document, process */
// One browser for pictures and checks. Uses the repository's own Playwright; set CHROMIUM to use another Chromium.
import { pathToFileURL } from 'node:url';

export async function openBrowser() {
  let playwright;
  try {
    playwright = await import(process.env.PLAYWRIGHT ?? 'playwright-core');
  } catch {
    throw new Error('Playwright is missing. Run "npm ci" at the repository root, then "npx playwright install chromium".');
  }
  const { chromium } = playwright.default ?? playwright;
  const args = ['--allow-file-access-from-files', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  if (process.env.CHROMIUM) args.push('--no-sandbox', '--no-zygote');
  try {
    return await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args });
  } catch (error) {
    throw new Error(`No browser to draw with. Run "npx playwright install chromium", or set CHROMIUM=/path/to/chromium. (${error.message.split('\n')[0]})`, { cause: error });
  }
}

export async function openCard(browser, path, { scale = 2, calm = true, width = 390, before } = {}) {
  const page = await browser.newPage({
    viewport: { width, height: 844 },
    deviceScaleFactor: scale,
    reducedMotion: calm ? 'reduce' : 'no-preference',
  });
  const errors = [];
  const outside = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('request', (r) => /^https?:/u.test(r.url()) && outside.push(r.url()));
  if (before) await page.addInitScript(before);
  await page.goto(pathToFileURL(path).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(calm ? 300 : 1200);
  return { page, errors, outside };
}

/** The whole page as pieces no taller than a graphics chip can hold. One tall picture silently repeats itself past 8,192 px. */
export async function pieces(page, { step = 2000, type = 'png' } = {}) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const list = [];
  for (let y = 0; y < height; y += step) {
    const h = Math.min(step, height - y);
    const shot = await page.screenshot({ fullPage: true, type, clip: { x: 0, y, width: page.viewportSize().width, height: h } });
    list.push({ y, h, src: `data:image/${type};base64,${shot.toString('base64')}` });
  }
  return { height, list };
}
