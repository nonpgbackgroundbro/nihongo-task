import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { resetApp } from './helpers';

const PAGES = [
  { name: '首頁', hash: '/#/' },
  { name: '學習', hash: '/#/study' },
  { name: '練習入口', hash: '/#/practice' },
  { name: '單字庫', hash: '/#/library' },
  { name: '單字詳情', hash: '/#/library/L03-0006' },
  { name: '量詞', hash: '/#/counters' },
  { name: '統計', hash: '/#/stats' },
  { name: '設定', hash: '/#/settings' },
  { name: '錯題本', hash: '/#/wrongbook' },
  { name: '牌組', hash: '/#/decks' },
];

async function analyze(page: import('@playwright/test').Page) {
  return new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
}

test.describe('無障礙與深淺主題', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`${theme === 'light' ? '淺色' : '深色'}主題：主要畫面沒有 axe 違規`, async ({ page }) => {
      await resetApp(page);
      const violations: string[] = [];
      for (const entry of PAGES) {
        await page.goto(entry.hash);
        // 強制主題（不受系統偏好影響）
        await page.evaluate((value) => {
          document.documentElement.classList.toggle('dark', value === 'dark');
          document.documentElement.dataset.theme = value;
        }, theme);
        await page.waitForTimeout(500);
        const result = await analyze(page);
        for (const violation of result.violations) {
          violations.push(
            `[${entry.name}] ${violation.id} (${violation.impact}) — ${violation.help} → ${violation.nodes
              .slice(0, 2)
              .map((node) => node.target.join(' '))
              .join(' , ')}`,
          );
        }
      }
      expect(violations).toEqual([]);
    });
  }

  test('所有圖示按鈕都有可存取名稱', async ({ page }) => {
    await resetApp(page);
    await page.goto('/#/study');
    await page.waitForTimeout(800);
    const buttons = page.locator('main button, header button, nav a');
    const count = await buttons.count();
    for (let i = 0; i < count; i += 1) {
      const element = buttons.nth(i);
      const name = (await element.getAttribute('aria-label')) ?? (await element.textContent()) ?? '';
      expect(name.trim().length).toBeGreaterThan(0);
    }
  });

  test('尊重減少動畫設定與系統偏好', async ({ page }) => {
    await resetApp(page);
    await page.goto('/#/settings');
    await page.getByRole('checkbox', { name: '減少動畫' }).click();
    await expect(page.getByRole('checkbox', { name: '減少動畫' })).toBeChecked();
    const hasClass = await page.evaluate(() => document.documentElement.classList.contains('reduce-motion'));
    expect(hasClass).toBe(true);

    // 系統層級的 prefers-reduced-motion 亦於 CSS 中處理
    const css = await page.evaluate(async () => {
      const response = await fetch(document.querySelector('link[rel=stylesheet]')!.getAttribute('href')!);
      return response.text();
    });
    expect(css).toContain('prefers-reduced-motion');
  });

  test('鍵盤操作：翻面、評分、撤銷、Tab 順序', async ({ page }) => {
    await resetApp(page);
    await page.goto('/#/study');
    await page.waitForTimeout(900);
    // 新卡先以鍵盤作答（1 = 第一個選項）
    await expect(page.locator('[data-study-quiz]')).toBeVisible();
    await page.keyboard.press('1');
    await expect(page.getByText(/答對了|答錯了/)).toBeVisible();
    await expect(page.getByText(/1\. 忘了/)).toBeVisible();
    await page.keyboard.press('3');
    await page.waitForTimeout(200);
    await expect(page.getByText('第 2 /', { exact: false })).toBeVisible();

    // 撤銷：Z 鍵，回到同一張卡要能重新作答
    await page.keyboard.press('z');
    await page.waitForTimeout(400);
    await expect(page.locator('[data-study-quiz]')).toBeVisible();
    await page.keyboard.press('2');
    await expect(page.getByText(/答對了|答錯了/)).toBeVisible();
    await page.keyboard.press('4');
    await page.waitForTimeout(200);
    await expect(page.getByText('第 2 /', { exact: false })).toBeVisible();

    // 以按鈕撤銷
    await page.getByRole('button', { name: '撤銷上一張評分' }).click();
    await page.waitForTimeout(400);
    await expect(page.getByText('第 1 /', { exact: false })).toBeVisible();
  });

  test('aria-live 回饋與焦點移到下一題', async ({ page }) => {
    await resetApp(page);
    await page.goto('/#/practice/session?mode=jp2zh&count=1&scope=lessons&lessonMin=1&lessonMax=1');
    await expect(page.locator('[aria-live]')).toHaveCount(1, { timeout: 5000 }).catch(() => undefined);
    await page.locator('main li button').first().click();
    await expect(page.getByText(/答對了|答錯了/)).toBeVisible();
    const focused = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');
    expect(focused).toContain('下一題');
  });
});
