import { useState } from 'react';
import { Button, Card } from '../../ui/primitives';
import { useStore } from '../../app/store';

const STEPS = [
  {
    title: '歡迎使用 Nihongo Task',
    body: '每天一次點擊就能開始複習。單字與例句來自你的教材，學習紀錄只留在這台裝置上，不會上傳。',
  },
  {
    title: '設定每日份量與範圍',
    body: '先決定每天要學幾個新字與複習幾張卡，之後都能在設定裡調整。',
  },
  {
    title: '開始第一輪',
    body: '先看日文想中文，翻面後用「忘了／困難／記得／簡單」評分，系統會安排下次出現的時間。',
  },
];

export function Onboarding({ onDone, onStart }: { onDone: () => void; onStart: () => Promise<void> }) {
  const { settings, updateSettings, dataset } = useStore();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);

  const next = () => setStep((previous) => Math.min(STEPS.length - 1, previous + 1));
  const back = () => setStep((previous) => Math.max(0, previous - 1));

  const start = async () => {
    setBusy(true);
    await updateSettings({ onboardingDone: true });
    await onStart();
    setBusy(false);
  };

  const current = STEPS[step]!;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <span className="sr-only" aria-live="polite">
          步驟 {step + 1} / {STEPS.length}
        </span>
        {STEPS.map((_, index) => (
          <span
            key={index}
            className={`h-1.5 flex-1 rounded-full ${index <= step ? 'bg-primary' : 'bg-surface-2'}`}
          />
        ))}
      </div>
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{current.title}</h2>
        <p className="text-sm text-ink-soft">{current.body}</p>

        {step === 1 ? (
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold">每日新字：{settings.newPerDay} 個</span>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={settings.newPerDay}
                onChange={(event) => void updateSettings({ newPerDay: Number(event.target.value) })}
                aria-label="每日新字數量"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold">每日複習上限：{settings.reviewPerDay} 張</span>
              <input
                type="range"
                min={10}
                max={300}
                step={10}
                value={settings.reviewPerDay}
                onChange={(event) => void updateSettings({ reviewPerDay: Number(event.target.value) })}
                aria-label="每日複習上限"
              />
            </label>
            <div className="flex gap-2">
              <label className="flex flex-1 flex-col gap-1 text-sm">
                <span className="font-semibold">從第幾課</span>
                <select
                  className="min-h-11 rounded-xl border border-line bg-surface px-2"
                  value={settings.lessonMin}
                  onChange={(event) => void updateSettings({ lessonMin: Number(event.target.value) })}
                >
                  {Array.from({ length: 18 }, (_, i) => i + 1).map((lesson) => (
                    <option key={lesson} value={lesson}>
                      第 {lesson} 課
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-1 flex-col gap-1 text-sm">
                <span className="font-semibold">到第幾課</span>
                <select
                  className="min-h-11 rounded-xl border border-line bg-surface px-2"
                  value={settings.lessonMax}
                  onChange={(event) => void updateSettings({ lessonMax: Number(event.target.value) })}
                >
                  {Array.from({ length: 18 }, (_, i) => i + 1).map((lesson) => (
                    <option key={lesson} value={lesson}>
                      第 {lesson} 課
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="text-xs text-ink-soft">
              共 {dataset.words.length} 個單字、18 課。範圍之後可在設定調整。
            </p>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {step > 0 ? (
            <Button variant="secondary" onClick={back}>
              上一步
            </Button>
          ) : null}
          {step < STEPS.length - 1 ? (
            <Button onClick={next} className="flex-1">
              下一步
            </Button>
          ) : (
            <Button onClick={start} disabled={busy} className="flex-1">
              {busy ? '準備中…' : '開始第一輪'}
            </Button>
          )}
          <Button variant="ghost" onClick={onDone}>
            略過引導
          </Button>
        </div>
      </Card>
    </div>
  );
}
