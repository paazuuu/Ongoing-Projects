import { ReactNode, useState } from 'react';
import { create } from 'zustand';
import { EllipsisVertical, Share, SquarePlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import { isInAppBrowser, platform, promptInstall, useInstallState } from '../../lib/pwa';
import { formatCode } from '../../lib/invite';
import { useStore } from '../../store/useStore';
import { Button } from '../ui/button';
import { Modal } from '../ui/overlay';

const DISMISSED_KEY = 'koji-install-dismissed';

const useGuide = create<{ open: boolean }>(() => ({ open: false }));

/** ボタンひとつで追加できる端末ではすぐ追加し、できない端末では手順を見せる */
export const startInstall = async (state: ReturnType<typeof useInstallState>): Promise<void> => {
  if (state === 'promptable') {
    if (await promptInstall()) toast.success('追加しました。次からはアイコンから開けます');
  } else {
    useGuide.setState({ open: true });
  }
};

const Step = ({ n, children }: { n: number; children: ReactNode }) => (
  <li className="flex gap-3">
    <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{n}</span>
    <span className="min-w-0 pt-0.5 text-sm leading-relaxed [&_svg]:mx-0.5 [&_svg]:inline [&_svg]:h-4 [&_svg]:w-4 [&_svg]:align-text-bottom">{children}</span>
  </li>
);

/** iPhone では、追加したアイコンから開くとログインが引き継がれないことがある。自分で入り直せるようにする */
const OwnCode = () => {
  const [code, setCode] = useState('');
  const issue = async () => {
    try {
      setCode((await api.post<{ code: string }>('/api/auth/device-code', {})).code);
    } catch {
      toast.error('コードを作れませんでした。電波を確認してください');
    }
  };
  return code ? (
    <span className="mt-2 block rounded-lg bg-muted px-3 py-2 text-center">
      <span className="block select-all font-mono text-lg font-bold tracking-wider">{formatCode(code)}</span>
      <span className="text-xs text-muted-foreground">15分以内に1回だけ使えます。長押しでコピーできます</span>
    </span>
  ) : (
    <Button size="sm" className="mt-2" onClick={() => void issue()}>ログイン用のコードを出す</Button>
  );
};

export const InstallGuide = () => {
  const open = useGuide((s) => s.open);
  const needsLogin = useStore((s) => s.mode === 'db');

  const steps = (): ReactNode => {
    if (isInAppBrowser) {
      return (
        <p className="text-sm leading-relaxed">
          いまはLINEなどのアプリの中で開いているため、追加できません。画面の端にあるメニューから「{platform === 'ios' ? 'Safariで開く' : 'ほかのブラウザで開く'}」を選んでから、もう一度お試しください。
        </p>
      );
    }
    if (platform === 'ios') {
      return (
        <ol className="space-y-4">
          <Step n={1}>画面の下か上にある共有ボタン<Share aria-label="四角から矢印が出たマーク" />を押す（見えないときは「…」の中にあります）</Step>
          <Step n={2}>「ホーム画面に追加」<SquarePlus aria-hidden />を選び、「追加」を押す</Step>
          <Step n={3}>
            ホーム画面にできた「工事管理」から開く
            {needsLogin && <span className="mt-1 block text-muted-foreground">ログイン画面が出たら、下のコードを入れてください。<OwnCode /></span>}
          </Step>
        </ol>
      );
    }
    return (
      <ol className="space-y-4">
        <Step n={1}>ブラウザの{platform === 'android' ? '右上の' : ''}メニュー<EllipsisVertical aria-label="縦の点3つ" />を押す</Step>
        <Step n={2}>{platform === 'android' ? '「ホーム画面に追加」か「アプリをインストール」を選ぶ' : '「アプリをインストール」などの項目を選ぶ（アドレス欄の右端に出ることもあります）'}</Step>
        <Step n={3}>できたアイコンから開く</Step>
        {platform === 'desktop' && <li className="text-xs text-muted-foreground">Chrome・Edge・Safari で使えます。Firefox では項目が出ないことがあります。</li>}
      </ol>
    );
  };

  return (
    <Modal open={open} onOpenChange={(o) => useGuide.setState({ open: o })} title="ホーム画面に追加する" description="アプリのように、アイコンから全画面で開けます" footer={<Button onClick={() => useGuide.setState({ open: false })}>閉じる</Button>}>
      {open && steps()}
    </Modal>
  );
};

/** スマホで、まだ追加していない人にだけ出す案内。閉じたら二度と出さない */
export const InstallBanner = () => {
  const state = useInstallState();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  if (dismissed || state === 'installed' || platform === 'desktop') return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // 次回また出るだけなので続行する
    }
  };

  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card py-2 pl-4 pr-1">
      <img src="/icon.svg" alt="" className="h-9 w-9 rounded-lg" />
      <p className="min-w-0 flex-1 text-sm">ホーム画面に置くと、すぐ開けます</p>
      <Button size="sm" variant="soft" onClick={() => void startInstall(state)}>追加</Button>
      <Button size="icon-sm" variant="ghost" onClick={dismiss} aria-label="この案内を閉じる"><X /></Button>
    </div>
  );
};
