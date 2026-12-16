import { expect, test, type Page } from '@playwright/test';

/** 測試輔助：清空 IndexedDB、略過引導、監聽 console 錯誤。 */

export async function resetApp(page: Page, options: { skipOnboarding?: boolean } = {}) {
  await page.goto('/');
  await page.evaluate(async () => {
    const databases = (await indexedDB.databases?.()) ?? [];
    await Promise.all(
      databases.map(
        (info) =>
          new Promise<void>((resolve) => {
            if (!info.name) return resolve();
            const request = indexedDB.deleteDatabase(info.name);
            request.onsuccess = () => resolve();
            request.onerror = () => resolve();
            request.onblocked = () => resolve();
          }),
      ),
    );
    localStorage.clear();
  });
  await page.reload();
  await expect(page.locator('header h1')).toBeVisible();
  if (options.skipOnboarding !== false) {
    const skip = page.getByRole('button', { name: '略過引導' });
    if (await skip.count()) await skip.click();
  }
  await page.waitForTimeout(200);
}

export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  return errors;
}

export async function dismissOnboarding(page: Page) {
  const skip = page.getByRole('button', { name: '略過引導' });
  if (await skip.count()) {
    await skip.click();
    await page.waitForTimeout(200);
  }
}

/**
 * 顯示目前複習卡的答案。
 * 新卡與忘記過的卡會先出 4 選 1（測試一律選第一個選項），其餘卡片直接翻面。
 */
export async function revealStudyCard(page: Page) {
  const option = page.locator('[data-study-quiz] [data-option]').first();
  if (await option.count()) {
    await option.click();
    await page.waitForTimeout(80);
    return;
  }
  const reveal = page.getByRole('button', { name: '顯示答案' });
  if (await reveal.count()) {
    await reveal.click();
    await page.waitForTimeout(60);
  }
}

/** 完成一輪閃卡（全部按「記得」）。回傳評分次數。 */
export async function completeStudyRound(page: Page, maxGradings = 40): Promise<number> {
  await page.goto('/#/study');
  await expect(page.getByText('本輪最多', { exact: false })).toBeVisible();
  let gradings = 0;
  for (let i = 0; i < maxGradings; i += 1) {
    if (await page.getByText('這一輪完成').count()) break;
    await revealStudyCard(page);
    const good = page.getByRole('button', { name: /^3\. 記得/ });
    if (!(await good.count())) break;
    await good.click();
    gradings += 1;
    await page.waitForTimeout(60);
  }
  return gradings;
}

export async function goToTab(page: Page, name: string) {
  const link = page.getByRole('navigation', { name: '主要分頁' }).getByRole('link', { name });
  await link.click();
  await expect(link).toHaveAttribute('aria-current', 'page');
  await page.waitForTimeout(120);
}
