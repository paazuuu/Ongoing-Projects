import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarPlus, ChevronLeft, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { ExternalPartner, Member, Vehicle, VehicleCategory } from '../types';
import { cn } from '../lib/cn';
import { formatRange, todayKey } from '../lib/dates';
import { newId } from '../lib/id';
import { isActiveOn, projectDateRange } from '../utils/availability';
import { getEventType } from '../utils/eventTypes';
import { VEHICLE_CATEGORIES, vehicleCategoryLabel } from '../utils/vehicles';
import { createPartner, saveMember, savePartner, saveVehicle, useActiveProjects, useStore } from '../store/useStore';
import { openEvent, toastUndo } from '../store/ui';
import { Button, buttonClass } from '../components/ui/button';
import { Badge, EmptyState, PageHeader, Section } from '../components/ui/display';
import { Field, Input, SearchInput, Segmented, Select, Textarea } from '../components/ui/form';
import { Modal } from '../components/ui/overlay';
import { MemberAvatar } from '../components/shared/member';
import { matchesMember } from '../components/shared/MemberPicker';
import { ProjectDot, StatusBadge } from '../components/shared/project';

const now = () => new Date().toISOString();

// ---- 共通 -------------------------------------------------------------------

interface MasterPageProps<T extends { id: string; isActive: boolean }> {
  title: string;
  addLabel: string;
  items: T[];
  matches: (item: T, keyword: string) => boolean;
  searchPlaceholder: string;
  onAdd: () => void;
  children: (items: T[]) => ReactNode;
}

const MasterPage = <T extends { id: string; isActive: boolean }>({ title, addLabel, items, matches, searchPlaceholder, onAdd, children }: MasterPageProps<T>) => {
  const [keyword, setKeyword] = useState('');
  const [scope, setScope] = useState<'active' | 'deleted'>('active');
  const inScope = items.filter((i) => i.isActive === (scope === 'active'));
  const visible = inScope.filter((i) => matches(i, keyword));
  const deletedCount = items.length - items.filter((i) => i.isActive).length;

  return (
    <>
      <PageHeader title={<>{title}<span className="ml-2 text-sm font-normal tabular-nums text-muted-foreground">{items.length - deletedCount}</span></>}>
        <Button variant="primary" onClick={onAdd}><Plus />{addLabel}</Button>
      </PageHeader>
      <div className="flex flex-wrap items-center gap-2 border-b bg-card px-4 py-2 md:px-6">
        <SearchInput value={keyword} onChange={setKeyword} placeholder={searchPlaceholder} className="w-full sm:w-72" />
        {deletedCount > 0 && (
          <Segmented label="表示" value={scope} onChange={setScope} options={[{ value: 'active', label: '使用中' }, { value: 'deleted', label: `削除済み ${deletedCount}` }]} />
        )}
      </div>
      <div className="p-4 md:p-6">
        {visible.length > 0 ? (
          <ul className="divide-y rounded-xl border bg-card">{children(visible)}</ul>
        ) : (
          <EmptyState title={keyword ? '条件に合うものがありません' : scope === 'deleted' ? '削除済みはありません' : 'まだ登録がありません'} action={!keyword && scope === 'active' && <Button onClick={onAdd}><Plus />{addLabel}</Button>} />
        )}
      </div>
    </>
  );
};

const RowActions = ({ name, isActive, onEdit, onToggle }: { name: string; isActive: boolean; onEdit: () => void; onToggle: () => void }) =>
  isActive ? (
    <span className="flex shrink-0">
      <Button variant="ghost" size="icon-sm" onClick={onEdit} aria-label={`${name}を編集`}><Pencil /></Button>
      <Button variant="ghost" size="icon-sm" onClick={onToggle} aria-label={`${name}を削除`}><Trash2 /></Button>
    </span>
  ) : (
    <Button size="sm" onClick={onToggle}><RotateCcw />復元</Button>
  );

const toggleActive = <T extends { name: string; isActive: boolean }>(item: T, save: (item: T) => void): void => {
  save({ ...item, isActive: !item.isActive });
  toastUndo(`「${item.name}」を${item.isActive ? '削除' : '復元'}しました`, () => save(item));
};

