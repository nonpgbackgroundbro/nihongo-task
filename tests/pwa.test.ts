import { describe, expect, it, vi } from 'vitest';
import { applyUpdate, type UpdateDeps, type UpdateRegistration } from '../src/app/pwa';

function makeDeps(overrides: Partial<UpdateDeps> = {}) {
  const postMessage = vi.fn();
  const waiting: { postMessage: (message: unknown) => void } = { postMessage };
  const reload = vi.fn();
  const sleep = vi.fn(async () => {});
  let registration: UpdateRegistration | null = {
    waiting,
    active: { state: 'activated' },
  };
  const getRegistration = vi.fn(async () => registration);
  const deps: UpdateDeps = {
    getRegistration,
    reload,
    sleep,
    attempts: 3,
    ...overrides,
  };
  return {
    deps,
    postMessage,
    reload,
    sleep,
    getRegistration,
    setRegistration(next: UpdateRegistration | null) {
      registration = next;
    },
  };
}

describe('applyUpdate：套用 PWA 新版本', () => {
  it('對等待中的 Service Worker 送出 SKIP_WAITING，啟用後才重新載入', async () => {
    const events: string[] = [];
    const sleep = vi.fn(async () => {
      events.push('sleep');
      // 新 SW 啟用後，waiting 清空、active 為 activated
      ctx.setRegistration({ waiting: null, active: { state: 'activated' } });
    });
    const reload = vi.fn(() => events.push('reload'));
    const ctx = makeDeps({ sleep, reload });
    ctx.postMessage.mockImplementation(() => events.push('skip-waiting'));

    await applyUpdate(ctx.deps);

    expect(ctx.postMessage).toHaveBeenCalledTimes(1);
    expect(ctx.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(events).toEqual(['skip-waiting', 'sleep', 'reload']);
  });

  it('等待新 SW 啟用會持續輪詢，超過上限仍重新載入以免卡住', async () => {
    const ctx = makeDeps();
    // 一直維持 waiting（模擬啟動較慢或未接手）
    await applyUpdate(ctx.deps);

    expect(ctx.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(ctx.sleep).toHaveBeenCalledTimes(3);
    expect(ctx.reload).toHaveBeenCalledTimes(1);
  });

  it('沒有等待中的 Service Worker 時直接重新載入，不送訊息', async () => {
    const ctx = makeDeps();
    ctx.setRegistration({ waiting: null, active: { state: 'activated' } });

    await applyUpdate(ctx.deps);

    expect(ctx.postMessage).not.toHaveBeenCalled();
    expect(ctx.sleep).not.toHaveBeenCalled();
    expect(ctx.reload).toHaveBeenCalledTimes(1);
  });

  it('取不到 registration 時仍重新載入', async () => {
    const ctx = makeDeps();
    ctx.setRegistration(null);

    await applyUpdate(ctx.deps);

    expect(ctx.reload).toHaveBeenCalledTimes(1);
  });

  it('getRegistration 拋錯時不中斷、仍重新載入', async () => {
    const ctx = makeDeps();
    ctx.deps.getRegistration = vi.fn(async () => {
      throw new Error('boom');
    });

    await applyUpdate(ctx.deps);

    expect(ctx.reload).toHaveBeenCalledTimes(1);
  });
});
