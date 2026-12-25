import { ReactNode, useRef, useState } from 'react';
import { Check, Download, LogOut, Monitor, Moon, RotateCcw, Smartphone, SquarePlus, Sun, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Theme, useTheme } from '../../lib/theme';
import { todayKey } from '../../lib/dates';
import { useInstallState } from '../../lib/pwa';
import { parseData } from '../../store/storage';
import { api } from '../../lib/api';
import { replaceAllData, resetToSample, signOut, snapshot, useIsAdmin, useStore, useUser } from '../../store/useStore';
import { toastUndo } from '../../store/ui';
import { startInstall } from '../shared/InstallGuide';
import { Invite, InviteDialog } from '../shared/InviteDialog';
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
  const isOnline = useStore((s) => s.mode === 'db');
  const user = useUser();
  const isAdmin = useIsAdmin();
  const install = useInstallState();
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [deviceInvite, setDeviceInvite] = useState<Invite | null>(null);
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

  const addDevice = async () => {
    try {
      const { code, expiresAt } = await api.post<{ code: string; expiresAt: string }>('/api/auth/device-code', {});
      setDeviceInvite({ name: user?.name ?? '', code, expiresAt, isOwnDevice: true });
    } catch {
      toast.error('コードを作れませんでした');
    }
  };

  return (
    <>
      <Menu trigger={trigger} align="start" side={side}>
        {user && (
          <>
            <MenuLabel>{user.name}さん（{user.role === 'admin' ? '管理者' : '作業員'}）</MenuLabel>
            <MenuItem icon={<Smartphone />} disabled={!isOnline} onSelect={() => void addDevice()}>別の端末でも使う</MenuItem>
            <MenuItem icon={<LogOut />} disabled={!isOnline} onSelect={() => setConfirmSignOut(true)}>ログアウト</MenuItem>
            <MenuSeparator />
          </>
        )}
        {install !== 'installed' && (
          <>
            <MenuItem icon={<SquarePlus />} onSelect={() => void startInstall(install)}>ホーム画面に追加</MenuItem>
            <MenuSeparator />
          </>
        )}
        <MenuLabel>画面の明るさ</MenuLabel>
        {THEMES.map((t) => (
          <MenuItem key={t.value} icon={t.icon} onSelect={() => setTheme(t.value)}>
            {t.label}
            {theme === t.value && <Check className="ml-auto" />}
          </MenuItem>
        ))}
        {isAdmin && (
          <>
            <MenuSeparator />
            <MenuLabel>データ</MenuLabel>
            <MenuItem icon={<Download />} onSelect={downloadBackup}>
              バックアップを保存
            </MenuItem>
          </>
        )}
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
      <InviteDialog invite={deviceInvite} onClose={() => setDeviceInvite(null)} />
      <Confirm
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        title="この端末からログアウトしますか？"
        description="この端末に残っている案件や予定も消します。また使うには、新しい招待リンクが必要です。"
        confirmLabel="ログアウト"
        onConfirm={() => void signOut().catch(() => toast.error('ログアウトできませんでした。電波を確認してください'))}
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
