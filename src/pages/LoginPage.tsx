import { FormEvent, ReactNode, useState } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { boot, useStore, useUser } from '../store/useStore';
import { Button } from '../components/ui/button';
import { Field, Input } from '../components/ui/form';

const JOIN_PREFIX = '#/join/';

export const joinCodeFromUrl = (): string =>
  window.location.hash.startsWith(JOIN_PREFIX) ? decodeURIComponent(window.location.hash.slice(JOIN_PREFIX.length)) : '';

export const joinUrl = (code: string): string => `${window.location.origin}/${JOIN_PREFIX}${code}`;

/** ABCD-EFGH-… と区切って読みやすくする */
export const formatCode = (code: string): string => code.replace(/[^0-9a-zA-Z]/g, '').toUpperCase().slice(0, 16).replace(/(.{4})(?=.)/g, '$1-');

const Frame = ({ title, children }: { title: string; children: ReactNode }) => (
  <main className="flex min-h-dvh items-center justify-center p-4">
    <div className="w-full max-w-sm">
      <div className="mb-6 flex items-center gap-3">
        <span aria-hidden className="flex h-11 w-11 items-end overflow-hidden rounded-xl bg-primary">
          <span className="h-3.5 w-full" style={{ background: 'repeating-linear-gradient(135deg, #f5b301 0 6px, #1b1f24 6px 12px)' }} />
        </span>
        <p className="text-sm font-bold leading-snug">工事・請負<br />プロジェクト管理</p>
      </div>
      <div className="rounded-xl border bg-card p-5">
        <h1 className="mb-3 text-lg font-bold">{title}</h1>
        {children}
      </div>
    </div>
  </main>
);

export const LoginPage = () => {
  const needsSetup = useStore((s) => s.needsSetup);
  const current = useUser();
  const [linkCode] = useState(joinCodeFromUrl);
  const [code, setCode] = useState(formatCode(linkCode));
  const [setupCode, setSetupCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (needsSetup) await api.post('/api/auth/setup', { code: setupCode, name });
      else await api.post('/api/auth/join', { code });
      // 使い終わったコードを、アドレス欄と履歴に残さない
      window.location.replace('#/');
      await boot();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ログインできませんでした');
    } finally {
      setBusy(false);
    }
  };

  if (needsSetup) {
    return (
      <Frame title="最初の管理者を登録">
        <p className="mb-4 text-sm text-muted-foreground">サーバーに登録した初期設定コードを入力してください。管理者を登録すると、このコードは使えなくなります。</p>
        <form onSubmit={submit} className="space-y-4">
          <Field label="あなたの名前" required>{(p) => <Input {...p} autoFocus required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}</Field>
          <Field label="初期設定コード" required error={error}>{(p) => <Input {...p} required type="password" autoComplete="off" value={setupCode} onChange={(e) => setSetupCode(e.target.value)} />}</Field>
          <Button type="submit" variant="primary" className="w-full" disabled={busy}><ShieldCheck />管理者として始める</Button>
        </form>
      </Frame>
    );
  }

  return (
    <Frame title={linkCode ? 'この端末で使い始める' : 'ログイン'}>
      <p className="mb-4 text-sm text-muted-foreground">
        {linkCode
          ? 'この招待リンクは1回だけ使えます。ふだん使う自分の端末で押してください。'
          : '管理者から届いた招待リンクを開くか、招待コードを入力してください。お持ちでない方は管理者に頼んでください。'}
      </p>
      {current && <p className="mb-4 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">いまは{current.name}さんとして使っています。続けると切り替わります。</p>}
      <form onSubmit={submit} className="space-y-4">
        <Field label="招待コード" error={error}>
          {(p) => (
            <Input
              {...p}
              autoFocus={!linkCode}
              required
              value={code}
              onChange={(e) => setCode(formatCode(e.target.value))}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              className="text-center font-mono tracking-wider"
            />
          )}
        </Field>
        <Button type="submit" variant="primary" className="w-full" disabled={busy || code.length < 19}><KeyRound />{linkCode ? '使い始める' : 'ログイン'}</Button>
        {current && <Button className="w-full" onClick={() => window.location.replace('#/')}>切り替えずに戻る</Button>}
      </form>
    </Frame>
  );
};

export const ConnectionPage = () => (
  <Frame title="サーバーに接続できません">
    <p className="mb-4 text-sm text-muted-foreground">電波の良い場所で、もう一度お試しください。</p>
    <Button variant="primary" className="w-full" onClick={() => void boot()}>もう一度つなぐ</Button>
  </Frame>
);
