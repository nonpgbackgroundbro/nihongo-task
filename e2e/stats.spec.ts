import { expect, test, type Page } from '@playwright/test';
import { collectErrors, goToTab, resetApp } from './helpers';

/** 直接寫入 reviewLog 以模擬多日學習紀錄（用於驗證連續天數與補救）。 */
async function seedReviews(
  page: Page,
  days: { day: string; count: number }[],
): Promise<void> {
  await page.evaluate(async (input) => {
    const openDb = () =>
      new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('nihongo-task');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const database = await openDb();
    if (!database.objectStoreNames.contains('reviewLog')) return;
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction('reviewLog', 'readwrite');
      const store = tx.objectStore('reviewLog');
      let index = 0;
      for (const entry of input) {
        for (let i = 0; i < entry.count; i += 1) {
          store.add({
            cardKey: `word:L01-0001:jp2zh`,
            itemType: 'word',
            itemId: 'L01-0001',
            direction: 'jp2zh',
            grade: 3,
            reviewedAt: new Date(`${entry.day}T12:00:00`).getTime(),
            studyDay: entry.day,
            wasNew: false,
            before: {
              key: 'word:L01-0001:jp2zh',
              itemType: 'word',
              itemId: 'L01-0001',
              direction: 'jp2zh',
              dueAt: 0,
              lastReviewAt: null,
              stability: 1,
              difficulty: 5,
              scheduledDays: 1,
              learningStep: 0,
              state: 'review',
              reps: 1,
              lapses: 0,
            },
            revlog: {},
            undone: false,
          });
          index += 1;
        }
      }
      void index;
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }, days);
}

function offsetDay(daysAgo: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

test.describe('統計頁、熟練度地圖、連續天數與補救', () => {
  test('熟練度地圖可點擊跳到單字庫該課', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await page.goto('/#/stats');
    await expect(page.getByRole('heading', { name: '熟練度地圖（18 課）' })).toBeVisible();
    // 18 課都有文字摘要
    await expect(page.getByRole('link', { name: '第 18 課' })).toBeVisible();
    await page.getByRole('link', { name: '第 3 課' }).click();
    await expect(page.getByRole('combobox').first()).toHaveValue('3');
    expect(errors).toEqual([]);
  });

  test('連續天數與補救：連續 8 天中缺席 1 天會自動補救', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);

    // 前 7 個連續有效日（賺到 1 次補救）→ 缺席一天（自動補救）→ 再連續 2 天
    const days: { day: string; count: number }[] = [];
    for (let ago = 9; ago >= 3; ago -= 1) days.push({ day: offsetDay(ago), count: 5 });
    for (let ago = 1; ago >= 0; ago -= 1) days.push({ day: offsetDay(ago), count: 5 });
    await seedReviews(page, days);
    await page.reload();
    await page.waitForTimeout(600);

    await goToTab(page, '統計');
    await expect(page.getByText('目前 🔥 9 天・最長 9 天')).toBeVisible();
    await expect(page.getByText('補救餘額 0 次（累計獲得 1 次）')).toBeVisible();
    await expect(page.getByText('已自動補救：', { exact: false })).toBeVisible();

    // 首頁同步顯示
    await goToTab(page, '首頁');
    await expect(page.getByText('🔥 9')).toBeVisible();
    await expect(page.getByText('天連續')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('有效學習日門檻：未達 5 項的日子不算', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await seedReviews(page, [
      { day: offsetDay(2), count: 5 },
      { day: offsetDay(1), count: 4 }, // 未達門檻
      { day: offsetDay(0), count: 5 },
    ]);
    await page.reload();
    await page.waitForTimeout(600);
    await goToTab(page, '統計');
    // 昨天未達門檻 → 連續中斷，只剩今天 1 天
    await expect(page.getByText('目前 🔥 1 天・最長 1 天')).toBeVisible();
    await expect(page.getByText('最近一次中斷：', { exact: false })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('統計頁在沒有練習紀錄時顯示空狀態', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await page.goto('/#/stats');
    await expect(page.getByText('還沒有足夠的練習紀錄')).toBeVisible();
    await expect(page.getByText('還沒有答錯紀錄。')).toBeVisible();
    await expect(page.getByText('目前沒有頑固字。繼續保持！')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('學習一輪後統計數字增加', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await page.goto('/#/study');
    await page.waitForTimeout(900);
    for (let i = 0; i < 6; i += 1) {
      const reveal = page.getByRole('button', { name: '顯示答案' });
      if (await reveal.count()) await reveal.click();
      const good = page.getByRole('button', { name: /^3\. 記得/ });
      if (!(await good.count())) break;
      await good.click();
      await page.waitForTimeout(80);
    }
    await goToTab(page, '統計');
    await expect(page.getByText(/共 \d+ 張卡片・\d+ 筆複習紀錄/)).toBeVisible();
    const text = await page.getByText(/共 \d+ 張卡片・\d+ 筆複習紀錄/).textContent();
    const reviews = Number(text?.match(/(\d+) 筆複習紀錄/)?.[1] ?? '0');
    expect(reviews).toBeGreaterThanOrEqual(6);
    expect(errors).toEqual([]);
  });
});
