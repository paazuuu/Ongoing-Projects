import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, Car, Clock, MapPin, Paperclip, TriangleAlert } from 'lucide-react';
import { CalendarEvent, Member, Project } from '../types';
import { cn } from '../lib/cn';
import { addDays, eachDay, formatDay, formatRange, relativeDay, todayKey } from '../lib/dates';
import { isActiveOn, projectDateRange } from '../utils/availability';
import { formatEventTimeLabel } from '../utils/calendar';
import { memberTime } from '../utils/conflicts';
import { getEventType } from '../utils/eventTypes';
import { holidayName } from '../utils/holidays';
import { useActiveMembers, useActiveProjects, useConflicts, useIsAdmin, useStore, useUser } from '../store/useStore';
import { openEvent } from '../store/ui';
import { Button } from '../components/ui/button';
import { InstallBanner } from '../components/shared/InstallGuide';
import { Badge, EmptyState, PageHeader } from '../components/ui/display';
import { Segmented, Select } from '../components/ui/form';
import { ContactIcon, LeaderIcon } from '../components/shared/member';
import { ProjectDot } from '../components/shared/project';

const STORAGE_KEY = 'my-member-id';
const RANGE_DAYS = 60;

const readMe = (): string => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
};

const JobCard = ({ project, me, dateKey }: { project: Project; me: Member; dateKey: string }) => {
  const members = useActiveMembers();
  const vehicles = useStore((s) => s.vehicles);
  const range = projectDateRange(project);
  const days = eachDay(range.start, range.end);
  const time = memberTime(project, me.id);
  const contact = members.find((m) => m.id === project.contactMemberId);
  const lead = members.find((m) => m.id === project.leadMemberId);
  const mates = members.filter((m) => m.id !== me.id && m !== contact && m !== lead && project.assignedMembers.includes(m.id));
  const cars = vehicles.filter((v) => project.assignedVehicleIds?.includes(v.id));
  const code = project.memberRoleCodes?.[me.id];

  return (
    <article className="flex gap-3 rounded-xl border bg-card p-4">
      <ProjectDot projectId={project.id} className="h-auto" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-lg font-bold tabular-nums">
          <Clock className="h-4 w-4 text-muted-foreground" />
          {time.start}〜{time.end <= time.start && '翌'}{time.end}
          {code && <span className="rounded bg-foreground px-1.5 text-sm text-background">{code}</span>}
          {lead?.id === me.id && <Badge tone="warn">あなたがリーダー</Badge>}
          {contact?.id === me.id && <Badge tone="warn">あなたが連絡係</Badge>}
        </p>
        <Link to={`/projects/${project.id}`} className="mt-1 block font-bold hover:underline">{project.name}</Link>
        {days.length > 1 && <p className="text-xs text-muted-foreground">{days.indexOf(dateKey) + 1}日目 / {days.length}日間（{formatRange(range.start, range.end)}）</p>}
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(project.location)}`}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-sm text-primary hover:underline"
        >
          <MapPin className="h-4 w-4" />
          {project.location}（地図を開く）
        </a>
        {project.workContent && <p className="mt-1 text-sm">{project.workContent}</p>}
        {project.notes && <p className="mt-2 flex gap-1.5 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{project.notes}</p>}
        <dl className="mt-3 grid gap-1 text-sm">
          {contact && contact.id !== me.id && <div className="flex gap-2"><dt className="flex w-20 shrink-0 items-center gap-1 text-muted-foreground"><ContactIcon />連絡係</dt><dd>{contact.name}{lead === contact && '（リーダー兼任）'}</dd></div>}
          {lead && lead.id !== me.id && lead !== contact && <div className="flex gap-2"><dt className="flex w-20 shrink-0 items-center gap-1 text-muted-foreground"><LeaderIcon />リーダー</dt><dd>{lead.name}</dd></div>}
          {mates.length > 0 && <div className="flex gap-2"><dt className="w-20 shrink-0 text-muted-foreground">ほかの人</dt><dd>{mates.map((m) => m.name).join('、')}</dd></div>}
          {cars.length > 0 && <div className="flex gap-2"><dt className="flex w-20 shrink-0 items-center gap-1 text-muted-foreground"><Car className="h-3.5 w-3.5" />車両</dt><dd>{cars.map((v) => `${v.name}${v.plateNumber ? `（${v.plateNumber}）` : ''}`).join('、')}</dd></div>}
        </dl>
        <Link to={`/projects/${project.id}#files`} className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium hover:bg-muted">
          <Paperclip className="h-4 w-4 text-muted-foreground" />
          図面・資料を見る
        </Link>
      </div>
    </article>
  );
};

const EventCard = ({ event }: { event: CalendarEvent }) => (
  <button type="button" onClick={() => openEvent({ event })} className="flex w-full gap-3 rounded-xl border bg-card p-4 text-left hover:border-input">
    <span aria-hidden className="w-1 shrink-0 rounded-full" style={{ backgroundColor: event.color }} />
    <span className="min-w-0">
      <span className="flex flex-wrap items-center gap-2 font-bold">
        {event.title}
        {event.eventType && getEventType(event.eventType)?.label !== event.title && <Badge>{getEventType(event.eventType)?.label}</Badge>}
        {event.memberIds.length === 0 && <Badge>全員</Badge>}
      </span>
      <span className="text-sm tabular-nums text-muted-foreground">{formatEventTimeLabel(event)}</span>
      {event.memo && <span className="mt-1 block text-sm">{event.memo}</span>}
    </span>
  </button>
);

