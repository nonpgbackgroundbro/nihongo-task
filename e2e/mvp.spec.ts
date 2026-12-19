import { expect, test } from '@playwright/test';
import { collectErrors, completeStudyRound, goToTab, resetApp, revealStudyCard } from './helpers';

test.describe('MVP 關卡：開啟 → 複習 → 重新整理 → 進度還在', () => {
  test('首次使用完成一輪閃卡，重新整理後進度仍在', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page, { skipOnboarding: false });

    // 三步引導
    await expect(page.getByRole('heading', { name: '歡迎使用 Nihongo Task' })).toBeVisible();
    await page.getByRole('button', { name: '下一步' }).click();
    await expect(page.getByRole('heading', { name: '設定每日份量與範圍' })).toBeVisible();
    await page.getByRole('button', { name: '下一步' }).click();
    await expect(page.getByRole('heading', { name: '開始第一輪' })).toBeVisible();
    await page.getByRole('button', { name: '開始第一輪' }).click();

    // 進入閃卡
    await expect(page.getByText('本輪最多', { exact: false })).toBeVisible();
    await expect(page.getByText('新卡').first()).toBeVisible();

    // 正面日文大字，翻面後顯示中文
    await revealStudyCard(page);
    // 新卡順序會洗牌，第一張不一定是名詞；只要顯示詞性即可
    await expect(
      page.getByText(/^(名詞|動詞|イ形容詞|ナ形容詞|副詞|代名詞|接尾詞|感動詞|連語|接頭詞|連體詞|助詞|接續詞|慣用語|助動詞)$/).first(),
    ).toBeVisible();

    const gradings = await completeStudyRound(page);
    expect(gradings).toBeGreaterThan(0);

    await expect(page.getByText('這一輪完成')).toBeVisible();
    // 新卡都有作答，結算顯示真正的答題正確率（不是自評）
    await expect(page.getByText(/答題正確率 \d+%/)).toBeVisible();
    const summaryText = await page.getByText(/共 \d+ 張/).first().textContent();
    const reviewed = Number(summaryText?.match(/共 (\d+) 張/)?.[1] ?? '0');
    expect(reviewed).toBe(gradings);

    // 回首頁：今日進度與新卡額度正確反映
    await goToTab(page, '首頁');
    await expect(page.getByRole('img', { name: /今日進度/ })).toBeVisible();
    const progressLabel = await page.getByRole('img', { name: /今日進度/ }).getAttribute('aria-label');
    expect(progressLabel).toContain(String(gradings));
    // 新字額度用滿 10、其餘排回佇列的評分計入複習額度
    await expect(page.getByRole('progressbar', { name: '新字額度' })).toHaveAttribute('aria-valuenow', '10');
    await expect(page.getByRole('progressbar', { name: '複習額度' })).toHaveAttribute('aria-valuenow', String(gradings - 10));

    // 重新整理後進度還在
    await page.reload();
    await expect(page.getByRole('img', { name: /今日進度/ })).toBeVisible();
    const afterReload = await page.getByRole('img', { name: /今日進度/ }).getAttribute('aria-label');
    expect(afterReload).toBe(progressLabel);
    await expect(page.getByRole('progressbar', { name: '新字額度' })).toHaveAttribute('aria-valuenow', '10');
    await expect(page.getByRole('progressbar', { name: '複習額度' })).toHaveAttribute('aria-valuenow', String(gradings - 10));

    expect(errors).toEqual([]);
  });

  test('每日新字額度用完後仍可手動加學 5 個新字', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await completeStudyRound(page);
    await page.goto('/#/');
    await expect(page.getByText('今天完成了', { exact: false })).toBeVisible();

    const more = page.getByRole('button', { name: /^再學 \d+ 個新字$/ });
    await expect(more).toBeEnabled();
    await more.click();

    await expect(page).toHaveURL(/#\/study/);
    await expect(page.getByText('第 1 / 5 張', { exact: false })).toBeVisible();

    // 把加學的 5 張評分完，回首頁會標示手動加學的額度
    await completeStudyRound(page);
    await page.goto('/#/');
    await expect(page.getByText('手動加學 5', { exact: false })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('可從卡片直接加入錯題本，並以 Z 鍵撤銷評分', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await page.goto('/#/study');
    await page.waitForTimeout(800);
    await expect(page.getByText('本輪最多', { exact: false })).toBeVisible();

    await page.getByRole('button', { name: '加入錯題本' }).click();
    await expect(page.getByRole('button', { name: '已在錯題本' })).toBeDisabled();
    await page.goto('/#/wrongbook');
    await expect(page.getByText('錯題本是空的')).toHaveCount(0);
    await expect(page.getByText('答錯 0 次')).toBeVisible();

    await page.goto('/#/study');
    await page.waitForTimeout(700);
    await revealStudyCard(page);
    await page.getByRole('button', { name: /^3\. 記得/ }).click();
    await page.waitForTimeout(250);
    await expect(page.getByText('第 2 /', { exact: false })).toBeVisible();
    await page.keyboard.press('z');
    await page.waitForTimeout(350);
    await expect(page.getByText('第 1 /', { exact: false })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('單字庫可搜尋並開啟詳情', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await goToTab(page, '單字庫');
    await page.getByLabel('搜尋單字').fill('taberu');
    await expect(page.getByText('共 1 筆符合')).toBeVisible();
    const row = page.locator('main a[href^="#/library/"]').first();
    await expect(row).toBeVisible();
    await row.click();
    await expect(page.getByRole('heading', { name: '學習狀態' })).toBeVisible();
    await expect(page.getByText('第 3 課').first()).toBeVisible();
    await expect(page.getByText('動詞').first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('離線模式下可開啟並完成閃卡', async ({ page, context }) => {
    const errors = collectErrors(page);
    await resetApp(page);

    // 先上線一次，讓 Service Worker 預快取完成
    await goToTab(page, '學習');
    await page.waitForTimeout(300);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await expect(page.getByText('本輪最多', { exact: false })).toBeVisible();

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('header h1')).toBeVisible({ timeout: 20_000 });

    const gradings = await completeStudyRound(page);
    expect(gradings).toBeGreaterThan(0);
    await expect(page.getByText('這一輪完成')).toBeVisible();
    await context.setOffline(false);
    expect(errors.filter((message) => !message.includes('ERR_INTERNET_DISCONNECTED'))).toEqual([]);
  });

  test('手機寬度：底部分頁與安全區', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await resetApp(page);
    const nav = page.getByRole('navigation', { name: '主要分頁' });
    await expect(nav).toBeVisible();
    for (const label of ['首頁', '學習', '練習', '單字庫', '統計']) {
      await expect(nav.getByRole('link', { name: label })).toBeVisible();
    }
    const box = await nav.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(390);
  });
});
