import { FormEvent, ReactNode, useCallback, useEffect, useState } from 'react';
import { Ellipsis, LogOut, QrCode, ShieldCheck, ShieldOff, UserPlus, UserRoundX } from 'lucide-react';
import { toast } from 'sonner';
import { Account, Member } from '../types';
import { api } from '../lib/api';
import { useActiveMembers, useStore, useUser } from '../store/useStore';
import { Button } from '../components/ui/button';
import { Badge, EmptyState, PageHeader } from '../components/ui/display';
import { Field, Input, SearchInput } from '../components/ui/form';
import { Confirm, Menu, MenuItem, MenuSeparator, Modal } from '../components/ui/overlay';
import { matchesMember } from '../components/shared/MemberPicker';
import { MemberAvatar } from '../components/shared/member';
import { Invite, InviteDialog } from '../components/shared/InviteDialog';

const formatDate = (iso: string): string => new Date(iso).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' });

const Status = ({ account }: { account?: Account }) => {
  if (account?.deviceCount) return <Badge tone="ok">利用中・{account.deviceCount}台（最終 {account.lastSeenAt && formatDate(account.lastSeenAt)}）</Badge>;
  if (account?.inviteExpiresAt) return <Badge tone="warn">招待中（{formatDate(account.inviteExpiresAt)}まで）</Badge>;
  return <Badge>まだ使えません</Badge>;
};