export const MySchedulePage = () => {
  const projects = useActiveProjects();
  const members = useActiveMembers();
  const events = useStore((s) => s.calendarEvents);
  const conflicts = useConflicts();
  const user = useUser();
  const isAdmin = useIsAdmin();
  const [chosenId, setMeId] = useState(readMe);
  // 作業員は本人に固定。管理者は、まず自分、選べばほかの人も見られる
  const meId = isAdmin ? chosenId || (user?.memberId ?? '') : user?.memberId ?? '';
  const [scope, setScope] = useState<'future' | 'past'>('future');
  const today = todayKey();
  const me = members.find((m) => m.id === meId);

  const choose = (id: string) => {
    setMeId(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // 次回また選んでもらう
    }
  };

  // 複数日の案件は、毎日の予定として1日ずつ並べる
  const days = useMemo(() => {
    if (!me) return [];
    const keys = scope === 'future' ? eachDay(today, addDays(today, RANGE_DAYS)) : eachDay(addDays(today, -RANGE_DAYS), addDays(today, -1)).reverse();
    return keys
      .map((key) => ({
        key,
        projects: projects
          .filter((p) => p.assignedMembers.includes(me.id) && isActiveOn(p, key))
          .sort((a, b) => memberTime(a, me.id).start.localeCompare(memberTime(b, me.id).start)),
        events: events.filter((e) => e.date === key && (e.memberIds.includes(me.id) || e.memberIds.length === 0)),
      }))
      .filter((d) => d.key === today || d.projects.length + d.events.length > 0);
  }, [me, scope, today, projects, events]);

  const mine = conflicts.filter((c) => c.memberId === meId && c.end >= today);

  if (!me && !isAdmin) {
    return <EmptyState title="あなたの作業員登録が見つかりません">管理者に確認してください。</EmptyState>;
  }

  if (!me) {
    return (
      <>
        <PageHeader title="マイスケジュール" />
        <div className="mx-auto max-w-md p-4 md:p-6">
          <p className="mb-3 font-medium">あなたの名前を選んでください</p>
          <p className="mb-4 text-sm text-muted-foreground">この端末に覚えておくので、次からは自分の予定がすぐ開きます。</p>
          <ul className="divide-y rounded-xl border bg-card">
            {members.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => choose(m.id)} className="flex min-h-14 w-full items-center justify-between px-4 text-left hover:bg-muted">
                  <span className="font-medium">{m.name}</span>
                  <span className="text-sm text-muted-foreground">{m.team}</span>
                </button>
              </li>
            ))}
          </ul>
          {members.length === 0 && <EmptyState title="作業員が登録されていません" />}
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title={`${me.name}さんの予定`}>
        {isAdmin && <Select aria-label="表示する人" value={me.id} onChange={(e) => choose(e.target.value)} className="w-40">
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </Select>}
        <Segmented label="期間" value={scope} onChange={setScope} options={[{ value: 'future', label: 'これから' }, { value: 'past', label: '過去' }]} />
        <Button onClick={() => openEvent({ memberIds: [me.id] })}><CalendarPlus />休みを入れる</Button>
      </PageHeader>

      <div className="mx-auto max-w-2xl space-y-6 p-4 md:p-6">
        <InstallBanner />
        {mine.length > 0 && (
          <div role="alert" className="rounded-xl bg-danger-soft p-4 text-sm text-danger">
            <p className="flex items-center gap-2 font-bold"><TriangleAlert className="h-4 w-4" />予定が重なっています。管理者に確認してください</p>
            <ul className="mt-1.5 space-y-1">
              {mine.map((c) => <li key={c.id}>{formatRange(c.start, c.end)}　{c.projectNames.join(' と ')}（{c.detail}）</li>)}
            </ul>
          </div>
        )}
        {days.map((d) => (
          <section key={d.key}>
            <h2 className={cn('mb-2 flex items-baseline gap-2 font-bold', d.key === today && 'text-primary')}>
              {formatDay(d.key)}
              <span className="text-sm font-normal text-muted-foreground">{relativeDay(d.key)}</span>
              {holidayName(d.key) && <span className="text-sm font-normal text-sun">{holidayName(d.key)}</span>}
            </h2>
            <div className="space-y-2">
              {d.events.map((e) => <EventCard key={e.id} event={e} />)}
              {d.projects.map((p) => <JobCard key={p.id} project={p} me={me} dateKey={d.key} />)}
              {d.events.length + d.projects.length === 0 && <p className="rounded-xl border border-dashed px-4 py-5 text-sm text-muted-foreground">今日の予定はありません</p>}
            </div>
          </section>
        ))}
        {days.length === 0 && <EmptyState title={`過去${RANGE_DAYS}日の予定はありません`} />}
        {scope === 'future' && <p className="text-center text-xs text-muted-foreground">{RANGE_DAYS}日先まで表示しています</p>}
      </div>
    </>
  );
};
