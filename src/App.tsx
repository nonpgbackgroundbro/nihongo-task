import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StoreProvider, useStore } from './app/store';
import { AppShell } from './ui/layout';
import { SpeechProvider } from './features/speech';
import { HomePage } from './features/home/HomePage';
import { StudyPage } from './features/study/StudyPage';
import { PracticeEntryPage } from './features/practice/PracticeEntryPage';
import { PracticeSessionPage } from './features/practice/PracticeSessionPage';
import { WrongbookPage } from './features/practice/WrongbookPage';
import { LibraryPage } from './features/library/LibraryPage';
import { WordDetailPage } from './features/library/WordDetailPage';
import { CounterPage } from './features/counters/CounterPage';
import { DecksPage } from './features/decks/DecksPage';
import { StatsPage } from './features/stats/StatsPage';
import { SettingsPage } from './features/settings/SettingsPage';

export function AppRoutes() {
  return (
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
  const rate = useSettingsRate();
  return (
    <SpeechProvider rate={rate}>
      <HashRouter>
        <AppShell>
          <AppRoutes />
        </AppShell>
      </HashRouter>
    </SpeechProvider>
  );
}
function useSettingsRate(): number {
  const { settings } = useStore();
  return settings.speechRate;
}
