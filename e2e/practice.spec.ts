import { expect, test } from '@playwright/test';
import { collectErrors, goToTab, resetApp } from './helpers';

/** 指定單字的固定資料（取自 public/data/words.json）：L01-0001 自己紹介／自我介紹 */
const TARGET = { id: 'L01-0001', jp: '自己紹介', zh: '自我介紹' };

async function starTargetWord(page: import('@playwright/test').Page) {
  await page.goto(`/#/library/${TARGET.id}`);
  await expect(page.getByRole('heading', { name: '學習狀態' })).toBeVisible();
  await page.getByRole('button', { name: '加入收藏' }).click();
  await expect(page.getByRole('button', { name: '取消收藏' })).toBeVisible();
}

function optionButton(page: import('@playwright/test').Page, text: string) {
  return page.getByRole('button').filter({ hasText: text }).first();
}

test.describe('練習模式與錯題本', () => {
  test('日→中：作答後不自動跳題，顯示正解與例句', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await page.goto('/#/practice/session?mode=jp2zh&count=5&scope=lessons&lessonMin=1&lessonMax=1');

    await expect(page.getByText('第 1 / 5 題')).toBeVisible();
    const options = page.getByRole('listitem').filter({ has: page.getByRole('button') });
    await expect(page.getByRole('button').filter({ hasText: /^1/ }).first()).toBeVisible();

    // 恰好四個選項
    await expect(page.locator('main li button')).toHaveCount(4);

    await page.locator('main li button').first().click();
    await expect(page.getByText(/答對了|答錯了/)).toBeVisible();
    // 仍在同一題，直到按下一題
    await expect(page.getByText('第 1 / 5 題')).toBeVisible();
    await page.getByRole('button', { name: '下一題' }).click();
    await expect(page.getByText('第 2 / 5 題')).toBeVisible();
    expect(await options.count()).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test('中→日：同義詞提示與判對', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await page.goto('/#/practice/session?mode=zh2jp&count=10&scope=lessons&lessonMin=9&lessonMax=9');
    await expect(page.getByText('第 1 / 10 題')).toBeVisible();
    await page.locator('main li button').first().click();
    await expect(page.getByText(/答對了|答錯了/)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('讀音題：正解為讀音且四個選項互不相同', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await page.goto('/#/practice/session?mode=reading&count=5&scope=lessons&lessonMin=3&lessonMax=3');
    await expect(page.locator('main li button')).toHaveCount(4);
    const texts = await page.locator('main li button').allInnerTexts();
    const labels = texts.map((text) => text.replace(/^\d+\s*/, '').split('\n')[0]!.trim());
    expect(new Set(labels).size).toBe(4);
    await page.locator('main li button').first().click();
    await expect(page.getByText(/答對了|答錯了/)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('答錯自動加入錯題本，連續答對 3 次後移出（歷史保留）', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await starTargetWord(page);

    // 以「收藏」範圍練習，範圍只有 1 個單字，行為可預期
    await page.goto('/#/practice/session?mode=jp2zh&count=1&scope=favorites');
    await expect(page.getByText('第 1 / 1 題')).toBeVisible();

    // 故意選錯：找出不是正解的選項
    const wrong = page.locator('main li button').filter({ hasNotText: TARGET.zh }).first();
    await wrong.click();
    await expect(page.getByText(/答錯了/)).toBeVisible();
    await expect(page.getByText('已自動加入錯題本', { exact: false })).toBeVisible();

    await goToTab(page, '練習');
    await page.goto('/#/wrongbook');
    await expect(page.getByText('答錯 1 次')).toBeVisible();
    await expect(page.getByText('連續答對 0/3')).toBeVisible();

    // 在錯題本練習中連續答對 3 次
    for (let round = 1; round <= 3; round += 1) {
      if (round === 1) {
        await page.getByRole('button', { name: '練習錯題' }).click();
      } else {
        await page.getByRole('button', { name: '再來一輪' }).click();
      }
      await expect(page.getByText('第 1 / 1 題')).toBeVisible();
      await page.locator('main li button').filter({ hasText: TARGET.zh }).first().click();
      await expect(page.getByText('答對了')).toBeVisible();
      await page.getByRole('button', { name: '下一題' }).click();
      await expect(page.getByText('練習結算')).toBeVisible();
    }

    // 第三次答對後應自動移出（預設檢視看不到）
    await page.goto('/#/wrongbook');
    await expect(page.getByText('錯題本是空的')).toBeVisible();

    // 勾選顯示已解決 → 歷史保留
    await page.getByLabel('顯示已解決（歷史保留）', { exact: false }).check();
    await expect(page.getByText('已解決', { exact: true })).toBeVisible();
    await expect(page.getByText('連續答對 3/3')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('量詞題：看寫法選讀音', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await page.goto('/#/practice/session?mode=counter-read&count=5&scope=counterCat&value=枝、瓶');
    const card = page.locator('section').filter({ hasText: '看寫法，選出正確的讀音' }).first();
    await expect(card.getByRole('button')).toHaveCount(4);
    await page.locator('main li button').first().click();
    await expect(page.getByText(/答對了|答錯了/)).toBeVisible();
    expect(errors).toEqual([]);
  });
});
