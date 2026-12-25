import { ReactNode, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DragDropContext, Draggable, Droppable, DropResult } from '@hello-pangea/dnd';
import {
  Ban, Car, ChevronLeft, Copy, Crown, Ellipsis, GripVertical, MapPin, Pencil, Plus, Printer, Star, Trash2, TriangleAlert,
  UserPlus, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Member, Project, ProjectPriority, ProjectWorkflowStatus } from '../types';
import { cn } from '../lib/cn';
import { eachDay, formatFull, formatRange, formatShort } from '../lib/dates';
import {
  Availability, getMemberAvailability, getMemberCautions, getVehicleAvailability, projectDateRange,
} from '../utils/availability';
import { memberTime } from '../utils/conflicts';
import { ROLE_CODE_PRESETS } from '../utils/roleCodes';
import { headcount } from '../utils/staffing';
import { vehicleCategoryLabel } from '../utils/vehicles';
import { WORKFLOW_STATUSES, workflowStatusLabel } from '../utils/workflowStatus';
import {
  assignMember, loadProjectExtras, saveProject, swapMember, unassignMember, updateProject, useActiveMembers,
  useActiveProjects, useConflicts, useIsAdmin, useStore,
} from '../store/useStore';
import { toastUndo } from '../store/ui';
import { Button, buttonClass } from '../components/ui/button';
import { Badge, EmptyState, Section } from '../components/ui/display';
import { Input, SearchInput, Segmented, Select } from '../components/ui/form';
import { Menu, MenuItem, MenuSeparator, Modal } from '../components/ui/overlay';
import { LabelPicker } from '../components/shared/LabelPicker';
import { matchesMember } from '../components/shared/MemberPicker';
import { ContactIcon, LeaderIcon, MemberAvatar } from '../components/shared/member';
import { Attachments } from '../components/shared/Attachments';
import { Headcount, LabelTags, PriorityMark, ProjectDot, StatusBadge } from '../components/shared/project';
import { Checklist, Comments } from '../components/shared/ProjectNotes';

