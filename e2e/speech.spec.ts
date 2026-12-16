import { expect, test, type Page } from '@playwright/test';
import { collectErrors, resetApp } from './helpers';

/** L03-0006 食べる（たべる）：聽寫測試用 */
const TARGET = { id: 'L03-0006', jp: '食べる', reading: 'たべる' };

async function star(page: Page) {
  await page.goto(`/#/library/${TARGET.id}`);
  await page.getByRole('button', { name: '加入收藏' }).click();
  await expect(page.getByRole('button', { name: '取消收藏' })).toBeVisible();
}

test.describe('發音、聽音選字、聽寫', () => {
  test('聽音選字：播放發音、選項為日文詞形', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await page.goto('/#/practice/session?mode=listen&count=5&scope=lessons&lessonMin=3&lessonMax=3');
    await expect(page.getByRole('button', { name: '重播發音' })).toBeVisible();
    await expect(page.getByText('聽發音，選出正確的日文')).toBeVisible();

    const options = page.locator('main li button');
    await expect(options).toHaveCount(4);
    // 不顯示讀音（題幹只有「聽發音」）
    await expect(page.getByText('聽發音', { exact: true })).toBeVisible();
    await options.first().click();
    await expect(page.getByText(/答對了|答錯了/)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('聽寫：羅馬字即時轉假名並可判對', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await star(page);
    await page.goto('/#/practice/session?mode=dictation&count=1&scope=favorites');
    const input = page.getByLabel('輸入假名答案');
    await expect(input).toBeVisible();
    await input.click();
    await page.keyboard.type('taberu', { delay: 40 });
    await expect(input).toHaveValue(TARGET.reading);
    await page.getByRole('button', { name: '送出' }).click();
    await expect(page.getByText('答對了')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('聽寫：輸入錯誤顯示正解與讀音', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await star(page);
    await page.goto('/#/practice/session?mode=dictation&count=1&scope=favorites');
    const input = page.getByLabel('輸入假名答案');
    await input.click();
    await page.keyboard.type('nomu', { delay: 40 });
    await page.getByRole('button', { name: '送出' }).click();
    await expect(page.getByText(/答錯了/)).toBeVisible();
    await expect(page.getByText('たべる', { exact: false }).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('IME 組字中不干擾使用者輸入', async ({ page }) => {
    const errors = collectErrors(page);
    await resetApp(page);
    await star(page);
    await page.goto('/#/practice/session?mode=dictation&count=1&scope=favorites');
    const input = page.getByLabel('輸入假名答案');
    await input.click();

    // 模擬系統日文輸入法的組字過程：compositionstart → input → compositionend
    await input.evaluate((element) => {
      element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: 'た' }));
      element.dispatchEvent(new CompositionEvent('compositionupdate', { bubbles: true, data: 'たべる' }));
      (element as HTMLInputElement).value = 'たべる';
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'たべる' }));
    });
    await expect(input).toHaveValue('たべる');

    await page.getByRole('button', { name: '送出' }).click();
    await expect(page.getByText('答對了')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('設定頁說明無日文語音的情況（語音存在時不顯示）', async ({ page }) => {
    await resetApp(page);
    const hasVoice = await page.evaluate(() => {
      const voices = window.speechSynthesis?.getVoices?.() ?? [];
      return voices.some((voice) => voice.lang.toLowerCase().startsWith('ja'));
    });
    await page.goto('/#/settings');
    await expect(page.getByRole('heading', { name: '顯示與發音' })).toBeVisible();
    if (hasVoice) {
      await expect(page.getByText('此裝置沒有可用的日文語音')).toHaveCount(0);
    } else {
      await expect(page.getByText('此裝置沒有可用的日文語音')).toBeVisible();
    }
  });
});

test.describe('沒有日文語音時的降級', () => {
  test.use({
    // 模擬沒有日文語音的裝置
    storageState: undefined,
  });

  test('隱藏發音按鈕與聽力題型，App 仍可正常使用', async ({ page }) => {
    await page.addInitScript(() => {
      if (!('speechSynthesis' in window)) return;
      Object.defineProperty(window.speechSynthesis, 'getVoices', {
        configurable: true,
        value: () => [{ name: 'Samantha', lang: 'en-US' }],
      });
    });
    const errors = collectErrors(page);
    await resetApp(page);

    // 學習卡不應有發音按鈕
    await page.goto('/#/study');
    await page.waitForTimeout(800);
    await expect(page.getByRole('button', { name: '播放發音' })).toHaveCount(0);

    // 練習入口隱藏聽音選字與聽寫
    await page.goto('/#/practice');
    await expect(page.getByText('聽音選字', { exact: true })).toHaveCount(0);
    await expect(page.getByText('聽寫', { exact: true })).toHaveCount(0);
    await expect(page.getByText('此裝置沒有可用的日文語音', { exact: false })).toBeVisible();

    // 設定頁顯示一次性說明
    await page.goto('/#/settings');
    await expect(page.getByText('此裝置沒有可用的日文語音')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: '翻面後自動播放發音' })).toBeDisabled();

    // 其他功能不受影響：日→中練習仍可用
    await page.goto('/#/practice/session?mode=jp2zh&count=1&scope=lessons&lessonMin=1&lessonMax=1');
    await expect(page.locator('main li button')).toHaveCount(4);
    expect(errors).toEqual([]);
  });
});