const EditorFooter = ({ formId, onClose, isNew }: { formId: string; onClose: () => void; isNew: boolean }) => (
  <>
    <Button onClick={onClose}>やめる</Button>
    <Button variant="primary" type="submit" form={formId}>{isNew ? '登録' : '変更を保存'}</Button>
  </>
);

// ---- 作業員 -----------------------------------------------------------------

const TagInput = ({ label, values, onChange, suggestions, placeholder }: { label: string; values: string[]; onChange: (values: string[]) => void; suggestions: string[]; placeholder: string }) => {
  const [text, setText] = useState('');
  const listId = `tags-${label}`;
  const add = () => {
    // 「玉掛け、足場」のようにまとめて書いても1つずつに分ける
    const parts = text.split(/[、,]/).map((s) => s.trim()).filter(Boolean);
    if (parts.length) onChange([...new Set([...values, ...parts])]);
    setText('');
  };
  return (
    <Field label={label}>
      {(props) => (
        <div>
          <div className="flex gap-2">
            <Input
              {...props}
              list={listId}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onBlur={add}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  add();
                }
              }}
              placeholder={placeholder}
            />
            <Button onClick={add} disabled={!text.trim()}>追加</Button>
          </div>
          <datalist id={listId}>{suggestions.filter((s) => !values.includes(s)).map((s) => <option key={s} value={s} />)}</datalist>
          {values.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {values.map((v) => (
                <li key={v} className="inline-flex items-center rounded-lg bg-muted pl-2.5 text-sm">
                  {v}
                  <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`${v}を外す`} className="flex h-9 w-9 items-center justify-center text-muted-foreground hover:text-danger md:h-7 md:w-7"><X className="h-3.5 w-3.5" /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Field>
  );
};

const blankMember = (): Member => ({
  id: newId('member'), name: '', team: '', qualifications: [], availableHours: { start: '08:00', end: '18:00' },
  availableAreas: [], notes: '', isActive: true, createdAt: now(), updatedAt: now(),
});

const MemberEditor = ({ member, onClose }: { member: Member | null; onClose: () => void }) => {
  const members = useStore((s) => s.members);
  const [form, setForm] = useState<Member>(blankMember);
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => {
    if (member) setForm(member);
    setSubmitted(false);
  }, [member]);
  const isNew = !members.some((m) => m.id === form.id);
  const set = (patch: Partial<Member>) => setForm((f) => ({ ...f, ...patch }));
  const unique = (key: 'qualifications' | 'availableAreas') => [...new Set(members.flatMap((m) => m[key]))];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!form.name.trim() || !form.team.trim()) return;
    saveMember({ ...form, name: form.name.trim(), team: form.team.trim() });
    onClose();
  };

  return (
    <Modal open={Boolean(member)} onOpenChange={(open) => !open && onClose()} title={isNew ? '作業員を登録' : '作業員を編集'} footer={<EditorFooter formId="member-form" onClose={onClose} isNew={isNew} />}>
      <form id="member-form" onSubmit={submit} noValidate className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="氏名" required hint="姓と名の間を空けてください" error={submitted && !form.name.trim() ? '氏名を入力してください' : ''}>{(p) => <Input {...p} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="例: 山田 太郎" />}</Field>
          <Field label="班・所属" required error={submitted && !form.team.trim() ? '班・所属を入力してください' : ''}>{(p) => <><Input {...p} list="teams" value={form.team} onChange={(e) => set({ team: e.target.value })} placeholder="例: 東京工事1課" /><datalist id="teams">{[...new Set(members.map((m) => m.team))].map((t) => <option key={t} value={t} />)}</datalist></>}</Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="稼働できる時間（始）">{(p) => <Input {...p} type="time" value={form.availableHours.start} onChange={(e) => e.target.value && set({ availableHours: { ...form.availableHours, start: e.target.value } })} />}</Field>
          <Field label="（終）">{(p) => <Input {...p} type="time" value={form.availableHours.end} onChange={(e) => e.target.value && set({ availableHours: { ...form.availableHours, end: e.target.value } })} />}</Field>
        </div>
        <TagInput label="保有資格" values={form.qualifications} onChange={(qualifications) => set({ qualifications })} suggestions={unique('qualifications')} placeholder="例: 玉掛け" />
        <TagInput label="対応エリア" values={form.availableAreas} onChange={(availableAreas) => set({ availableAreas })} suggestions={unique('availableAreas')} placeholder="例: 東京都" />
        <Field label="備考">{(p) => <Textarea {...p} rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="例: 宿泊不可、早朝対応可能" />}</Field>
      </form>
    </Modal>
  );
};

