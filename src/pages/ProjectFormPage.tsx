import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useBlocker, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, TriangleAlert } from 'lucide-react';
import { ExternalPartnerAssignment, PartnerKind, Project, ProjectPriority } from '../types';
import { cn } from '../lib/cn';
import { eachDay, formatRange, isDateKey, todayKey } from '../lib/dates';
import { getMemberAvailability } from '../utils/availability';
import { createPartner, newProject, saveProject, useActiveMembers, useActiveProjects, useStore } from '../store/useStore';
import { toastUndo } from '../store/ui';
import { toast } from 'sonner';
import { Button, buttonClass } from '../components/ui/button';
import { EmptyState, PageHeader } from '../components/ui/display';
import { Field, Input, Segmented, Select, Textarea } from '../components/ui/form';
import { Confirm } from '../components/ui/overlay';
import { LabelPicker } from '../components/shared/LabelPicker';

interface FormState {
  name: string;
  jobNo: string;
  customerName: string;
  salesRep: string;
  orderType: string;
  date: string;
  endDate: string;
  start: string;
  end: string;
  location: string;
  workContent: string;
  requiredMembers: string; // 入力途中の空欄を許すため文字列で持つ
  notes: string;
  priority: ProjectPriority;
  labelIds: string[];
  externalPartners: ExternalPartnerAssignment[];
}

const toForm = (p: Project | undefined, date: string): FormState => ({
  name: p?.name ?? '',
  jobNo: p?.jobNo ?? '',
  customerName: p?.customerName ?? '',
  salesRep: p?.salesRep ?? '',
  orderType: p?.orderType ?? '',
  date,
  endDate: p?.endDate && p.endDate > date ? p.endDate : date,
  start: p?.workTime.start ?? '08:00',
  end: p?.workTime.end ?? '17:00',
  location: p?.location ?? '',
  workContent: p?.workContent ?? '',
  requiredMembers: String(p?.requiredMembers ?? 1),
  notes: p?.notes ?? '',
  priority: p?.priority ?? 'medium',
  labelIds: p?.labelIds ?? [],
  externalPartners: p?.externalPartners ?? [],
});

const Group = ({ title, id, children }: { title: string; id?: string; children: ReactNode }) => (
  <fieldset id={id} className="scroll-mt-4 rounded-xl border bg-card p-4 md:p-5">
    <legend className="float-left mb-4 w-full text-sm font-bold">{title}</legend>
    <div className="clear-both grid gap-4 sm:grid-cols-2">{children}</div>
  </fieldset>
);

const PartnerCard = ({ value, name, onChange, onRemove }: { value: ExternalPartnerAssignment; name: string; onChange: (patch: Partial<ExternalPartnerAssignment>) => void; onRemove: () => void }) => {
  const isVehicle = value.kind === 'hired_vehicle';
  return (
    <div className="rounded-lg border p-3 sm:col-span-2">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <span className="mr-auto font-medium">{name}</span>
        <Segmented<PartnerKind>
          label={`${name}の区分`}
          value={value.kind ?? 'subcontractor'}
          onChange={(kind) => onChange({ kind })}
          options={[{ value: 'subcontractor', label: '下請' }, { value: 'hired_vehicle', label: '傭車' }]}
        />
        <Button variant="ghost" size="icon-sm" onClick={onRemove} aria-label={`${name}を外す`}><Trash2 /></Button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label={isVehicle ? '台数' : '人数'}>
          {(p) => <Input {...p} type="number" inputMode="numeric" min={1} value={value.memberCount || ''} onChange={(e) => onChange({ memberCount: Math.max(0, parseInt(e.target.value, 10) || 0) })} />}
        </Field>
        <Field label={isVehicle ? '氏名（運転手）' : '代表者名'}>
          {(p) => <Input {...p} value={value.representativeName} onChange={(e) => onChange({ representativeName: e.target.value })} />}
        </Field>
        <Field label="始">{(p) => <Input {...p} type="time" value={value.startTime ?? ''} onChange={(e) => onChange({ startTime: e.target.value })} />}</Field>
        <Field label="終">{(p) => <Input {...p} type="time" value={value.endTime ?? ''} onChange={(e) => onChange({ endTime: e.target.value })} />}</Field>
        {isVehicle && (
          <>
            <Field label="車番">{(p) => <Input {...p} value={value.vehicleNumber ?? ''} onChange={(e) => onChange({ vehicleNumber: e.target.value })} placeholder="例: 8735" />}</Field>
            <Field label="車種">{(p) => <Input {...p} value={value.vehicleType ?? ''} onChange={(e) => onChange({ vehicleType: e.target.value })} placeholder="例: 25t/RC" />}</Field>
          </>
        )}
      </div>
    </div>
  );
};

