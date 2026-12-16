/**
 * 依里程碑走過主要畫面並截圖（手機 390x844 與桌機 1280x800）。
 * 用法：SCREENSHOT_STEPS='[...]' SEED_DEMO=1 node tools/screenshots.mjs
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
const SEED = process.env.SEED_DEMO === '1';
const SEED_LEVEL = process.env.SEED_MODE ?? 'full';

async function clearStorage(page) {
  await page.evaluate(async () => {
    for (const info of (await indexedDB.databases?.()) ?? []) {
      if (info.name) {
        await new Promise((resolve) => {
          const request = indexedDB.deleteDatabase(info.name);
          request.onsuccess = request.onerror = request.onblocked = () => resolve();
        });
      }
    }
    localStorage.clear();
  });
}

/** 造出有內容的示範狀態（複習紀錄、錯題、收藏、牌組）。 */
async function seedDemo(page) {
  await page.goto(`${BASE}/#/`);
  await page.waitForTimeout(500);
  await clearStorage(page);
  await page.reload();
  await page.waitForTimeout(900);
  const skip = page.getByRole('button', { name: '略過引導' });
  if (await skip.count()) await skip.click();
  await page.waitForTimeout(200);

  // 完成三輪閃卡，穿插答錯以產生頑固字與錯題
  const rounds = SEED_LEVEL === 'light' ? 1 : 3;
  for (let round = 0; round < rounds; round += 1) {
    await page.goto(`${BASE}/#/study`);
    await page.waitForTimeout(600);
    for (let i = 0; i < (SEED_LEVEL === 'light' ? 3 : 30); i += 1) {
      if (await page.getByText('這一輪完成').count()) break;
      const option = page.locator('[data-study-quiz] [data-option]').first();
      if (await option.count()) {
        await option.click();
        await page.waitForTimeout(50);
      } else {
        const reveal = page.getByRole('button', { name: '顯示答案' });
        if (await reveal.count()) {
          await reveal.click();
          await page.waitForTimeout(50);
        }
      }
      const pattern = i % 6 === 0 ? /^1\. 忘了/ : i % 4 === 0 ? /^2\. 困難/ : /^3\. 記得/;
      const button = page.getByRole('button', { name: pattern });
      if (!(await button.count())) break;
      await button.click();
      await page.waitForTimeout(50);
    }
    await page.waitForTimeout(500);
  }

  if (SEED_LEVEL === 'light') {
    await page.goto(`${BASE}/#/`);
    await page.waitForTimeout(500);
    return;
  }

  // 練習 20 題，刻意錯一些以產生錯題本與弱點分析
  await page.goto(`${BASE}/#/practice/session?mode=jp2zh&count=20&scope=lessons&lessonMin=1&lessonMax=4`);
  await page.waitForTimeout(700);
  for (let i = 0; i < 20; i += 1) {
    const options = page.locator('main li button');
    if (!(await options.count())) break;
    await options.nth(i % 3 === 0 ? 1 : 0).click();
    await page.waitForTimeout(80);
    const next = page.getByRole('button', { name: '下一題' });
    if (await next.count()) await next.click();
    await page.waitForTimeout(50);
    if (await page.getByText('練習結算').count()) break;
  }

  // 收藏一個單字
  await page.goto(`${BASE}/#/library/L15-0009`);
  await page.waitForTimeout(700);
  const star = page.getByRole('button', { name: '加入收藏' });
  if (await star.count()) await star.click();
  await page.waitForTimeout(300);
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

    if (SEED) await seedDemo(page);

    for (const step of STEPS) {
      await page.goto(`${BASE}/#${step.hash}`);
      await page.waitForTimeout(step.wait ?? 600);
      if (step.scroll) {
        await page.evaluate((y) => window.scrollTo(0, y), step.scroll);
        await page.waitForTimeout(400);
      }
      if (step.click) {
        for (const selector of step.click) {
          const locator = page.locator(selector).first();
          if (await locator.count()) {
            await locator.click();
            await page.waitForTimeout(step.afterClickWait ?? 400);
          }
        }
      }
      if (step.updateBanner) {
        await page.evaluate(() => window.dispatchEvent(new Event('nt:update-ready')));
        await page.waitForTimeout(250);
      }
      if (step.dark) {
        await page.evaluate(() => {
          document.documentElement.classList.add('dark');
          document.documentElement.dataset.theme = 'dark';
          document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#10151f');
        });
        await page.waitForTimeout(300);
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
