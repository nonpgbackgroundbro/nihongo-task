import { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useStore } from '../app/store';
import { applyTheme } from '../app/theme';
import { applyUpdate } from '../app/pwa';
import { BooksIcon, CardsIcon, ChartIcon, HomeIcon, PenIcon, SettingsIcon, type IconProps } from './icons';

const NAV_ITEMS: { to: string; label: string; Icon: (props: IconProps) => ReactNode }[] = [
  { to: '/', label: '首頁', Icon: HomeIcon },
  { to: '/study', label: '學習', Icon: CardsIcon },
  { to: '/practice', label: '練習', Icon: PenIcon },
  { to: '/library', label: '單字庫', Icon: BooksIcon },
  { to: '/stats', label: '統計', Icon: ChartIcon },
];

export function BottomNav() {
  return (
    <nav
      aria-label="主要分頁"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface"
    >
      <ul className="mx-auto flex max-w-[720px]">
        {NAV_ITEMS.map((item) => (
          <li key={item.to} className="flex-1">
            <NavLink
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors ${
                  isActive ? 'text-primary' : 'text-ink-soft'
                }`
              }
            >
              <item.Icon size={22} />
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const TITLES: [RegExp, string][] = [
  [/^\/$/, 'Nihongo Task'],
  [/^\/study/, '學習'],
  [/^\/practice/, '練習'],
  [/^\/library/, '單字庫'],
  [/^\/counters/, '量詞'],
  [/^\/stats/, '統計'],
  [/^\/settings/, '設定'],
  [/^\/wrongbook/, '錯題本'],
  [/^\/decks/, '自訂牌組'],
];

export function AppShell({ children }: { children: ReactNode }) {
  const { settings } = useStore();
  const location = useLocation();
  const [updateReady, setUpdateReady] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const title = useMemo(
    () => TITLES.find(([pattern]) => pattern.test(location.pathname))?.[1] ?? 'Nihongo Task',
    [location.pathname],
  );

  useEffect(() => {
    applyTheme(settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    document.documentElement.dataset.reduceMotion = settings.reduceMotion ? 'true' : 'false';
    document.documentElement.classList.toggle('reduce-motion', settings.reduceMotion);
  }, [settings.reduceMotion]);

  useEffect(() => {
    const handler = () => setUpdateReady(true);
    window.addEventListener('nt:update-ready', handler);
    return () => window.removeEventListener('nt:update-ready', handler);
  }, []);

  return (
    <div className="min-h-dvh pb-20">
      <header className="pt-safe sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-[720px] items-center justify-between gap-2 px-4 py-2">
          <h1 className="truncate text-base font-bold">{title}</h1>
          <div className="flex items-center gap-1">
            <NavLink to="/counters" className="rounded-xl px-3 py-2 text-sm font-semibold text-primary hover:bg-primary-soft">
              量詞
            </NavLink>
            <NavLink
              to="/settings"
              aria-label="設定"
              title="設定"
              aria-current={location.pathname === '/settings' ? 'page' : undefined}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-ink transition-colors hover:bg-primary-soft"
            >
              <SettingsIcon size={22} />
            </NavLink>
          </div>
        </div>
      </header>
      {updateReady ? (
        <div className="mx-auto max-w-[720px] px-4 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary bg-primary-soft px-3 py-2 text-sm text-primary-ink">
            <span>有新版本可以使用。</span>
            <button
              type="button"
              className="min-h-11 rounded-lg bg-primary px-3 font-semibold text-[var(--color-on-primary)] disabled:opacity-60"
              disabled={applyingUpdate}
              onClick={() => {
                setApplyingUpdate(true);
                void applyUpdate().finally(() => setApplyingUpdate(false));
              }}
            >
              重新載入
            </button>
          </div>
        </div>
      ) : null}
      <main className="mx-auto max-w-[720px] px-4 py-4">{children}</main>
      <BottomNav />
    </div>
  );
}