const Fact = ({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) => (
  <div className={wide ? 'col-span-2 lg:col-span-4' : ''}>
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 whitespace-pre-line text-sm">{children}</dd>
  </div>
);

interface Candidate {
  member: Member;
  availability: Availability;
  cautions: string[];
}

const useCandidates = (project: Project): { free: Candidate[]; busy: Candidate[] } => {
  const members = useActiveMembers();
  const projects = useActiveProjects();
  const events = useStore((s) => s.calendarEvents);
  const range = projectDateRange(project);
  const all = members
    .filter((m) => !project.assignedMembers.includes(m.id))
    .map((member) => ({
      member,
      availability: getMemberAvailability(member.id, range, projects, events, project.id),
      cautions: getMemberCautions(member, project),
    }));
  return {
    // 条件の合う人から順に出す
    free: all.filter((c) => c.availability.available).sort((a, b) => a.cautions.length - b.cautions.length),
    busy: all.filter((c) => !c.availability.available),
  };
};

const CandidateInfo = ({ candidate }: { candidate: Candidate }) => (
  <span className="min-w-0 flex-1">
    <span className="flex items-baseline gap-2">
      <span className="truncate text-sm font-medium">{candidate.member.name}</span>
      <span className="truncate text-xs text-muted-foreground">{candidate.member.team}</span>
    </span>
    {candidate.member.qualifications.length > 0 && (
      <span className="block truncate text-xs text-muted-foreground">{candidate.member.qualifications.join('・')}</span>
    )}
    {candidate.cautions.length > 0 && <span className="block text-xs text-warn">{candidate.cautions.join('・')}</span>}
  </span>
);

const BusyList = ({ list }: { list: Candidate[] }) =>
  list.length === 0 ? null : (
    <details className="mt-3 border-t pt-2" open={list.length <= 5}>
      <summary className="flex min-h-9 items-center gap-1.5 text-xs text-muted-foreground">
        <Ban className="h-3.5 w-3.5" />
        この日程では選べない人（{list.length}名）
      </summary>
      <ul>
        {list.map(({ member, availability }) => (
          <li key={member.id} aria-disabled className="flex items-center gap-3 rounded-lg px-2 py-2">
            <MemberAvatar member={member} size="sm" className="bg-muted text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-muted-foreground">{member.name}</span>
              <span className="block text-xs text-muted-foreground">{availability.reason}</span>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );

const CrewRow = ({ project, member, warning }: { project: Project; member: Member; warning?: string }) => {
  const time = memberTime(project, member.id);
  const isCustomTime = Boolean(project.memberTimes?.[member.id]);
  const isLead = project.leadMemberId === member.id;
  const isContact = project.contactMemberId === member.id;

  const setTime = (patch: Partial<typeof time>) =>
    updateProject(project.id, (p) => ({ memberTimes: { ...p.memberTimes, [member.id]: { ...memberTime(p, member.id), ...patch } } }));

  const setCode = (value: string) =>
    updateProject(project.id, (p) => ({ memberRoleCodes: { ...p.memberRoleCodes, [member.id]: value.slice(0, 8) } }));

  const remove = () => {
    const previous = project;
    unassignMember(project.id, member.id);
    toastUndo(`${member.name}さんを外しました`, () => saveProject(previous));
  };

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 md:flex-nowrap">
      <Link to={`/members/${member.id}`} className="flex min-w-0 flex-1 basis-40 items-center gap-2.5 hover:underline">
        <MemberAvatar member={member} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{member.name}</span>
          <span className={cn('block truncate text-xs', warning ? 'text-danger' : 'text-muted-foreground')}>{warning ?? member.team}</span>
        </span>
      </Link>

      <span className="flex items-center gap-1">
        <button
          type="button"
          aria-pressed={isLead}
          onClick={() => updateProject(project.id, { leadMemberId: isLead ? undefined : member.id })}
          className={cn('inline-flex h-10 items-center gap-1 rounded-lg border px-2 text-xs md:h-8', isLead ? 'border-warn bg-warn-soft font-bold text-warn' : 'text-muted-foreground hover:bg-muted')}
        >
          <Crown className="h-3.5 w-3.5" />
          リーダー
        </button>
        <button
          type="button"
          aria-pressed={isContact}
          onClick={() => updateProject(project.id, { contactMemberId: isContact ? undefined : member.id })}
          className={cn('inline-flex h-10 items-center gap-1 rounded-lg border px-2 text-xs md:h-8', isContact ? 'border-warn bg-warn-soft font-bold text-warn' : 'text-muted-foreground hover:bg-muted')}
        >
          <Star className={cn('h-3.5 w-3.5', isContact && 'fill-current')} />
          連絡係
        </button>
      </span>

      <span className="flex w-full items-center gap-2 md:w-auto">
        <Input
          list="role-codes"
          aria-label={`${member.name}の略号`}
          title="操配表に出る略号（幅・真・下・W・10t など）"
          placeholder="略号"
          maxLength={8}
          value={project.memberRoleCodes?.[member.id] ?? ''}
          onChange={(e) => setCode(e.target.value)}
          className="w-16 shrink-0 px-2 text-center"
        />
        <span className={cn('flex min-w-0 flex-1 items-center gap-1 md:flex-none', !isCustomTime && 'text-muted-foreground')}>
          <Input type="time" aria-label={`${member.name}の開始`} value={time.start} onChange={(e) => e.target.value && setTime({ start: e.target.value })} className={cn('time-compact min-w-0 px-2 text-center md:w-[5.5rem]', !isCustomTime && 'text-muted-foreground')} />
          〜
          <Input type="time" aria-label={`${member.name}の終了`} value={time.end} onChange={(e) => e.target.value && setTime({ end: e.target.value })} className={cn('time-compact min-w-0 px-2 text-center md:w-[5.5rem]', !isCustomTime && 'text-muted-foreground')} />
        </span>
        <Button variant="ghost" size="icon-sm" onClick={remove} aria-label={`${member.name}を外す`} className="ml-auto md:ml-0">
          <X />
        </Button>
      </span>
    </div>
  );
};

const Staffing = ({ project }: { project: Project }) => {
  const members = useActiveMembers();
  const allMembers = useStore((s) => s.members);
  const conflicts = useConflicts();
  const { free, busy } = useCandidates(project);
  const [keyword, setKeyword] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [incoming, setIncoming] = useState<Member | null>(null); // 定員に達したあとに追加しようとした人
  const range = projectDateRange(project);

  const crew = members.filter((m) => project.assignedMembers.includes(m.id));
  const removedCrew = allMembers.filter((m) => !m.isActive && project.assignedMembers.includes(m.id));
  const visibleFree = free.filter((c) => matchesMember(c.member, keyword));
  const visibleBusy = busy.filter((c) => matchesMember(c.member, keyword));

  const warningFor = (memberId: string): string | undefined => {
    const c = conflicts.find((x) => x.memberId === memberId && x.projectIds.includes(project.id));
    if (!c) return undefined;
    const when = formatRange(c.start, c.end);
    if (c.kind === 'absence') return `${when} は${c.detail}`;
    return `${when} は「${c.projectNames[c.projectIds[0] === project.id ? 1 : 0]}」と重複`;
  };

  const add = (member: Member) => {
    if (headcount(project).total >= project.requiredMembers) {
      setIncoming(member);
      return;
    }
    assignMember(project.id, member.id);
    toastUndo(`${member.name}さんを配置しました`, () => unassignMember(project.id, member.id));
  };

  const onDragEnd = ({ source, destination, draggableId }: DropResult) => {
    if (!destination || source.droppableId === destination.droppableId) return;
    const member = members.find((m) => m.id === draggableId);
    if (!member) return;
    if (destination.droppableId === 'crew') {
      add(member);
    } else {
      const previous = project;
      unassignMember(project.id, member.id);
      toastUndo(`${member.name}さんを外しました`, () => saveProject(previous));
    }
  };

  const addAnyway = (raiseLimit: boolean) => {
    if (!incoming) return;
    const previous = project;
    assignMember(project.id, incoming.id);
    if (raiseLimit) updateProject(project.id, (p) => ({ requiredMembers: headcount(p).total }));
    toastUndo(`${incoming.name}さんを配置しました`, () => saveProject(previous));
    setIncoming(null);
  };

  const search = <SearchInput value={keyword} onChange={setKeyword} placeholder="氏名・資格・エリアで探す" />;

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <datalist id="role-codes">
        {ROLE_CODE_PRESETS.map((p) => <option key={p.code} value={p.code}>{p.hint}</option>)}
      </datalist>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Section
          className="min-w-0"
          title={<span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">配置した作業員 <Headcount project={project} showBreakdown /></span>}
          action={<Button size="sm" variant="soft" className="xl:hidden" onClick={() => setSheetOpen(true)}><UserPlus />追加</Button>}
          bodyClassName="p-0"
        >
          <Droppable droppableId="crew">
            {(provided, snapshot) => (
              <div ref={provided.innerRef} {...provided.droppableProps} className={cn('min-h-28 divide-y', snapshot.isDraggingOver && 'bg-accent')}>
                {crew.map((m, index) => (
                  <Draggable key={m.id} draggableId={m.id} index={index}>
                    {(drag, state) => (
                      <div ref={drag.innerRef} {...drag.draggableProps} className={cn('flex items-center gap-1 bg-card px-2 py-2.5 md:pr-3', state.isDragging && 'rounded-lg border shadow-lg')}>
                        <span {...drag.dragHandleProps} aria-label={`${m.name}を動かす`} className="hidden cursor-grab p-1 text-muted-foreground xl:block"><GripVertical className="h-4 w-4" /></span>
                        <CrewRow project={project} member={m} warning={warningFor(m.id)} />
                      </div>
                    )}
                  </Draggable>
                ))}
                {provided.placeholder}
                {removedCrew.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm text-muted-foreground">
                    {m.name}（削除済みの作業員）
                    <Button size="sm" onClick={() => unassignMember(project.id, m.id)}>外す</Button>
                  </div>
                ))}
                {crew.length === 0 && !snapshot.isDraggingOver && (
                  <EmptyState title="まだ誰も配置していません">
                    <span className="hidden xl:inline">右の一覧からドラッグするか、「＋」を押してください</span>
                    <span className="xl:hidden">「追加」から、この日程に空いている人を選べます</span>
                  </EmptyState>
                )}
              </div>
            )}
          </Droppable>
          <p className="border-t px-4 py-2 text-xs text-muted-foreground">
            時刻を変えなければ、案件の作業時間（{project.workTime.start}〜{project.workTime.end}）になります。
          </p>
        </Section>

        <Section className="hidden min-w-0 self-start xl:block" title={`選べる作業員 ${free.length}名`} bodyClassName="p-2">
          <div className="p-1 pb-2">
            {search}
            <p className="mt-2 text-xs text-muted-foreground">{formatRange(range.start, range.end)} がすべて空いている人</p>
          </div>
          <div className="scroll-thin max-h-[30rem] overflow-y-auto">
            <Droppable droppableId="free">
              {(provided, snapshot) => (
                <div ref={provided.innerRef} {...provided.droppableProps} className={cn('min-h-12 rounded-lg', snapshot.isDraggingOver && 'bg-accent')}>
                  {visibleFree.map((c, index) => (
                    <Draggable key={c.member.id} draggableId={c.member.id} index={index}>
                      {(drag, state) => (
                        <div
                          ref={drag.innerRef}
                          {...drag.draggableProps}
                          {...drag.dragHandleProps}
                          className={cn('flex cursor-grab items-center gap-2.5 rounded-lg bg-card px-2 py-2 hover:bg-muted', state.isDragging && 'border shadow-lg')}
                        >
                          <MemberAvatar member={c.member} />
                          <CandidateInfo candidate={c} />
                          <Button size="icon-sm" variant="soft" onClick={() => add(c.member)} aria-label={`${c.member.name}を配置`}><Plus /></Button>
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                  {visibleFree.length === 0 && <p className="px-2 py-4 text-sm text-muted-foreground">{keyword ? '条件に合う人がいません' : 'この日程に空いている人はいません'}</p>}
                </div>
              )}
            </Droppable>
            <BusyList list={visibleBusy} />
          </div>
        </Section>
      </div>

      <Modal open={sheetOpen} onOpenChange={setSheetOpen} title="作業員を追加" description={`${formatRange(range.start, range.end)} がすべて空いている人`} footer={<Button variant="primary" onClick={() => setSheetOpen(false)}>完了（{crew.length}名）</Button>}>
        {search}
        <ul className="mt-2">
          {visibleFree.map((c) => (
            <li key={c.member.id}>
              <button type="button" onClick={() => add(c.member)} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted">
                <MemberAvatar member={c.member} />
                <CandidateInfo candidate={c} />
                <Plus className="h-5 w-5 text-primary" />
              </button>
            </li>
          ))}
        </ul>
        {visibleFree.length === 0 && <p className="py-4 text-sm text-muted-foreground">{keyword ? '条件に合う人がいません' : 'この日程に空いている人はいません'}</p>}
        <BusyList list={visibleBusy} />
      </Modal>

      <Modal
        open={Boolean(incoming)}
        onOpenChange={(open) => !open && setIncoming(null)}
        title={`必要人数（${project.requiredMembers}名）に達しています`}
        description={`${incoming?.name}さんをどうしますか？`}
        footer={<Button onClick={() => setIncoming(null)}>やめる</Button>}
      >
        <div className="grid gap-2">
          <Button variant="primary" onClick={() => addAnyway(true)}>必要人数を増やして追加する</Button>
          <Button onClick={() => addAnyway(false)}>必要人数はそのままで追加する</Button>
        </div>
        {crew.length > 0 && (
          <>
            <p className="mb-1 mt-5 text-sm font-medium">または、入れ替える人を選ぶ</p>
            <ul>
              {crew.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!incoming) return;
                      const previous = project;
                      swapMember(project.id, m.id, incoming.id);
                      toastUndo(`${m.name}さんを${incoming.name}さんに入れ替えました`, () => saveProject(previous));
                      setIncoming(null);
                    }}
                    className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 text-left text-sm hover:bg-muted"
                  >
                    <MemberAvatar member={m} size="sm" />
                    <span className="flex-1">{m.name}</span>
                    {project.leadMemberId === m.id && <Badge tone="warn">リーダー</Badge>}
                    {project.contactMemberId === m.id && <Badge tone="warn">連絡係</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Modal>
    </DragDropContext>
  );
};

/** 作業員向け。誰と行くか、誰が連絡係かを見るだけ */
const CrewList = ({ project }: { project: Project }) => {
  const members = useActiveMembers();
  const crew = members.filter((m) => project.assignedMembers.includes(m.id));
  return (
    <Section title={`一緒に入る人 ${crew.length}名`} bodyClassName="divide-y p-0">
      {crew.map((m) => {
        const time = memberTime(project, m.id);
        const code = project.memberRoleCodes?.[m.id];
        return (
          <div key={m.id} className="flex items-center gap-3 px-4 py-2.5">
            <MemberAvatar member={m} />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 text-sm font-medium">
                {m.name}
                {project.leadMemberId === m.id && <Badge tone="warn"><LeaderIcon />リーダー</Badge>}
                {project.contactMemberId === m.id && <Badge tone="warn"><ContactIcon />連絡係</Badge>}
                {code && <span className="rounded bg-foreground px-1 text-xs font-bold text-background">{code}</span>}
              </span>
              <span className="block text-xs text-muted-foreground">{m.team}</span>
            </span>
            <span className="text-sm tabular-nums">{time.start}〜{time.end}</span>
          </div>
        );
      })}
    </Section>
  );
};

const Vehicles = ({ project }: { project: Project }) => {
  const vehicles = useStore((s) => s.vehicles);
  const projects = useActiveProjects();
  const range = projectDateRange(project);
  const isAdmin = useIsAdmin();
  const assigned = project.assignedVehicleIds ?? [];
  const list = vehicles.filter((v) => v.isActive || assigned.includes(v.id));

  if (!isAdmin) {
    const mine = vehicles.filter((v) => assigned.includes(v.id));
    return (
      <Section title={<><Car className="h-4 w-4 text-muted-foreground" />社有車両</>}>
        {mine.length === 0 && <p className="text-sm text-muted-foreground">車両の割り当てはありません</p>}
        <ul className="space-y-1.5">
          {mine.map((v) => <li key={v.id} className="text-sm"><span className="font-medium">{v.name}</span><span className="ml-2 text-muted-foreground">{vehicleCategoryLabel(v.category)}　{v.plateNumber}</span></li>)}
        </ul>
      </Section>
    );
  }

  const toggle = (id: string) =>
    updateProject(project.id, (p) => {
      const current = p.assignedVehicleIds ?? [];
      return { assignedVehicleIds: current.includes(id) ? current.filter((x) => x !== id) : [...current, id] };
    });

  return (
    <Section title={<><Car className="h-4 w-4 text-muted-foreground" />社有車両</>}>
      {list.length === 0 && <p className="text-sm text-muted-foreground">車両が登録されていません。「車両」画面から登録できます。</p>}
      <ul className="grid gap-1.5">
        {list.map((v) => {
          const selected = assigned.includes(v.id);
          const availability = getVehicleAvailability(v, range, projects, project.id);
          // 使用中の車は選べない。すでに選んであれば、外せるように残して知らせる
          const locked = !availability.available && !selected;
          return (
            <li key={v.id}>
              <label className={cn('flex min-h-11 items-center gap-3 rounded-lg border px-3 py-1.5', selected && 'border-primary bg-accent', locked ? 'opacity-60' : 'cursor-pointer hover:bg-muted')}>
                <input type="checkbox" checked={selected} disabled={locked} onChange={() => toggle(v.id)} className="h-4 w-4 accent-[rgb(var(--primary))]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{v.name}<span className="ml-2 text-xs font-normal text-muted-foreground">{vehicleCategoryLabel(v.category)}　{v.plateNumber}</span></span>
                  {!availability.available && <span className={cn('block text-xs', selected ? 'text-danger' : 'text-muted-foreground')}>使用中: {availability.reason}</span>}
                  {availability.available && v.notes && <span className="block text-xs text-muted-foreground">{v.notes}</span>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </Section>
  );
};

const Externals = ({ project }: { project: Project }) => {
  const partners = useStore((s) => s.externalPartners);
  const isAdmin = useIsAdmin();
  return (
    <Section title="社外の戦力（下請・傭車）" action={isAdmin && <Link to={`/projects/${project.id}/edit#external`} className="text-sm text-primary hover:underline">編集</Link>} bodyClassName={project.externalPartners.length ? 'divide-y p-0' : ''}>
      {project.externalPartners.length === 0 && <p className="text-sm text-muted-foreground">下請・傭車の手配はありません</p>}
      {project.externalPartners.map((a) => {
        const isVehicle = a.kind === 'hired_vehicle';
        return (
          <div key={a.partnerId} className="px-4 py-3">
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
              <Badge tone={isVehicle ? 'primary' : 'neutral'}>{isVehicle ? '傭車' : '下請'}</Badge>
              {partners.find((p) => p.id === a.partnerId)?.name ?? '（削除された業者）'}
              <span className="ml-auto tabular-nums">{a.memberCount}{isVehicle ? '台' : '名'}</span>
            </p>
            <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
              <span>{isVehicle ? '氏名' : '代表者'}: {a.representativeName || '未定'}</span>
              {(a.startTime || a.endTime) && <span className="tabular-nums">{a.startTime || '—'}〜{a.endTime || '—'}</span>}
              {isVehicle && a.vehicleNumber && <span>車番: {a.vehicleNumber}</span>}
              {isVehicle && a.vehicleType && <span>車種: {a.vehicleType}</span>}
            </p>
          </div>
        );
      })}
    </Section>
  );
};

export const ProjectDetailPage = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const project = useStore((s) => s.projects.find((p) => p.id === id));
  const mode = useStore((s) => s.mode);
  const labels = useStore((s) => s.labels);
  const isAdmin = useIsAdmin();

  useEffect(() => {
    if (mode === 'db' && id) {
      loadProjectExtras(id).catch(() => toast.error('チェックリストとコメントを読み込めませんでした'));
    }
  }, [mode, id]);

  if (!project || !project.isActive) {
    return (
      <EmptyState title="この案件は見つかりません" action={<Link to="/projects" className={buttonClass()}>案件一覧へ</Link>}>
        {isAdmin ? '削除された案件は、案件一覧の「削除済み」から復元できます。' : '削除されたか、あなたの担当から外れた可能性があります。'}
      </EmptyState>
    );
  }

  const range = projectDateRange(project);
  const days = eachDay(range.start, range.end).length;
  const isOvernight = project.workTime.end <= project.workTime.start;

  const remove = () => {
    updateProject(project.id, { isActive: false });
    navigate('/projects');
    toastUndo(`「${project.name}」を削除しました`, () => updateProject(project.id, { isActive: true }));
  };

  return (
    <>
      <header className="border-b bg-card px-4 pb-4 pt-2 md:px-6">
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" className="-ml-3" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/projects'))}>
            <ChevronLeft />
            戻る
          </Button>
          {isAdmin && <div className="flex items-center gap-1.5">
            <Link to={`/projects/${project.id}/edit`} className={buttonClass('secondary', 'sm')}><Pencil />編集</Link>
            <Menu trigger={<Button size="icon-sm" aria-label="その他の操作"><Ellipsis /></Button>}>
              <MenuItem icon={<Copy />} onSelect={() => navigate(`/projects/new?copy=${project.id}`)}>この案件を写して作る</MenuItem>
              <MenuItem icon={<Printer />} onSelect={() => navigate(`/workplan?date=${project.date}`)}>{formatShort(project.date)} の作業計画表</MenuItem>
              <MenuSeparator />
              <MenuItem icon={<Trash2 />} danger onSelect={remove}>削除</MenuItem>
            </Menu>
          </div>}
        </div>

        <div className="mt-1 flex gap-3">
          <ProjectDot projectId={project.id} className="h-auto w-1.5" />
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">
              {project.jobNo && <span className="mr-3 tabular-nums">JOB No. {project.jobNo}</span>}
              {project.customerName}
            </p>
            <h1 className="text-xl font-bold md:text-2xl">{project.name}</h1>
          </div>
        </div>

        {!isAdmin && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <StatusBadge status={project.workflowStatus} />
            <PriorityMark priority={project.priority} />
            <LabelTags labels={labels} ids={project.labelIds} />
          </div>
        )}
        {isAdmin && <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Segmented<ProjectWorkflowStatus>
            label="進み具合"
            value={project.workflowStatus}
            onChange={(workflowStatus) => updateProject(project.id, { workflowStatus })}
            options={WORKFLOW_STATUSES.map((s) => ({ value: s, label: workflowStatusLabel(s) }))}
          />
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">優先度</span>
            <Select value={project.priority} onChange={(e) => updateProject(project.id, { priority: e.target.value as ProjectPriority })} className="w-20">
              <option value="high">高</option>
              <option value="medium">中</option>
              <option value="low">低</option>
            </Select>
          </label>
          <LabelPicker selected={project.labelIds} onChange={(labelIds) => updateProject(project.id, { labelIds })} />
        </div>}
      </header>

      <div className="mx-auto max-w-[1400px] space-y-4 p-4 md:p-6">
        <section className="rounded-xl border bg-card p-4" aria-label="案件の内容">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3.5 lg:grid-cols-4">
            <Fact label="日程">
              <span className="font-bold">{formatFull(range.start)}</span>
              {days > 1 && <><br />〜 {formatFull(range.end)}（{days}日間）</>}
            </Fact>
            <Fact label="作業時間"><span className="font-bold tabular-nums">{project.workTime.start}〜{isOvernight && '翌'}{project.workTime.end}</span></Fact>
            <Fact label="作業場所">
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(project.location)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                {project.location}
              </a>
            </Fact>
            <Fact label="必要人数"><span className="tabular-nums">{project.requiredMembers}名</span></Fact>
            <Fact label="営業担当">{project.salesRep || '—'}</Fact>
            <Fact label="発注形態">{project.orderType || '—'}</Fact>
            {project.workContent && <Fact label="作業内容" wide>{project.workContent}</Fact>}
            {project.notes && (
              <Fact label="備考" wide>
                <span className="inline-flex gap-1.5"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" />{project.notes}</span>
              </Fact>
            )}
          </dl>
        </section>

        {isAdmin ? <Staffing project={project} /> : <CrewList project={project} />}

        <div className="grid gap-4 lg:grid-cols-2">
          <Attachments projectId={project.id} />
          <Externals project={project} />
          <Vehicles project={project} />
          <Checklist projectId={project.id} />
          <Comments projectId={project.id} />
        </div>
      </div>
    </>
  );
};
