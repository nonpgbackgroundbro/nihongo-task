import { expect, test } from '@playwright/test';
import { collectErrors, resetApp } from './helpers';

test.describe('備份：匯出 → 清除 → 匯入', () => {
  test('匯出後清除資料，再匯入可完整還原', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);

    // 產生一些進度
    await page.goto('/#/study');
    await page.waitForTimeout(900);
    for (let i = 0; i < 6; i += 1) {
      const reveal = page.getByRole('button', { name: '顯示答案' });
      if (await reveal.count()) await reveal.click();
      const good = page.getByRole('button', { name: /^3\. 記得/ });
      if (!(await good.count())) break;
      await good.click();
      await page.waitForTimeout(70);
    }
    await page.goto('/#/library/L01-0001');
    await page.getByRole('button', { name: '加入收藏' }).click();

    // 匯出
    await page.goto('/#/settings');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '匯出備份（JSON）' }).click(),
    ]);
    const backupPath = await download.path();
    expect(backupPath).toBeTruthy();

    // 清除
    await page.getByRole('button', { name: '清除全部資料' }).click();
    await page.getByRole('button', { name: '確定清除' }).click();
    await expect(page.getByText('已清除全部資料。')).toBeVisible();
    await page.goto('/#/');
    await expect(page.getByRole('img', { name: /今日進度 0 項/ })).toBeVisible();

    // 匯入
    await page.goto('/#/settings');
    await page.setInputFiles('input[type=file]', backupPath!);
    await expect(page.getByRole('heading', { name: '匯入備份' })).toBeVisible();
    await expect(page.getByText('預覽筆數')).toBeVisible();
    await page.getByRole('button', { name: '確認覆蓋' }).click();
    await expect(page.getByText('匯入完成，資料已還原。')).toBeVisible();

    // 還原後進度回來
    await page.goto('/#/');
    const progress = await page.getByRole('img', { name: /今日進度/ }).getAttribute('aria-label');
    const done = Number(progress?.match(/今日進度 (\d+) 項/)?.[1] ?? '0');
    expect(done).toBeGreaterThanOrEqual(6);
    await page.goto('/#/library/L01-0001');
    await expect(page.getByRole('button', { name: '取消收藏' })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('匯入損壞的檔案會被拒絕且不影響現有資料', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await page.goto('/#/study');
    await page.waitForTimeout(900);
    const reveal = page.getByRole('button', { name: '顯示答案' });
    if (await reveal.count()) await reveal.click();
    await page.getByRole('button', { name: /^3\. 記得/ }).click();
    await page.waitForTimeout(200);

    await page.goto('/#/settings');
    await page.setInputFiles('input[type=file]', {
      name: 'broken.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"app":"nihongo-task","cards":[{"bad":true}]}'),
    });
    await expect(page.getByText('驗證未通過')).toBeVisible();
    await expect(page.getByRole('button', { name: '確認覆蓋' })).toBeDisabled();
    await page.getByRole('button', { name: '取消' }).click();

    // 原本的進度還在
    await page.goto('/#/');
    const progress = await page.getByRole('img', { name: /今日進度/ }).getAttribute('aria-label');
    expect(progress).not.toContain('今日進度 0 項');
    expect(errors).toEqual([]);
  });
});
