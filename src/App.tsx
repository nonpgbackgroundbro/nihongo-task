import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StoreProvider, useStore } from './app/store';
import { AppShell } from './ui/layout';
import { SpeechProvider } from './features/speech';
import { Spinner } from './ui/primitives';
import { HomePage } from './features/home/HomePage';
import { StudyPage } from './features/study/StudyPage';
import { PracticeEntryPage } from './features/practice/PracticeEntryPage';
import { PracticeSessionPage } from './features/practice/PracticeSessionPage';
import { LibraryPage } from './features/library/LibraryPage';

const WordDetailPage = lazy(() =>
  import('./features/library/WordDetailPage').then((module) => ({ default: module.WordDetailPage })),
);
const WrongbookPage = lazy(() =>
  import('./features/practice/WrongbookPage').then((module) => ({ default: module.WrongbookPage })),
);
const CounterPage = lazy(() =>
  import('./features/counters/CounterPage').then((module) => ({ default: module.CounterPage })),
);
const DecksPage = lazy(() =>
  import('./features/decks/DecksPage').then((module) => ({ default: module.DecksPage })),
);
const StatsPage = lazy(() =>
  import('./features/stats/StatsPage').then((module) => ({ default: module.StatsPage })),
);
const SettingsPage = lazy(() =>
  import('./features/settings/SettingsPage').then((module) => ({ default: module.SettingsPage })),
);

function RouteFallback() {
  return (
    <div className="flex min-h-[40dvh] items-center justify-center">
      <Spinner label="載入中…" />
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/study" element={<StudyPage />} />
        <Route path="/practice" element={<PracticeEntryPage />} />
        <Route path="/practice/session" element={<PracticeSessionPage />} />
        <Route path="/wrongbook" element={<WrongbookPage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/library/:id" element={<WordDetailPage />} />
        <Route path="/counters" element={<CounterPage />} />
        <Route path="/decks" element={<DecksPage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <StoreProvider>
      <SpeechProviderBridge />
    </StoreProvider>
  );
}

function SpeechProviderBridge() {
  const { settings } = useStore();
  return (
    <SpeechProvider rate={settings.speechRate}>
      <HashRouter>
        <AppShell>
          <AppRoutes />
        </AppShell>
      </HashRouter>
    </SpeechProvider>
  );
}
