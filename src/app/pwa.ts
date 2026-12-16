/**
 * 套用 PWA 更新：通知「等待中」的新 Service Worker 立刻接手（SKIP_WAITING），
 * 等它啟用後再重新載入頁面。單純 location.reload() 不會讓 waiting 的 SW 生效，
 * 舊版快取會一直服務舊的 index.html。
 */
export interface UpdateRegistration {
  waiting: { postMessage(message: unknown): void } | null;
  active: { state: string } | null;
}

export interface UpdateDeps {
  getRegistration: () => Promise<UpdateRegistration | null>;
  reload: () => void;
  sleep: (ms: number) => Promise<void>;
  /** 等待新 SW 啟用的輪詢次數（每次 100ms）。 */
  attempts?: number;
}

const browserDeps: UpdateDeps = {
  getRegistration: async () => {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker) return null;
    return (await navigator.serviceWorker.getRegistration()) ?? null;
  },
  reload: () => window.location.reload(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

export async function applyUpdate(deps: UpdateDeps = browserDeps): Promise<void> {
  const registration = await deps.getRegistration().catch(() => null);
  const waiting = registration?.waiting;
  if (waiting) {
    waiting.postMessage({ type: 'SKIP_WAITING' });
    const attempts = deps.attempts ?? 20;
    for (let i = 0; i < attempts; i += 1) {
      await deps.sleep(100);
      const current = await deps.getRegistration().catch(() => null);
      if (current && !current.waiting && current.active?.state === 'activated') break;
    }
  }
  deps.reload();
}
