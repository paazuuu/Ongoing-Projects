import { ReactNode, useRef, useState } from 'react';
import { Check, Download, Monitor, Moon, RotateCcw, Sun, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Theme, useTheme } from '../../lib/theme';
import { todayKey } from '../../lib/dates';
import { parseData } from '../../store/storage';
import { replaceAllData, resetToSample, snapshot, useStore } from '../../store/useStore';
import { toastUndo } from '../../store/ui';
import { Confirm, Menu, MenuItem, MenuLabel, MenuSeparator } from '../ui/overlay';

const THEMES: { value: Theme; label: string; icon: ReactNode }[] = [
  { value: 'light', label: '明るい', icon: <Sun /> },
  { value: 'dark', label: '暗い', icon: <Moon /> },
  { value: 'system', label: '端末に合わせる', icon: <Monitor /> },
];

const downloadBackup = (): void => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot(), null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `工事管理バックアップ_${todayKey()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const SettingsMenu = ({ trigger, side = 'top' }: { trigger: ReactNode; side?: 'top' | 'bottom' }) => {
  const [theme, setTheme] = useTheme();
  const isLocal = useStore((s) => s.mode === 'local');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const restore = async (file: File | undefined) => {
    if (!file) return;
    let data = null;
    try {
      data = parseData(JSON.parse(await file.text()));
    } catch {
      // 下のメッセージで知らせる
    }
    if (!data) {
      toast.error('このファイルは読み込めません。バックアップで保存したファイルを選んでください');
      return;
    }
    const previous = snapshot();
    replaceAllData(data);
    toastUndo(`バックアップを読み込みました（案件${data.projects.length}件）`, () => replaceAllData(previous));
  };

  return (
    <>
      <Menu trigger={trigger} align="start" side={side}>
        <MenuLabel>画面の明るさ</MenuLabel>
        {THEMES.map((t) => (
          <MenuItem key={t.value} icon={t.icon} onSelect={() => setTheme(t.value)}>
            {t.label}
            {theme === t.value && <Check className="ml-auto" />}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuLabel>データ</MenuLabel>
        <MenuItem icon={<Download />} onSelect={downloadBackup}>
          バックアップを保存
        </MenuItem>
        {isLocal && (
          <>
            <MenuItem icon={<Upload />} onSelect={() => fileRef.current?.click()}>
              バックアップを読み込む
            </MenuItem>
            <MenuItem icon={<RotateCcw />} danger onSelect={() => setConfirmReset(true)}>
              サンプルデータに戻す
            </MenuItem>
          </>
        )}
      </Menu>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          void restore(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <Confirm
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="サンプルデータに戻しますか？"
        description="この端末に入力した案件・作業員・予定はすべて消えます。必要なら先にバックアップを保存してください。"
        confirmLabel="サンプルに戻す"
        onConfirm={() => {
          const previous = snapshot();
          resetToSample();
          toastUndo('サンプルデータに戻しました', () => replaceAllData(previous));
        }}
      />
    </>
  );
};
