/**
 * 依里程碑走過主要畫面並截圖（手機 390x844 與桌機 1280x800）。
 * 用法：node tools/screenshots.mjs [srcdir]
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.SCREENSHOT_BASE ?? 'http://localhost:4188';
const OUT = join(process.cwd(), 'docs', 'screenshots');
mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844, dsf: 2 },
  { name: 'desktop', width: 1280, height: 800, dsf: 1 },
];

const STEPS = JSON.parse(process.env.SCREENSHOT_STEPS ?? '[]');

async function seed(page) {
  // 造一些學習紀錄，讓畫面有內容
  await page.evaluate(async () => {
    const { db } = await import('/assets/__nonexistent__').catch(() => ({ db: null }));
    void db;
  });
}

async function run() {
  const browser = await chromium.launch();
  for (const viewport of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: viewport.dsf,
      hasTouch: viewport.name === 'mobile',
    });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(String(error)));

    for (const step of STEPS) {
      await page.goto(`${BASE}/#${step.hash}`);
      await page.waitForTimeout(step.wait ?? 600);
      if (step.click) {
        for (const selector of step.click) {
          const locator = page.locator(selector).first();
          if (await locator.count()) {
            await locator.click();
            await page.waitForTimeout(step.afterClickWait ?? 400);
          }
        }
      }
      const file = join(OUT, `${step.name}-${viewport.name}.png`);
      await page.screenshot({ path: file, fullPage: step.fullPage ?? false });
      console.log(`saved ${file}`);
    }

    if (errors.length) {
      console.log(`console errors on ${viewport.name}:\n${errors.join('\n')}`);
    }
    await context.close();
  }
  await browser.close();
}

await run();
