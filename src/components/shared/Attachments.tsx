import { DragEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Download, Ellipsis, Eye, File, FileImage, FileSpreadsheet, FileText, LoaderCircle, Lock, Paperclip, Trash2, Upload, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Attachment, AttachmentVisibility } from '../../types';
import { cn } from '../../lib/cn';
import { attachmentUrl, changeVisibility, deleteAttachment, listAttachments, MAX_FILE_MB, uploadAttachment } from '../../store/attachments';
import { useIsAdmin, useStore, useUser } from '../../store/useStore';
import { Button, buttonClass } from '../ui/button';
import { Badge, Section } from '../ui/display';
import { Segmented } from '../ui/form';
import { Confirm, Menu, MenuItem, MenuSeparator, Modal } from '../ui/overlay';

const VIEWABLE_IMAGES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

const formatSize = (bytes: number): string =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))}KB` : `${(bytes / 1024 / 1024).toFixed(1)}MB`;

const iconFor = ({ mimeType, fileName }: Attachment) => {
  if (mimeType.startsWith('image/')) return FileImage;
  if (/\.(xlsx?|csv|ods)$/i.test(fileName)) return FileSpreadsheet;
  if (mimeType === 'application/pdf' || mimeType.startsWith('text/') || /\.docx?$/i.test(fileName)) return FileText;
  return File;
};

const startDownload = (url: string, name: string): void => {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
};

export const Attachments = ({ projectId }: { projectId: string }) => {
  const mode = useStore((s) => s.mode);
  const user = useUser();
  const isAdmin = useIsAdmin();
  const { hash } = useLocation();
  const [files, setFiles] = useState<Attachment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [visibility, setVisibility] = useState<AttachmentVisibility>('members');
  const [uploading, setUploading] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [viewing, setViewing] = useState<{ file: Attachment; url: string } | null>(null);
  const [deleting, setDeleting] = useState<Attachment | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const isOffline = mode === 'offline';
  const isLocal = mode === 'local';

  const load = useCallback(() => {
    setFailed(false);
    listAttachments(projectId).then(setFiles).catch(() => setFailed(true));
  }, [projectId]);

  useEffect(() => {
    if (!isOffline) load();
  }, [isOffline, load]);

  // 「資料を見る」から来たときは、ここまで送る
  useEffect(() => {
    if (hash === '#files' && (files || failed)) rootRef.current?.scrollIntoView({ block: 'start' });
  }, [hash, files, failed]);

  const upload = async (list: FileList | null) => {
    const selected = [...(list ?? [])];
    if (selected.length === 0 || isOffline) return;
    setUploading(selected.length);
    for (const file of selected) {
      try {
        const added = await uploadAttachment(projectId, file, visibility);
        setFiles((current) => [added, ...(current ?? [])]);
      } catch (error) {
        toast.error(`「${file.name}」を追加できませんでした: ${error instanceof Error ? error.message : ''}`);
      }
      setUploading((n) => n - 1);
    }
  };

  const open = async (file: Attachment) => {
    if (VIEWABLE_IMAGES.includes(file.mimeType)) {
      setViewing({ file, url: await attachmentUrl(file) });
    } else if (file.mimeType === 'application/pdf') {
      // 待ってから開くとポップアップとして止められるので、サーバーのときはすぐ開く
      const url = isLocal ? await attachmentUrl(file) : `/api/attachments/${file.id}/file`;
      window.open(url, '_blank', isLocal ? '' : 'noopener');
    } else {
      await download(file);
    }
  };

  const download = async (file: Attachment) => {
    const url = await attachmentUrl(file);
    startDownload(isLocal ? url : `${url}?download`, file.fileName);
    if (isLocal) setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const closeViewer = () => {
    if (viewing && isLocal) URL.revokeObjectURL(viewing.url);
    setViewing(null);
  };

  const toggleVisibility = async (file: Attachment) => {
    const next = file.visibility === 'admin' ? 'members' : 'admin';
    try {
      const updated = await changeVisibility(file, next);
      setFiles((current) => (current ?? []).map((f) => (f.id === file.id ? updated : f)));
      toast(next === 'admin' ? '管理者だけが見られるようにしました' : '案件のメンバーも見られるようにしました');
    } catch {
      toast.error('公開範囲を変えられませんでした');
    }
  };

  const remove = async (file: Attachment) => {
    try {
      await deleteAttachment(file.id);
      setFiles((current) => (current ?? []).filter((f) => f.id !== file.id));
      toast(`「${file.fileName}」を削除しました`);
    } catch {
      toast.error('削除できませんでした');
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    void upload(e.dataTransfer.files);
  };

  return (
    <div ref={rootRef} id="files" className="scroll-mt-4 lg:col-span-2">
      <Section
        title={<><Paperclip className="h-4 w-4 text-muted-foreground" />添付ファイル{files && files.length > 0 && <span className="font-normal tabular-nums text-muted-foreground">{files.length}</span>}</>}
        action={
          !isOffline && (
            <Button size="sm" variant="soft" onClick={() => inputRef.current?.click()} disabled={uploading > 0}>
              {uploading > 0 ? <LoaderCircle className="animate-spin" /> : <Upload />}
              {uploading > 0 ? `追加中（残り${uploading}）` : <><span className="sm:hidden">追加</span><span className="hidden sm:inline">ファイル・写真を追加</span></>}
            </Button>
          )
        }
        bodyClassName="p-0"
      >
        <input ref={inputRef} type="file" multiple hidden onChange={(e) => { void upload(e.target.files); e.target.value = ''; }} />
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={cn(dragOver && 'bg-accent')}
        >
          {isAdmin && !isOffline && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2.5 text-sm">
              <span className="text-muted-foreground">これから追加するファイルを見られる人</span>
              <Segmented<AttachmentVisibility>
                label="見られる人"
                value={visibility}
                onChange={setVisibility}
                options={[{ value: 'members', label: '案件のメンバー' }, { value: 'admin', label: '管理者のみ' }]}
              />
            </div>
          )}
          {isOffline && <p className="p-4 text-sm text-muted-foreground">添付ファイルは、サーバーに接続しているときに見られます</p>}
          {failed && <p className="flex items-center gap-3 p-4 text-sm text-danger">添付ファイルを読み込めませんでした<Button size="sm" onClick={load}>もう一度</Button></p>}
          {files?.length === 0 && (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              図面・現場写真・指示書などを置けます（1つ{MAX_FILE_MB}MBまで）
            </p>
          )}
          {files && files.length > 0 && (
            <ul className="divide-y">
              {files.map((f) => {
                const Icon = iconFor(f);
                const canDelete = isAdmin || (user !== null && f.uploadedBy === user.id);
                return (
                  <li key={f.id} className="flex items-center gap-1 pr-2">
                    <button type="button" onClick={() => void open(f)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left hover:bg-muted/60">
                      <Icon className="h-5 w-5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{f.fileName}</span>
                        <span className="block text-xs tabular-nums text-muted-foreground">
                          {formatSize(f.size)}・{new Date(f.createdAt).toLocaleDateString('ja-JP')}{f.uploadedByName && `・${f.uploadedByName}`}
                        </span>
                      </span>
                      {isAdmin && f.visibility === 'admin' && <Badge tone="warn" className="ml-auto"><Lock />管理者のみ</Badge>}
                    </button>
                    <Menu trigger={<Button variant="ghost" size="icon-sm" aria-label={`${f.fileName}の操作`}><Ellipsis /></Button>}>
                      <MenuItem icon={<Eye />} onSelect={() => void open(f)}>開く</MenuItem>
                      <MenuItem icon={<Download />} onSelect={() => void download(f)}>ダウンロード</MenuItem>
                      {isAdmin && !isOffline && (
                        <MenuItem icon={f.visibility === 'admin' ? <Users /> : <Lock />} onSelect={() => void toggleVisibility(f)}>
                          {f.visibility === 'admin' ? '案件のメンバーにも見せる' : '管理者だけにする'}
                        </MenuItem>
                      )}
                      {canDelete && !isOffline && (
                        <>
                          <MenuSeparator />
                          <MenuItem icon={<Trash2 />} danger onSelect={() => setDeleting(f)}>削除</MenuItem>
                        </>
                      )}
                    </Menu>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Section>

      <Modal
        open={viewing !== null}
        onOpenChange={(o) => !o && closeViewer()}
        title={viewing?.file.fileName ?? ''}
        className="md:max-w-4xl"
        footer={viewing && <button type="button" className={buttonClass()} onClick={() => void download(viewing.file)}><Download />ダウンロード</button>}
      >
        {viewing && <img src={viewing.url} alt={viewing.file.fileName} className="mx-auto max-h-[70dvh] object-contain" />}
      </Modal>
      <Confirm
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="ファイルを削除しますか？"
        description={`「${deleting?.fileName}」を削除します。元に戻せません。`}
        confirmLabel="削除する"
        onConfirm={() => deleting && void remove(deleting)}
      />
    </div>
  );
};
