import { FormEvent, useEffect, useState } from 'react';
import { ListChecks, MessageSquare, Trash2 } from 'lucide-react';
import { cn } from '../../lib/cn';
import { addChecklistItem, addComment, deleteChecklistItem, deleteComment, toggleChecklistItem, useIsAdmin, useStore, useUser } from '../../store/useStore';
import { Button } from '../ui/button';
import { Section } from '../ui/display';
import { Input, Textarea } from '../ui/form';

const AUTHOR_KEY = 'ongoing-projects.commentAuthorName';

export const Checklist = ({ projectId }: { projectId: string }) => {
  const items = useStore((s) => s.checklists[projectId]) ?? [];
  const isAdmin = useIsAdmin();
  const [content, setContent] = useState('');
  const done = items.filter((i) => i.isDone).length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    addChecklistItem(projectId, content.trim());
    setContent('');
  };

  return (
    <Section title={<><ListChecks className="h-4 w-4 text-muted-foreground" />チェックリスト{items.length > 0 && <span className="font-normal tabular-nums text-muted-foreground">{done}/{items.length}</span>}</>}>
      <ul className="mb-3 space-y-0.5">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-1">
            <label className="flex min-h-10 flex-1 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-muted md:min-h-8">
              <input type="checkbox" checked={item.isDone} onChange={() => toggleChecklistItem(item)} className="h-5 w-5 accent-[rgb(var(--primary))] md:h-4 md:w-4" />
              <span className={cn(item.isDone && 'text-muted-foreground line-through')}>{item.content}</span>
            </label>
            {isAdmin && <Button variant="ghost" size="icon-sm" onClick={() => deleteChecklistItem(item)} aria-label={`「${item.content}」を削除`}><Trash2 /></Button>}
          </li>
        ))}
        {items.length === 0 && <li className="text-sm text-muted-foreground">{isAdmin ? '準備物や確認事項を書いておけます' : 'チェック項目はありません'}</li>}
      </ul>
      {isAdmin && <form onSubmit={submit} className="flex gap-2">
        <Input value={content} onChange={(e) => setContent(e.target.value)} placeholder="例: 道路使用許可の確認" aria-label="チェック項目" />
        <Button type="submit" disabled={!content.trim()}>追加</Button>
      </form>}
    </Section>
  );
};

export const Comments = ({ projectId }: { projectId: string }) => {
  const comments = useStore((s) => s.comments[projectId]) ?? [];
  const user = useUser();
  const isAdmin = useIsAdmin();
  const [author, setAuthor] = useState(() => {
    try {
      return window.localStorage.getItem(AUTHOR_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [body, setBody] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(AUTHOR_KEY, author);
    } catch {
      // 名前を覚えられないだけなので続行する
    }
  }, [author]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    addComment(projectId, author.trim(), body.trim());
    setBody('');
  };

  return (
    <Section title={<><MessageSquare className="h-4 w-4 text-muted-foreground" />コメント</>}>
      <form onSubmit={submit} className="space-y-2">
        <Textarea rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder="現場への連絡や申し送り" aria-label="コメント" />
        <div className="flex gap-2">
          {user ? <span className="self-center text-sm text-muted-foreground">{user.name}として書き込む</span> : <Input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="名前（任意）" aria-label="名前" className="w-40" />}
          <Button type="submit" variant="primary" disabled={!body.trim()} className="ml-auto">送信</Button>
        </div>
      </form>
      <ul className="mt-3 divide-y">
        {comments.map((c) => (
          <li key={c.id} className="flex items-start gap-2 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">
                {c.authorName ?? '名前なし'}{'　'}
                {new Date(c.createdAt).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </p>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{c.body}</p>
            </div>
            {(isAdmin || c.authorId === user?.id) && <Button variant="ghost" size="icon-sm" onClick={() => deleteComment(c)} aria-label="コメントを削除"><Trash2 /></Button>}
          </li>
        ))}
      </ul>
    </Section>
  );
};
