import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../../app/store';
import { Alert, Badge, Button, Card, Field } from '../../ui/primitives';
import { Dialog } from '../../ui/Dialog';
import { useSpeech } from '../speech';
import { buildBackup, importBackup, previewBackup, type BackupPreview } from '../../db/backup';
import { clearAllData } from '../../db/repository';
import { DEFAULT_SETTINGS } from '../../db/records';
import type { Direction } from '../../domain/types';

const DIRECTIONS: { key: Direction; label: string; description: string; needsSpeech?: boolean }[] = [
  { key: 'jp2zh', label: '日→中', description: '看日文想中文意思' },
  { key: 'zh2jp', label: '中→日', description: '看中文想日文' },
  { key: 'listen', label: '聽音', description: '聽發音想意思', needsSpeech: true },
];

export function SettingsPage() {
  const { settings, meta, updateSettings, updateMeta, refresh, dataset, reloadStatic } = useStore();
  const speech = useSpeech();
  const [confirmClear, setConfirmClear] = useState(false);
  const [importPreview, setImportPreview] = useState<{ preview: BackupPreview; raw: unknown } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const version = useMemo(() => `${__APP_VERSION__}`, []);

  useEffect(() => {
    if (speech.available && !settings.audioNoticeShown) return;
    if (!speech.checked) return;
    if (!speech.available && !settings.audioNoticeShown) {
      void updateSettings({ audioNoticeShown: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech.available, speech.checked]);

  const toggleDirection = async (direction: Direction, enabled: boolean) => {
    const next = enabled
      ? [...new Set([...settings.enabledDirections, direction])]
      : settings.enabledDirections.filter((entry) => entry !== direction);
    await updateSettings({ enabledDirections: next.length > 0 ? next : ['jp2zh'] });
  };

  const exportBackup = async () => {
    const backup = await buildBackup();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `nihongo-task-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    await updateMeta({ lastExportAt: Date.now() });
    setMessage('已匯出備份檔。請妥善保存，換裝置時會用到。');
  };

  const pickImport = async (file: File) => {
    const text = await file.text();
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      setMessage('檔案不是有效的 JSON。');
      return;
    }
    setImportPreview({ preview: previewBackup(raw), raw });
  };

  const confirmImport = async () => {
    if (!importPreview) return;
    const result = await importBackup(importPreview.raw);
    if (!result.ok) {
      setMessage(`匯入失敗：${result.errors.join('；')}`);
      setImportPreview(null);
      return;
    }
    setImportPreview(null);
    await refresh();
    setMessage('匯入完成，資料已還原。');
  };

  return (
    <div className="flex flex-col gap-4">
      {message ? (
        <Alert tone="success" role="status">
          {message}
        </Alert>
      ) : null}

      <Card className="flex flex-col gap-4">
        <h2 className="text-sm font-semibold">每日份量</h2>
        <Field label={`每日新字：${settings.newPerDay} 個`}>
          <input
            type="range"
            min={0}
            max={50}
            value={settings.newPerDay}
            onChange={(event) => void updateSettings({ newPerDay: Number(event.target.value) })}
          />
        </Field>
        <Field label={`每日複習上限：${settings.reviewPerDay} 張`}>
          <input
            type="range"
            min={10}
            max={400}
            step={10}
            value={settings.reviewPerDay}
            onChange={(event) => void updateSettings({ reviewPerDay: Number(event.target.value) })}
          />
        </Field>
        <div className="flex gap-2">
          <Field label="從第幾課">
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
          </Field>
          <Field label="到第幾課">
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
          </Field>
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">卡片方向</h2>
        {DIRECTIONS.map((entry) => {
          const disabled = entry.needsSpeech && !speech.available;
          return (
            <label key={entry.key} className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-1 size-5"
                checked={settings.enabledDirections.includes(entry.key)}
                disabled={disabled}
                onChange={(event) => void toggleDirection(entry.key, event.target.checked)}
              />
              <span>
                <span className="font-semibold">{entry.label}</span>
                <span className="block text-xs text-ink-soft">{entry.description}</span>
                {disabled ? <span className="block text-xs text-warning">此裝置沒有日文語音，暫停使用</span> : null}
              </span>
            </label>
          );
        })}
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 size-5"
            checked={settings.countersEnabled}
            onChange={(event) => void updateSettings({ countersEnabled: event.target.checked })}
          />
          <span>
            <span className="font-semibold">量詞加入每日複習</span>
            <span className="block text-xs text-ink-soft">每天加入量詞讀音卡，預設關閉</span>
          </span>
        </label>
        {settings.countersEnabled ? (
          <Field label={`量詞每日新卡上限：${settings.counterNewPerDay} 張`}>
            <input
              type="range"
              min={0}
              max={20}
              value={settings.counterNewPerDay}
              onChange={(event) => void updateSettings({ counterNewPerDay: Number(event.target.value) })}
            />
          </Field>
        ) : null}
        <p className="text-xs text-ink-soft">
          啟用新的方向時，會為已學過的單字建立該方向的新卡片，並排入新卡佇列。
        </p>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">顯示與發音</h2>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={settings.showReading}
            onChange={(event) => void updateSettings({ showReading: event.target.checked })}
          />
          顯示讀音（ふりがな）
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={settings.autoplayAudio}
            disabled={!speech.available}
            onChange={(event) => void updateSettings({ autoplayAudio: event.target.checked })}
          />
          翻面後自動播放發音
        </label>
        <Field label={`發音速度：${settings.speechRate.toFixed(1)}`}>
          <input
            type="range"
            min={0.6}
            max={1}
            step={0.1}
            value={settings.speechRate}
            disabled={!speech.available}
            onChange={(event) => void updateSettings({ speechRate: Number(event.target.value) })}
          />
        </Field>
        {!speech.available && speech.checked ? (
          <Alert tone="info" title="此裝置沒有可用的日文語音">
            所有發音按鈕與聽力題型已自動停用，其餘功能不受影響。你可以在系統設定安裝日文語音後回來使用。
          </Alert>
        ) : null}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">外觀</h2>
        <Field label="主題">
          <select
            className="min-h-11 rounded-xl border border-line bg-surface px-2"
            value={settings.theme}
            onChange={(event) => void updateSettings({ theme: event.target.value as typeof settings.theme })}
          >
            <option value="system">跟隨系統</option>
            <option value="light">淺色</option>
            <option value="dark">深色</option>
          </select>
        </Field>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={settings.reduceMotion}
            onChange={(event) => void updateSettings({ reduceMotion: event.target.checked })}
          />
          減少動畫
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={settings.dictationHint}
            onChange={(event) => void updateSettings({ dictationHint: event.target.checked })}
          />
          聽寫可顯示中文提示（預設關）
        </label>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">進階（FSRS）</h2>
        <Field label={`目標記憶率：${settings.desiredRetention.toFixed(2)}`} hint="0.80–0.95，越高越常複習">
          <input
            type="range"
            min={0.8}
            max={0.95}
            step={0.01}
            value={settings.desiredRetention}
            onChange={(event) => void updateSettings({ desiredRetention: Number(event.target.value) })}
          />
        </Field>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={settings.enableShortTerm}
            onChange={(event) => void updateSettings({ enableShortTerm: event.target.checked })}
          />
          啟用短期學習步驟（1 分鐘、10 分鐘）
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={settings.enableFuzz}
            onChange={(event) => void updateSettings({ enableFuzz: event.target.checked })}
          />
          啟用模糊（fuzz），讓複習時間有些微隨機
        </label>
        <p className="text-xs text-ink-soft">
          使用 ts-fsrs 的 FSRS-6 模型，預設參數（目標記憶率 0.9）。變更後新評分立即生效。
        </p>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">備份</h2>
        <p className="text-xs text-ink-soft">
          資料只存在這台裝置的瀏覽器資料庫。清除瀏覽器資料會一併清除進度，建議定期匯出。
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={exportBackup}>匯出備份（JSON）</Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>
            匯入備份
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void pickImport(file);
              event.target.value = '';
            }}
          />
        </div>
        <p className="text-xs text-ink-soft">
          上次匯出：{meta.lastExportAt ? new Date(meta.lastExportAt).toLocaleString('zh-TW') : '尚未匯出'}
        </p>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">版本與資料</h2>
        <ul className="flex flex-col gap-1 text-sm">
          <li>
            App 版本：<span className="font-semibold">{version}</span>
          </li>
          <li>
            資料版本：<span className="font-mono text-xs">{meta.dataVersion || dataset.meta?.dataVersion || '—'}</span>
          </li>
          <li>
            資料庫 schemaVersion：<span className="font-semibold">{meta.schemaVersion}</span>
          </li>
          <li>
            資料集：{dataset.words.length} 個單字・{dataset.counters.length} 筆量詞・{dataset.meta?.counts.lessons ?? 18} 課
          </li>
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={async () => {
              await reloadStatic();
              setMessage('已重新載入靜態資料。');
            }}
          >
            重新載入資料
          </Button>
          <Button
            variant="secondary"
            onClick={() => void updateSettings({ ...DEFAULT_SETTINGS })}
          >
            回復預設設定
          </Button>
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">關於與授權</h2>
        <p className="text-xs text-ink-soft">
          Nihongo Task 是離線優先的日文單字複習工具。無帳號、無後端、無分析追蹤；所有學習紀錄只存在你的裝置。
        </p>
        <p className="text-xs text-ink-soft">
          單字與例句來自教材，僅供個人／班級使用，公開部署前請先確認授權。間隔重複使用 ts-fsrs（FSRS-6）。
        </p>
        <div className="flex flex-wrap gap-1">
          <Badge tone="neutral">無網路請求（除載入自身靜態檔）</Badge>
          <Badge tone="neutral">可離線使用</Badge>
          <Badge tone="neutral">資料留在裝置</Badge>
        </div>
      </Card>

      <Card className="flex flex-col gap-3 border-danger">
        <h2 className="text-sm font-semibold text-danger">清除全部資料</h2>
        <p className="text-xs text-ink-soft">
          會刪除所有卡片、複習紀錄、練習紀錄、錯題本、收藏與牌組。無法復原，請先匯出備份。
        </p>
        <Button variant="danger" onClick={() => setConfirmClear(true)}>
          清除全部資料
        </Button>
      </Card>

      <Dialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="確定要清除全部資料？"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmClear(false)}>
              取消
            </Button>
            <Button
              variant="danger"
              data-autofocus
              onClick={async () => {
                await clearAllData();
                await refresh();
                setConfirmClear(false);
                setMessage('已清除全部資料。');
              }}
            >
              確定清除
            </Button>
          </>
        }
      >
        <p className="text-sm">
          這會刪除這台裝置上的所有學習紀錄，且無法復原。建議先按「匯出備份」。
        </p>
      </Dialog>

      <Dialog
        open={importPreview !== null}
        onClose={() => setImportPreview(null)}
        title="匯入備份"
        footer={
          <>
            <Button variant="secondary" onClick={() => setImportPreview(null)}>
              取消
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                void exportBackup();
              }}
            >
              先匯出目前資料
            </Button>
            <Button variant="danger" data-autofocus disabled={!importPreview?.preview.valid} onClick={confirmImport}>
              確認覆蓋
            </Button>
          </>
        }
      >
        {importPreview ? (
          <div className="flex flex-col gap-2 text-sm">
            <p>匯入會覆蓋目前所有使用者資料。</p>
            <ul className="flex flex-col gap-1">
              <li>schemaVersion：{importPreview.preview.schemaVersion ?? '—'}</li>
              <li>
                資料版本：<span className="font-mono text-xs">{importPreview.preview.dataVersion ?? '—'}</span>
              </li>
              <li>
                匯出時間：
                {importPreview.preview.exportedAt ? new Date(importPreview.preview.exportedAt).toLocaleString('zh-TW') : '—'}
              </li>
            </ul>
            <div className="rounded-xl bg-surface-2 px-3 py-2">
              <p className="font-semibold">預覽筆數</p>
              <ul className="flex flex-wrap gap-2 text-xs">
                {Object.entries(importPreview.preview.counts).map(([key, value]) => (
                  <li key={key}>
                    {key}：{value}
                  </li>
                ))}
              </ul>
            </div>
            {importPreview.preview.errors.length > 0 ? (
              <Alert tone="danger" title="驗證未通過">
                <ul>
                  {importPreview.preview.errors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              </Alert>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