export const AccessPage = () => {
  const mode = useStore((s) => s.mode);
  const me = useUser();
  const members = useActiveMembers();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [keyword, setKeyword] = useState('');
  const [invite, setInvite] = useState<Invite | null>(null);
  const [adminName, setAdminName] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; description: ReactNode; label: string; run: () => Promise<unknown> } | null>(null);

  const load = useCallback(async () => {
    try {
      setAccounts(await api.get<Account[]>('/api/users'));
    } catch {
      toast.error('利用者を読み込めませんでした');
    }
  }, []);

  useEffect(() => {
    if (mode === 'db') void load();
  }, [mode, load]);

  if (mode !== 'db') {
    return (
      <>
        <PageHeader title="利用者" />
        <EmptyState title={mode === 'local' ? 'サーバーを用意すると使えます' : 'サーバーに接続しているときに使えます'}>
          {mode === 'local' && 'いまはこの端末の中だけにデータを保存しています。ほかの人に自分の予定や資料を見てもらうには、サーバー（Cloudflare）の設定が必要です。手順はREADMEにあります。'}
        </EmptyState>
      </>
    );
  }

  const act = async (run: () => Promise<unknown>, message: string) => {
    try {
      await run();
      toast.success(message);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'できませんでした');
    }
  };

  const issue = async (name: string, target: { memberId: string } | { userId: string } | { name: string }) => {
    try {
      const { code, expiresAt } = await api.post<{ code: string; expiresAt: string }>('/api/users/invite', target);
      setInvite({ name, code, expiresAt });
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '招待できませんでした');
    }
  };

  const inviteAdmin = async (e: FormEvent) => {
    e.preventDefault();
    const name = adminName?.trim();
    if (!name) return;
    setAdminName(null);
    await issue(name, { name });
  };

  const accountOf = (m: Member) => accounts?.find((a) => a.memberId === m.id);
  const staffAdmins = (accounts ?? []).filter((a) => !a.memberId && a.name.includes(keyword.trim()));

  const actions = (name: string, account: Account | undefined, target: { memberId: string } | { userId: string }) => {
    const isMe = account?.id === me?.id;
    return (
      <span className="flex shrink-0 items-center gap-1">
        {!isMe && <Button size="sm" variant={account?.deviceCount ? 'secondary' : 'soft'} onClick={() => void issue(name, target)}><QrCode />{account ? '招待し直す' : '招待'}</Button>}
        {account && (
          <Menu trigger={<Button variant="ghost" size="icon-sm" aria-label={`${name}の操作`}><Ellipsis /></Button>}>
            {account.memberId && !isMe && (
              account.role === 'worker' ? (
                <MenuItem icon={<ShieldCheck />} onSelect={() => setConfirm({
                  title: `${name}さんを管理者にしますか？`, label: '管理者にする',
                  description: 'すべての案件・作業員の情報・休み・管理者のみの添付ファイルを、見たり変更したりできるようになります。',
                  run: () => act(() => api.put(`/api/users/${account.id}/role`, { role: 'admin' }), '管理者にしました'),
                })}>管理者にする</MenuItem>
              ) : (
                <MenuItem icon={<ShieldOff />} onSelect={() => void act(() => api.put(`/api/users/${account.id}/role`, { role: 'worker' }), '作業員に戻しました')}>作業員に戻す</MenuItem>
              )
            )}
            <MenuItem icon={<LogOut />} onSelect={() => setConfirm({
              title: isMe ? 'ほかの端末をログアウトしますか？' : `${name}さんの端末をすべてログアウトしますか？`, label: 'ログアウトさせる',
              description: isMe ? 'いま使っているこの端末は、そのまま使えます。' : 'スマホをなくしたときなどに使います。また使うには、招待し直してください。',
              run: () => act(() => api.post(`/api/users/${account.id}/signout`, {}), 'ログアウトさせました'),
            })}>{isMe ? 'ほかの端末をログアウト' : 'すべての端末をログアウト'}</MenuItem>
            {!isMe && (
              <>
                <MenuSeparator />
                <MenuItem icon={<UserRoundX />} danger onSelect={() => setConfirm({
                  title: `${name}さんの利用を止めますか？`, label: '利用を止める',
                  description: 'すぐに見られなくなります。案件や予定の記録は残ります。',
                  run: () => act(() => api.delete(`/api/users/${account.id}`), '利用を止めました'),
                })}>利用を止める</MenuItem>
              </>
            )}
          </Menu>
        )}
      </span>
    );
  };

  const row = (key: string, avatar: ReactNode, name: string, sub: string, account: Account | undefined, target: { memberId: string } | { userId: string }) => (
    <li key={key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
      <span className="flex min-w-0 flex-1 basis-48 items-center gap-3">
        {avatar}
        <span className="min-w-0">
          <span className="flex items-center gap-2 font-medium">{name}{account?.role === 'admin' && <Badge tone="primary"><ShieldCheck />管理者</Badge>}{account?.id === me?.id && <Badge>あなた</Badge>}</span>
          <span className="block truncate text-xs text-muted-foreground">{sub}</span>
        </span>
      </span>
      <Status account={account} />
      {actions(name, account, target)}
    </li>
  );

  return (
    <>
      <PageHeader title="利用者"><Button onClick={() => setAdminName('')}><UserPlus />事務・管理の人を招待</Button></PageHeader>
      <div className="border-b bg-card px-4 py-2 md:px-6"><SearchInput value={keyword} onChange={setKeyword} placeholder="氏名・班で探す" className="w-full sm:w-72" /></div>
      <div className="max-w-5xl space-y-4 p-4 md:p-6">
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <p className="rounded-xl border bg-card p-4"><strong>作業員</strong>が見られるのは、自分が入っている案件とその添付ファイル、自分の予定、全員向けの予定だけです。ほかの人の休みや資格は見えません。</p>
          <p className="rounded-xl border bg-card p-4"><strong>管理者</strong>は、すべてを見て変更できます。招待リンクは1回だけ・3日間有効です。</p>
        </div>
        {accounts === null ? (
          <p className="text-sm text-muted-foreground">読み込んでいます…</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {staffAdmins.map((a) => row(a.id, <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-accent-foreground"><ShieldCheck className="h-4 w-4" /></span>, a.name, '作業員の登録なし', a, { userId: a.id }))}
            {members.filter((m) => matchesMember(m, keyword)).map((m) => row(m.id, <MemberAvatar member={m} />, m.name, m.team, accountOf(m), { memberId: m.id }))}
          </ul>
        )}
      </div>

      <InviteDialog invite={invite} onClose={() => setInvite(null)} />
      <Modal
        open={adminName !== null}
        onOpenChange={(o) => !o && setAdminName(null)}
        title="事務・管理の人を招待"
        description="作業員として登録しない人を、管理者として招待します"
        footer={<><Button onClick={() => setAdminName(null)}>やめる</Button><Button type="submit" form="invite-admin" variant="primary" disabled={!adminName?.trim()}>招待リンクを作る</Button></>}
      >
        <form id="invite-admin" onSubmit={inviteAdmin}>
          <Field label="名前" required hint="すべての情報を見て変更できる人になります。現場に出る人は、一覧の「招待」から招待してください。">{(p) => <Input {...p} value={adminName ?? ''} onChange={(e) => setAdminName(e.target.value)} />}</Field>
        </form>
      </Modal>
      <Confirm open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)} title={confirm?.title ?? ''} description={confirm?.description} confirmLabel={confirm?.label ?? ''} onConfirm={() => void confirm?.run()} />
    </>
  );
};
