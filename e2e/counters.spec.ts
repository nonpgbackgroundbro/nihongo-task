import { expect, test } from '@playwright/test';
import { collectErrors, goToTab, resetApp } from './helpers';

test.describe('量詞、收藏與自訂牌組', () => {
  test('量詞速查表：16 類、易錯標記與朗讀', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await page.goto('/#/counters');
    await expect(page.getByText('類別（共 16 類）')).toBeVisible();
    const select = page.getByRole('combobox').first();
    const options = await select.locator('option').allInnerTexts();
    expect(options).toHaveLength(16); // 16 個量詞類別
    // 「個（～個）」的「一」是促音易錯
    await select.selectOption('個（～個）');
    await expect(page.getByText('易錯').first()).toBeVisible();
    await page.getByRole('button', { name: /朗讀 一個/ }).click();
    expect(errors).toEqual([]);
  });

  test('量詞三種題型都可以出題', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    for (const [index, label] of [
      [0, '看寫法選讀音'],
      [1, '看讀音選寫法'],
      [2, '聽音選數字'],
    ] as const) {
      await page.goto('/#/counters');
      await page.getByRole('tab', { name: '測驗' }).click();
      await page.getByRole('button', { name: label, exact: false }).click();
      await expect(page.getByText('第 1 / 10 題')).toBeVisible();
      await expect(page.locator('main li button')).toHaveCount(4);
      expect(index).toBeGreaterThanOrEqual(0);
    }
    expect(errors).toEqual([]);
  });

  test('把量詞加入每日複習後，新卡佇列出現量詞卡', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await page.goto('/#/counters');
    await page.getByRole('tab', { name: '測驗' }).click();
    const counterToggle = page.getByLabel('把量詞加入每日複習（每日上限 5 張）');
    await counterToggle.click();
    await expect(counterToggle).toBeChecked();
    await page.goto('/#/study');
    await page.waitForTimeout(800);
    // 前 10 張新卡中應包含量詞讀音卡
    let sawCounter = false;
    for (let i = 0; i < 10; i += 1) {
      const badge = page.getByText('量詞讀音');
      if (await badge.count()) {
        sawCounter = true;
        break;
      }
      const reveal = page.getByRole('button', { name: '顯示答案' });
      if (await reveal.count()) await reveal.click();
      const good = page.getByRole('button', { name: /^3\. 記得/ });
      if (!(await good.count())) break;
      await good.click();
      await page.waitForTimeout(80);
    }
    expect(sawCounter).toBe(true);
    expect(errors).toEqual([]);
  });

  test('收藏與自訂牌組：多選加入、改名、練習、刪除', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);

    // 從單字庫多選加入牌組
    await goToTab(page, '單字庫');
    await page.getByRole('button', { name: '多選加入牌組' }).click();
    await page.getByLabel('選取 自己紹介').check();
    await page.getByLabel('選取 初めまして').check();
    await expect(page.getByText('已選 2 筆')).toBeVisible();
    await page.getByRole('button', { name: '加入牌組' }).click();
    await page.getByLabel('牌組名稱').fill('第一課問候');
    await page.getByRole('button', { name: '建立' }).click();
    await page.getByRole('button', { name: '關閉' }).click();
    await page.getByRole('button', { name: '結束選取' }).click();

    // 收藏（單字詳情）
    await page.goto('/#/library/L01-0001');
    await page.getByRole('button', { name: '加入收藏' }).click();
    await expect(page.getByRole('button', { name: '取消收藏' })).toBeVisible();

    // 牌組頁：改名與練習
    await page.goto('/#/decks');
    await expect(page.getByText('第一課問候')).toBeVisible();
    await page.getByRole('button', { name: '改名' }).click();
    const rename = page.getByLabel('牌組新名稱');
    await rename.fill('問候語');
    await page.getByRole('button', { name: '儲存' }).click();
    await expect(page.getByText('問候語')).toBeVisible();

    await page.getByRole('button', { name: '練習', exact: true }).click();
    await expect(page.getByText('第 1 / 2 題')).toBeVisible();
    await expect(page.locator('main li button')).toHaveCount(4);

    // 刪除牌組（確認對話框）
    page.on('dialog', (dialog) => void dialog.accept());
    await page.goto('/#/decks');
    await page.getByRole('button', { name: '刪除' }).click();
    await expect(page.getByText('還沒有牌組')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('收藏可作為練習範圍', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await page.goto('/#/library/L01-0001');
    await page.getByRole('button', { name: '加入收藏' }).click();
    await page.goto('/#/practice');
    await page.getByRole('radio').nth(3).check();
    await page.getByRole('button', { name: '開始練習' }).click();
    await expect(page.getByText('第 1 / 1 題')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
