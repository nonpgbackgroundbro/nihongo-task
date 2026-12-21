import { expect, test } from '@playwright/test';
import { resetApp } from './helpers';

const ROUTES = [
  '/#/',
  '/#/study',
  '/#/practice',
  '/#/library',
  '/#/library/L02-0003',
  '/#/counters',
  '/#/stats',
  '/#/settings',
  '/#/wrongbook',
  '/#/decks',
  '/#/practice/session?mode=jp2zh&count=3&scope=lessons&lessonMin=1&lessonMax=1',
  '/#/practice/session?mode=zh2jp&count=3&scope=lessons&lessonMin=1&lessonMax=1',
  '/#/practice/session?mode=reading&count=3&scope=lessons&lessonMin=2&lessonMax=2',
  '/#/practice/session?mode=listen&count=3&scope=lessons&lessonMin=2&lessonMax=2',
  '/#/practice/session?mode=dictation&count=3&scope=lessons&lessonMin=2&lessonMax=2',
  '/#/practice/session?mode=counter-read&count=3&scope=counterCat&value=個（～個）',
  '/#/practice/session?mode=counter-form&count=3&scope=counterCat&value=本',
  '/#/practice/session?mode=counter-listen-num&count=3&scope=counterCat&value=杯',
];

test.describe('全面煙霧測試：所有路由沒有 console error 或未處理的 rejection', () => {
  test('走過所有主要畫面', async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`console: ${message.text()}`);
      if (message.type() === 'warning' && /React|validateDOMNesting|uncontrolled/.test(message.text())) {
        problems.push(`react-warning: ${message.text()}`);
      }
    });
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    await page.addInitScript(() => {
      window.addEventListener('unhandledrejection', (event) => {
        // 由頁面自行回報，測試端再斷言為空
        console.error('unhandledrejection: ' + String(event.reason));
      });
    });

    await resetApp(page);
    // 上方標題列不重複提供「量詞」入口；量詞仍在單字庫分頁與練習中
    await expect(page.locator('header').getByRole('link', { name: '量詞' })).toHaveCount(0);
    for (const route of ROUTES) {
      const [pathname, search] = route.replace(/^#/, '').split('?');
      await page.evaluate(
        ([nextPath, nextSearch]) => {
          const hash = nextSearch ? `#${nextPath}?${nextSearch}` : `#${nextPath}`;
          if (window.location.hash === hash) window.location.reload();
          else window.location.hash = hash;
        },
        [pathname, search ?? ''],
      );
      await page.waitForTimeout(route.includes('session') ? 700 : 350);
      await expect(page.locator('header h1')).toBeVisible();
      await expect(page.locator('main')).not.toBeEmpty();
    }

    expect(problems).toEqual([]);
  });

  test('未知路由不會白畫面', async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    await resetApp(page);
    await page.goto('/#/this-route-does-not-exist');
    await expect(page.getByRole('img', { name: /今日進度/ })).toBeVisible();
    expect(problems).toEqual([]);
  });

  test.describe('沒有 Service Worker 時的載入失敗', () => {
    test.use({ serviceWorkers: 'block' });

    test('資料載入失敗時顯示可重試的錯誤畫面', async ({ page }) => {
      await resetApp(page);
      await page.route('**/data/words.json', (route) => route.abort());
      await page.reload();
      await expect(page.getByRole('heading', { name: '載入失敗' })).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole('button', { name: '重新載入' })).toBeVisible();
      await page.unroute('**/data/words.json');
    });
  });
});