export const MembersPage = () => {
  const members = useStore((s) => s.members);
  const projects = useActiveProjects();
  const events = useStore((s) => s.calendarEvents);
  const [editing, setEditing] = useState<Member | null>(null);
  const today = todayKey();

  const todayOf = (m: Member) => {
    const project = projects.find((p) => p.assignedMembers.includes(m.id) && isActiveOn(p, today));
    if (project) return <span className="flex items-center gap-1.5"><ProjectDot projectId={project.id} />{project.name}</span>;
    const event = events.find((e) => e.date === today && e.memberIds.includes(m.id));
    return event ? <span className="text-muted-foreground">{getEventType(event.eventType)?.label ?? event.title}</span> : <Badge tone="ok">今日は空き</Badge>;
  };

  return (
    <>
      <MasterPage title="作業員" addLabel="作業員を登録" items={members} matches={matchesMember} searchPlaceholder="氏名・班・資格・エリアで探す" onAdd={() => setEditing(blankMember())}>
        {(list) => list.map((m) => (
          <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
            <Link to={`/members/${m.id}`} className="grid min-w-0 flex-1 items-center gap-x-4 gap-y-1 md:grid-cols-[14rem_1fr_16rem]">
              <span className="flex min-w-0 items-center gap-3">
                <MemberAvatar member={m} />
                <span className="min-w-0"><span className="block truncate font-medium">{m.name}</span><span className="block truncate text-xs text-muted-foreground">{m.team}</span></span>
              </span>
              <span className="min-w-0 text-sm">
                <span className="block truncate">{m.qualifications.join('・') || <span className="text-muted-foreground">資格の登録なし</span>}</span>
                <span className="block truncate text-xs text-muted-foreground">{m.availableHours.start}〜{m.availableHours.end}　{m.availableAreas.join('・')}</span>
              </span>
              <span className="truncate text-sm">{m.isActive && todayOf(m)}</span>
            </Link>
            <RowActions name={m.name} isActive={m.isActive} onEdit={() => setEditing(m)} onToggle={() => toggleActive(m, saveMember)} />
          </li>
        ))}
      </MasterPage>
      <MemberEditor member={editing} onClose={() => setEditing(null)} />
    </>
  );
};