const ProjectForm = ({ project, source, initialDate }: { project?: Project; source?: Project; initialDate: string }) => {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const projects = useActiveProjects();
  const allProjects = useStore((s) => s.projects);
  const members = useActiveMembers();
  const events = useStore((s) => s.calendarEvents);
  const partners = useStore((s) => s.externalPartners);

  const initial = useMemo(() => toForm(project ?? source, initialDate), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [partnerName, setPartnerName] = useState('');
  const savedRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));
  const isDirty = JSON.stringify(form) !== JSON.stringify(initial);

  const blocker = useBlocker(({ currentLocation, nextLocation }) => isDirty && !savedRef.current && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (!savedRef.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  const required = parseInt(form.requiredMembers, 10);
  const errors: Record<string, string> = {
    name: form.name.trim() ? '' : '案件名を入力してください',
    date: form.date ? '' : '開始日を選んでください',
    endDate: form.endDate && form.endDate < form.date ? '終了日は開始日以降にしてください' : '',
    location: form.location.trim() ? '' : '作業場所を入力してください',
    required: required >= 1 ? '' : '1以上の人数を入力してください',
    time: form.start && form.end && form.start !== form.end ? '' : '開始と終了の時刻を入力してください',
  };
  const show = (key: string) => (submitted ? errors[key] : '');

  const range = { start: form.date, end: form.endDate > form.date ? form.endDate : form.date };
  const dayCount = form.date ? eachDay(range.start, range.end).length : 0;

  // 日程を変えると、配置済みの人が別の案件や休みと重なることがある
  const clashes = (project?.assignedMembers ?? []).flatMap((id) => {
    const member = members.find((m) => m.id === id);
    if (!member || !form.date) return [];
    const a = getMemberAvailability(id, range, projects, events, project?.id);
    return a.available ? [] : [{ id, text: `${member.name}さん: ${a.reason}` }];
  });

  const history = (key: 'customerName' | 'salesRep' | 'orderType' | 'location') =>
    [...new Set(allProjects.map((p) => p[key]).filter((v): v is string => Boolean(v)))];

  const setStartDate = (date: string) =>
    // 終了日は基本「当日」。先の日付を自分で選んでいるときだけ、そのまま残す
    setForm((f) => ({ ...f, date, endDate: f.endDate > f.date && f.endDate >= date ? f.endDate : date }));

  const addPartner = (partnerId: string) =>
    set({ externalPartners: [...form.externalPartners, { partnerId, kind: 'subcontractor', memberCount: 1, representativeName: '' }] });

  const addNewPartner = () => {
    const name = partnerName.trim();
    if (!name) return;
    const partner = partners.find((p) => p.isActive && p.name === name) ?? createPartner(name);
    if (!form.externalPartners.some((a) => a.partnerId === partner.id)) addPartner(partner.id);
    setPartnerName('');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) {
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const text = (v: string) => v.trim() || undefined;
    const data = {
      name: form.name.trim(),
      jobNo: text(form.jobNo),
      customerName: text(form.customerName),
      salesRep: text(form.salesRep),
      orderType: text(form.orderType),
      date: form.date,
      endDate: range.end > range.start ? range.end : undefined,
      workTime: { start: form.start, end: form.end },
      location: form.location.trim(),
      workContent: form.workContent.trim(),
      requiredMembers: required,
      notes: form.notes.trim(),
      priority: form.priority,
      labelIds: form.labelIds,
      externalPartners: form.externalPartners.map((a) => ({ ...a, memberCount: Math.max(1, a.memberCount) })),
    };
    savedRef.current = true;
    if (project) {
      const latest = projects.find((p) => p.id === project.id) ?? project;
      saveProject({ ...latest, ...data });
      toastUndo('案件を更新しました', () => saveProject(latest));
      navigate(-1);
    } else {
      const created = newProject({ ...data, workflowStatus: 'todo', assignedMembers: [] });
      saveProject(created);
      toast.success('案件を作りました。続けて作業員を配置できます');
      navigate(`/projects/${created.id}`, { replace: true });
    }
  };

  const availablePartners = partners.filter((p) => p.isActive && !form.externalPartners.some((a) => a.partnerId === p.id));

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      <PageHeader title={project ? '案件を編集' : source ? '案件を写して作る' : '案件を作る'} />
      {(['customerName', 'salesRep', 'orderType', 'location'] as const).map((key) => (
        <datalist key={key} id={`history-${key}`}>{history(key).map((v) => <option key={v} value={v} />)}</datalist>
      ))}

      <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
        <Group title="案件">
          <Field label="案件名" required error={show('name')} className="sm:col-span-2">
            {(p) => <Input {...p} autoFocus={!project} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="例: ○○ビル 内装改修工事" />}
          </Field>
          <Field label="JOB No.">{(p) => <Input {...p} value={form.jobNo} onChange={(e) => set({ jobNo: e.target.value })} placeholder="例: 9866" />}</Field>
          <Field label="顧客名">{(p) => <Input {...p} list="history-customerName" value={form.customerName} onChange={(e) => set({ customerName: e.target.value })} />}</Field>
          <Field label="営業担当">{(p) => <Input {...p} list="history-salesRep" value={form.salesRep} onChange={(e) => set({ salesRep: e.target.value })} />}</Field>
          <Field label="発注形態">{(p) => <Input {...p} list="history-orderType" value={form.orderType} onChange={(e) => set({ orderType: e.target.value })} placeholder="例: 常傭 / 一式請負 / 応援" />}</Field>
        </Group>

        <Group title="日程と人数">
          <Field label="開始日" required error={show('date')}>{(p) => <Input {...p} type="date" value={form.date} onChange={(e) => setStartDate(e.target.value)} />}</Field>
          <Field label="終了日" error={errors.endDate} hint={dayCount > 1 ? `${dayCount}日間` : '1日で終わるなら、このままで大丈夫です'}>
            {(p) => <Input {...p} type="date" min={form.date} value={form.endDate} onChange={(e) => set({ endDate: e.target.value || form.date })} />}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="始業" required error={show('time')}>{(p) => <Input {...p} type="time" value={form.start} onChange={(e) => set({ start: e.target.value })} />}</Field>
            <Field label="終業" required hint={form.end && form.end < form.start ? '翌日の朝まで（夜勤）' : ''}>{(p) => <Input {...p} type="time" value={form.end} onChange={(e) => set({ end: e.target.value })} />}</Field>
          </div>
          <Field label="必要人数" required error={show('required')} hint="社員・下請・傭車を合わせた人数">
            {(p) => <Input {...p} type="number" inputMode="numeric" min={1} value={form.requiredMembers} onChange={(e) => set({ requiredMembers: e.target.value })} className="w-28" />}
          </Field>
          {clashes.length > 0 && (
            <div role="alert" className="rounded-lg bg-warn-soft p-3 text-sm text-warn sm:col-span-2">
              <p className="flex items-center gap-2 font-bold"><TriangleAlert className="h-4 w-4" />{formatRange(range.start, range.end)} にすると、配置済みの人の予定と重なります</p>
              <ul className="mt-1 list-inside list-disc">{clashes.map((c) => <li key={c.id}>{c.text}</li>)}</ul>
            </div>
          )}
        </Group>

        <Group title="現場">
          <Field label="作業場所" required error={show('location')} className="sm:col-span-2" hint="都道府県から書くと、対応エリアの合う人を先に表示します">
            {(p) => <Input {...p} list="history-location" value={form.location} onChange={(e) => set({ location: e.target.value })} placeholder="例: 東京都中央区" />}
          </Field>
          <Field label="作業内容" className="sm:col-span-2">{(p) => <Textarea {...p} value={form.workContent} onChange={(e) => set({ workContent: e.target.value })} />}</Field>
          <Field label="備考" className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="例: 安全靴・ヘルメット必須" />}</Field>
          <div>
            <p className="mb-1.5 text-sm font-medium">優先度</p>
            <Segmented<ProjectPriority> label="優先度" value={form.priority} onChange={(priority) => set({ priority })} options={[{ value: 'high', label: '高' }, { value: 'medium', label: '中' }, { value: 'low', label: '低' }]} />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">ラベル</p>
            <LabelPicker selected={form.labelIds} onChange={(labelIds) => set({ labelIds })} />
          </div>
        </Group>

        <Group title="社外の戦力（下請・傭車）" id="external">
          {form.externalPartners.map((a) => (
            <PartnerCard
              key={a.partnerId}
              value={a}
              name={partners.find((p) => p.id === a.partnerId)?.name ?? '（削除された業者）'}
              onChange={(patch) => set({ externalPartners: form.externalPartners.map((x) => (x.partnerId === a.partnerId ? { ...x, ...patch } : x)) })}
              onRemove={() => set({ externalPartners: form.externalPartners.filter((x) => x.partnerId !== a.partnerId) })}
            />
          ))}
          <Field label="登録済みの業者から選ぶ">
            {(p) => (
              <Select {...p} className="w-full" value="" disabled={availablePartners.length === 0} onChange={(e) => e.target.value && addPartner(e.target.value)}>
                <option value="">{availablePartners.length ? '選んで追加' : '追加できる業者がありません'}</option>
                {availablePartners.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </Select>
            )}
          </Field>
          <Field label="新しい業者を登録して追加">
            {(p) => (
              <span className="flex gap-2">
                <Input
                  {...p}
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      addNewPartner();
                    }
                  }}
                  placeholder="業者名"
                />
                <Button onClick={addNewPartner} disabled={!partnerName.trim()}><Plus />追加</Button>
              </span>
            )}
          </Field>
        </Group>
      </div>

      <div className={cn('sticky bottom-0 border-t bg-card/95 px-4 py-3 backdrop-blur')}>
        <div className="mx-auto flex max-w-3xl items-center justify-end gap-2">
          {submitted && Object.values(errors).some(Boolean) && <p className="mr-auto text-sm font-medium text-danger">入力していない項目があります</p>}
          <Button onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/projects'))}>やめる</Button>
          <Button type="submit" variant="primary">{project ? '変更を保存' : '案件を作る'}</Button>
        </div>
      </div>

      <Confirm
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => !open && blocker.state === 'blocked' && blocker.reset()}
        title="入力した内容を捨てますか？"
        description="まだ保存していない変更があります。"
        confirmLabel="捨てて移動する"
        cancelLabel="入力に戻る"
        onConfirm={() => blocker.proceed?.()}
      />
    </form>
  );
};

export const ProjectFormPage = () => {
  const { id } = useParams();
  const [params] = useSearchParams();
  const projects = useActiveProjects();
  const project = id ? projects.find((p) => p.id === id) : undefined;
  const source = projects.find((p) => p.id === params.get('copy'));
  const date = params.get('date');

  if (id && !project) {
    return <EmptyState title="この案件は見つかりません" action={<Link to="/projects" className={buttonClass()}>案件一覧へ</Link>} />;
  }
  return <ProjectForm project={project} source={source} initialDate={project?.date ?? (isDateKey(date) ? date : todayKey())} />;
};
