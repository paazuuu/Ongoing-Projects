import { useMemo } from 'react';
import { renderSVG } from 'uqr';
import { Copy, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatCode, joinUrl } from '../../pages/LoginPage';
import { Button } from '../ui/button';
import { Modal } from '../ui/overlay';

export interface Invite {
  name: string;
  code: string;
  expiresAt: string;
  isOwnDevice?: boolean;
}

export const InviteDialog = ({ invite, onClose }: { invite: Invite | null; onClose: () => void }) => {
  const url = invite ? joinUrl(invite.code) : '';
  // QRコードはこの端末の中で作る（外部のサービスにリンクを渡さない）
  const qr = useMemo(() => (url ? `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(url, { border: 2 }))}` : ''), [url]);
  const expires = invite && new Date(invite.expiresAt).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('リンクをコピーしました');
    } catch {
      toast.error('コピーできませんでした。リンクを長押しして選んでください');
    }
  };

  const share = () =>
    navigator
      .share({ title: '工事・請負プロジェクト管理', text: `${invite?.name}さん用の招待リンクです。本人の端末で開いてください（${expires}まで・1回だけ有効）`, url })
      .catch(() => {}); // 共有をやめただけなので知らせない

  return (
    <Modal
      open={invite !== null}
      onOpenChange={(o) => !o && onClose()}
      title={invite?.isOwnDevice ? '別の端末でも使う' : `${invite?.name}さんの招待`}
      description={invite?.isOwnDevice ? '使いたい端末のカメラで読み取るか、コードを入力してください' : '本人に渡してください。開いた端末がその人の端末になります'}
      footer={
        <>
          {'share' in navigator && !invite?.isOwnDevice && <Button onClick={share}><Share2 />送る</Button>}
          <Button variant="primary" onClick={() => void copy()}><Copy />リンクをコピー</Button>
        </>
      }
    >
      {invite && (
        <div className="space-y-4 text-center">
          <img src={qr} alt="招待リンクのQRコード" className="mx-auto h-48 w-48 rounded-lg bg-white" />
          <div>
            <p className="text-xs text-muted-foreground">招待コード</p>
            <p className="select-all font-mono text-lg font-bold tracking-wider">{formatCode(invite.code)}</p>
          </div>
          <p className="rounded-lg bg-warn-soft px-3 py-2 text-left text-sm text-warn">
            <strong>{expires}</strong> まで、1回だけ使えます。この画面を閉じると、もう表示できません。
            {!invite.isOwnDevice && ' 本人以外に見せないでください。'}
          </p>
        </div>
      )}
    </Modal>
  );
};
