import { expect, test } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { resetApp } from './helpers';

test.describe('PWA 與離線', () => {
  test('manifest 具備 zh-Hant、standalone 與 maskable 圖示', async ({ page, request }) => {
    await resetApp(page);
    const href = await page.locator('link[rel=manifest]').getAttribute('href');
    expect(href).toBeTruthy();
    const response = await request.get(href!);
    expect(response.ok()).toBe(true);
    const manifest = await response.json();
    expect(manifest.lang).toBe('zh-Hant');
    expect(manifest.display).toBe('standalone');
    expect(manifest.name).toContain('Nihongo Task');
    const purposes = manifest.icons.map((icon: { purpose?: string }) => icon.purpose ?? 'any');
    expect(purposes).toContain('maskable');
    expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === '192x192')).toBe(true);
    expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === '512x512')).toBe(true);
    expect(manifest.start_url).toBeTruthy();
  });

  test('Service Worker 註冊並預快取應用外殼與資料 JSON', async ({ page }) => {
    await resetApp(page);
    const registration = await page.evaluate(async () => {
      const ready = await navigator.serviceWorker.ready;
      return { scope: ready.scope, active: ready.active?.state ?? null };
    });
    expect(registration.active).toBe('activated');

    const cached = await page.evaluate(async () => {
      const keys = await caches.keys();
      const names: string[] = [];
      for (const key of keys) {
        const cache = await caches.open(key);
        for (const entry of await cache.keys()) names.push(new URL(entry.url).pathname);
      }
      return names;
    });
    expect(cached.some((path) => path.endsWith('/index.html'))).toBe(true);
    expect(cached.some((path) => path.endsWith('/data/words.json'))).toBe(true);
    expect(cached.some((path) => path.endsWith('/data/counters.json'))).toBe(true);
  });

  test('有新版本時顯示提示，且不會在 session 進行中自動重新整理', async ({ page }) => {
    await resetApp(page);
    await page.goto('/#/study');
    await page.waitForTimeout(900);
    await expect(page.getByText('本輪最多', { exact: false })).toBeVisible();

    // 模擬 Service Worker 通知有新版
    await page.evaluate(() => window.dispatchEvent(new Event('nt:update-ready')));
    await expect(page.getByText('有新版本可以使用。')).toBeVisible();

    // 仍在同一輪，未被自動重新載入
    await expect(page.getByText('本輪最多', { exact: false })).toBeVisible();
    const url = page.url();
    expect(url).toContain('/#/study');

    // 使用者主動按下才重新載入
    await page.getByRole('button', { name: '重新載入' }).click();
    await page.waitForTimeout(800);
    await expect(page.locator('header h1')).toBeVisible();
  });

  test('首頁與主要分頁可離線開啟', async ({ page, context }) => {
    await resetApp(page);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await context.setOffline(true);
    // 離線下重新載入整頁：由 Service Worker 提供應用外殼
    await page.reload();
    await expect(page.locator('header h1')).toBeVisible({ timeout: 20_000 });

    // 離線下切換分頁（HashRouter 不發出網路請求）
    for (const route of ['library', 'practice', 'stats', 'settings', 'counters']) {
      await page.evaluate((value) => {
        window.location.hash = `#/${value}`;
      }, route);
      await page.waitForTimeout(500);
      await expect(page.locator('header h1')).toBeVisible();
      await expect(page.locator('main')).not.toBeEmpty();
    }
    await context.setOffline(false);
  });
  test('實際升版：按下重新載入會啟用等待中的新 Service Worker', async ({ page }) => {
    await resetApp(page);
    await page.goto('/');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // 首次註冊後重新載入一次，讓頁面由 Service Worker 控制
    await page.reload();
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

    const swPath = 'dist/sw.js';
    const original = readFileSync(swPath);
    try {
      // 模擬部署新版本：改動 sw.js，並在新版加入可辨識的版本回覆
      const marker = `
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === '__e2e_version') {
    event.ports[0].postMessage('v2');
  }
});
// bumped ${Date.now()}
`;
      writeFileSync(swPath, original.toString() + marker);

      // 不重新載入頁面，直接讓瀏覽器檢查 Service Worker 更新
      await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update();
      });

      // 新 SW 安裝完成後才會進入 waiting；update() 回傳時可能仍在 installing
      await expect
        .poll(
          () =>
            page.evaluate(async () => {
              const reg = await navigator.serviceWorker.getRegistration();
              return Boolean(reg?.waiting);
            }),
          { timeout: 15_000 },
        )
        .toBe(true);

      // 由 App 自己的 onNeedRefresh 流程跳出橫幅
      const reloadButton = page.getByRole('button', { name: '重新載入' });
      await expect(reloadButton).toBeVisible();
      const reloaded = page.waitForEvent('load');
      await reloadButton.click();
      await reloaded;

      // 重新載入後由「新版」Service Worker 接手（能回覆版本標記）
      const version = await page.evaluate(async () => {
        const controller = navigator.serviceWorker.controller;
        if (!controller) return null;
        return new Promise<string | null>((resolve) => {
          const channel = new MessageChannel();
          const timer = setTimeout(() => resolve(null), 1500);
          channel.port1.onmessage = (event) => {
            clearTimeout(timer);
            resolve(String(event.data));
          };
          controller.postMessage({ type: '__e2e_version' }, [channel.port2]);
        });
      });
      expect(version).toBe('v2');

      const state = await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        return { waiting: Boolean(reg?.waiting), active: reg?.active?.state ?? null };
      });
      expect(state.waiting).toBe(false);
      expect(state.active).toBe('activated');
      await expect(page.getByText('有新版本可以使用。')).toHaveCount(0);
    } finally {
      // 還原建置產物，避免影響後續測試
      writeFileSync(swPath, original);
    }
  });
});