export const MemberDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const member = useStore((s) => s.members.find((m) => m.id === id));
  const projects = useActiveProjects();
  const events = useStore((s) => s.calendarEvents);
  const [editing, setEditing] = useState<Member | null>(null);

  if (!member) return <EmptyState title="この作業員は見つかりません" action={<Link to="/members" className={buttonClass()}>作業員の一覧へ</Link>} />;

  const today = todayKey();
  const mine = projects.filter((p) => p.assignedMembers.includes(member.id)).sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = mine.filter((p) => projectDateRange(p).end >= today);
  const past = mine.filter((p) => projectDateRange(p).end < today).reverse();
  const myEvents = events.filter((e) => e.memberIds.includes(member.id) && e.date >= today).sort((a, b) => a.date.localeCompare(b.date));

  const projectList = (list: typeof mine) => list.map((p) => {
    const r = projectDateRange(p);
    return (
      <Link key={p.id} to={`/projects/${p.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-muted/60">
        <span className="w-40 text-sm tabular-nums">{formatRange(r.start, r.end)}</span>
        <ProjectDot projectId={p.id} className="h-5" />
        <span className="min-w-0 flex-1 basis-48 truncate text-sm font-medium">{p.name}</span>
        <span className="text-sm text-muted-foreground">{p.location}</span>
        <StatusBadge status={p.workflowStatus} />
      </Link>
    );
  });

  return (
    <>
      <PageHeader title={member.name} back={<Button variant="ghost" size="icon-sm" className="-ml-2" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/members'))} aria-label="戻る"><ChevronLeft /></Button>}>
        {member.isActive ? (
          <>
            <Button onClick={() => openEvent({ memberIds: [member.id] })}><CalendarPlus />休みを入れる</Button>
            <Button onClick={() => setEditing(member)}><Pencil />編集</Button>
          </>
        ) : <Button onClick={() => toggleActive(member, saveMember)}><RotateCcw />復元</Button>}
      </PageHeader>
      <div className="mx-auto grid max-w-5xl gap-4 p-4 md:p-6 lg:grid-cols-[18rem_1fr]">
        <Section title="情報" className="self-start">
          <div className="mb-4 flex items-center gap-3">
            <MemberAvatar member={member} size="lg" />
            <div><p className="font-bold">{member.name}</p><p className="text-sm text-muted-foreground">{member.team}</p>{!member.isActive && <Badge tone="danger">削除済み</Badge>}</div>
          </div>
          <dl className="space-y-3 text-sm">
            <div><dt className="text-xs text-muted-foreground">保有資格</dt><dd className="mt-1 flex flex-wrap gap-1">{member.qualifications.length ? member.qualifications.map((q) => <Badge key={q} tone="primary">{q}</Badge>) : 'なし'}</dd></div>
            <div><dt className="text-xs text-muted-foreground">稼働できる時間</dt><dd className="tabular-nums">{member.availableHours.start}〜{member.availableHours.end}</dd></div>
            <div><dt className="text-xs text-muted-foreground">対応エリア</dt><dd>{member.availableAreas.join('・') || '指定なし'}</dd></div>
            {member.notes && <div><dt className="text-xs text-muted-foreground">備考</dt><dd>{member.notes}</dd></div>}
          </dl>
        </Section>
        <div className="min-w-0 space-y-4">
          <Section title={`これからの案件 ${upcoming.length}件`} bodyClassName={upcoming.length ? 'divide-y p-0' : ''}>
            {upcoming.length ? projectList(upcoming) : <p className="text-sm text-muted-foreground">配置されている案件はありません</p>}
          </Section>
          {myEvents.length > 0 && (
            <Section title="休み・予定" bodyClassName="divide-y p-0">
              {myEvents.map((e) => (
                <button key={e.id} type="button" onClick={() => openEvent({ event: e })} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-muted/60">
                  <span className="w-40 tabular-nums">{formatRange(e.date, e.date)}</span>
                  <span aria-hidden className="h-5 w-1 rounded-full" style={{ backgroundColor: e.color }} />
                  {e.title}
                </button>
              ))}
            </Section>
          )}
          {past.length > 0 && <Section title={`過去の案件 ${past.length}件`} bodyClassName="divide-y p-0">{projectList(past.slice(0, 20))}</Section>}
        </div>
      </div>
      <MemberEditor member={editing} onClose={() => setEditing(null)} />
    </>
  );
};

// ---- 協力業者 ---------------------------------------------------------------

export const PartnersPage = () => {
  const partners = useStore((s) => s.externalPartners);
  const projects = useActiveProjects();
  const [editing, setEditing] = useState<ExternalPartner | 'new' | null>(null);
  const [name, setName] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const isNew = editing === 'new';
  const trimmed = name.trim();
  const duplicate = partners.some((p) => p.isActive && p.name === trimmed && p !== editing);
  const error = !trimmed ? '業者名を入力してください' : duplicate ? '同じ名前の業者が登録されています' : '';

  const open = (target: ExternalPartner | 'new') => {
    setEditing(target);
    setName(target === 'new' ? '' : target.name);
    setSubmitted(false);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (error || !editing) return;
    if (editing === 'new') createPartner(trimmed);
    else savePartner({ ...editing, name: trimmed });
    setEditing(null);
  };

  const upcoming = (id: string) => projects.filter((p) => projectDateRange(p).end >= todayKey() && p.externalPartners.some((a) => a.partnerId === id));

  return (
    <>
      <MasterPage title="協力業者" addLabel="業者を登録" items={partners} matches={(p, k) => p.name.toLowerCase().includes(k.trim().toLowerCase())} searchPlaceholder="業者名で探す" onAdd={() => open('new')}>
        {(list) => list.map((p) => {
          const jobs = upcoming(p.id);
          return (
            <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
                <p className="font-medium sm:w-64">{p.name}</p>
                <p className="truncate text-sm text-muted-foreground">{jobs.length ? jobs.map((j) => j.name).join('、') : 'これからの手配なし'}</p>
              </div>
              <RowActions name={p.name} isActive={p.isActive} onEdit={() => open(p)} onToggle={() => toggleActive(p, savePartner)} />
            </li>
          );
        })}
      </MasterPage>
      <Modal open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={isNew ? '協力業者を登録' : '協力業者を編集'} footer={<EditorFooter formId="partner-form" onClose={() => setEditing(null)} isNew={isNew} />}>
        <form id="partner-form" onSubmit={submit} noValidate>
          <Field label="業者名" required error={submitted ? error : ''}>{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="例: 田中建設" />}</Field>
        </form>
      </Modal>
    </>
  );
};

// ---- 車両 -------------------------------------------------------------------

const blankVehicle = (): Vehicle => ({ id: newId('vehicle'), name: '', category: 'sales', plateNumber: '', notes: '', isActive: true, createdAt: now(), updatedAt: now() });

export const VehiclesPage = () => {
  const vehicles = useStore((s) => s.vehicles);
  const projects = useActiveProjects();
  const [form, setForm] = useState<Vehicle | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const isNew = form ? !vehicles.some((v) => v.id === form.id) : false;
  const set = (patch: Partial<Vehicle>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const open = (v: Vehicle) => {
    setForm(v);
    setSubmitted(false);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!form?.name.trim()) return;
    saveVehicle({ ...form, name: form.name.trim(), plateNumber: form.plateNumber?.trim() || undefined, notes: form.notes?.trim() || undefined });
    setForm(null);
  };

  return (
    <>
      <MasterPage title="車両" addLabel="車両を登録" items={vehicles} matches={(v, k) => `${v.name} ${vehicleCategoryLabel(v.category)} ${v.plateNumber ?? ''}`.toLowerCase().includes(k.trim().toLowerCase())} searchPlaceholder="車両名・区分・車番で探す" onAdd={() => open(blankVehicle())}>
        {(list) => list.map((v) => {
          const inUse = projects.find((p) => p.assignedVehicleIds?.includes(v.id) && isActiveOn(p, todayKey()));
          return (
            <li key={v.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className={cn('grid min-w-0 flex-1 items-center gap-x-4 gap-y-0.5 text-sm sm:grid-cols-[12rem_7rem_11rem_1fr]')}>
                <span className="text-base font-medium md:text-sm">{v.name}</span>
                <span><Badge>{vehicleCategoryLabel(v.category)}</Badge></span>
                <span className="tabular-nums">{v.plateNumber || <span className="text-muted-foreground">車番なし</span>}</span>
                <span className="truncate text-muted-foreground">{[v.isActive && (inUse ? `今日: ${inUse.name}` : '今日は空き'), v.notes].filter(Boolean).join('　')}</span>
              </div>
              <RowActions name={v.name} isActive={v.isActive} onEdit={() => open(v)} onToggle={() => toggleActive(v, saveVehicle)} />
            </li>
          );
        })}
      </MasterPage>
      <Modal open={form !== null} onOpenChange={(o) => !o && setForm(null)} title={isNew ? '車両を登録' : '車両を編集'} footer={<EditorFooter formId="vehicle-form" onClose={() => setForm(null)} isNew={isNew} />}>
        {form && (
          <form id="vehicle-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
            <Field label="車両名" required error={submitted && !form.name.trim() ? '車両名を入力してください' : ''}>{(p) => <Input {...p} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="例: 営業1号車" />}</Field>
            <Field label="区分">{(p) => <Select {...p} className="w-full" value={form.category} onChange={(e) => set({ category: e.target.value as VehicleCategory })}>{VEHICLE_CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</Select>}</Field>
            <Field label="車番" className="sm:col-span-2">{(p) => <Input {...p} value={form.plateNumber ?? ''} onChange={(e) => set({ plateNumber: e.target.value })} placeholder="例: 大阪 300 あ 12-34" />}</Field>
            <Field label="備考" className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} value={form.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} placeholder="例: 4名乗車可" />}</Field>
          </form>
        )}
      </Modal>
    </>
  );
};
