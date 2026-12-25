import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, CircleCheck, FolderPlus, MapPin, Printer, TriangleAlert, UserRoundX, UsersRound } from 'lucide-react';
import { ConflictAlert, Project } from '../types';
import { cn } from '../lib/cn';
import { addDays, eachDay, formatDay, formatRange, formatShort, relativeDay, todayKey, weekday, WEEKDAYS } from '../lib/dates';
import { holidayName } from '../utils/holidays';
import { projectDateRange } from '../utils/availability';
import { getEventType } from '../utils/eventTypes';
import { dayRoster, headcount } from '../utils/staffing';
import { useActiveMembers, useActiveProjects, useConflicts, useStore } from '../store/useStore';
import { buttonClass } from '../components/ui/button';
import { Badge, EmptyState, PageHeader, Section } from '../components/ui/display';
import { CrewNames, surname } from '../components/shared/member';
import { Headcount, PriorityMark, ProjectDot, StatusBadge } from '../components/shared/project';
import { Stepper, useDateParam } from '../components/shared/Stepper';

const LOOKAHEAD_DAYS = 14;

const SiteRow = ({ project, dateKey }: { project: Project; dateKey: string }) => {
  const members = useActiveMembers();
  const range = projectDateRange(project);
  const days = eachDay(range.start, range.end);
  return (
    <Link to={`/projects/${project.id}`} className="flex gap-3 px-4 py-3.5 transition-colors hover:bg-muted/60">
      <div className="w-12 shrink-0 text-sm tabular-nums">
        <div className="font-bold">{project.workTime.start}</div>
        <div className="text-muted-foreground">{project.workTime.end}</div>
      </div>
      <ProjectDot projectId={project.id} className="h-auto self-stretch" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-bold">{project.name}</span>
          <StatusBadge status={project.workflowStatus} />
          <PriorityMark priority={project.priority} />
          {days.length > 1 && <Badge>{days.indexOf(dateKey) + 1}日目 / {days.length}日間</Badge>}
        </div>
        <div className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
          {project.jobNo && <span className="tabular-nums">JOB {project.jobNo}</span>}
          {project.customerName && <span>{project.customerName}</span>}
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" />
            {project.location}
          </span>
        </div>
        {project.workContent && <p className="mt-1 text-sm">{project.workContent}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <Headcount project={project} />
          <CrewNames project={project} members={members} />
        </div>
      </div>
      <ChevronRight className="hidden h-4 w-4 shrink-0 self-center text-muted-foreground sm:block" />
    </Link>
  );
};

interface Todo {
  key: string;
  date: string;
  to: string;
  tone: 'danger' | 'warn';
  title: string;
  detail: string;
}

const conflictTodo = (c: ConflictAlert): Todo => ({
  key: c.id,
  date: c.start,
  to: `/projects/${c.projectIds[c.projectIds.length - 1]}`,
  tone: 'danger',
  title: c.kind === 'double' ? `${c.memberName}さんが二重に配置されています` : `${c.memberName}さんは${c.detail}の予定です`,
  detail: `${formatRange(c.start, c.end)}　${c.projectNames.join(' と ')}`,
});

const useTodos = (): Todo[] => {
  const projects = useActiveProjects();
  const conflicts = useConflicts();
  return useMemo(() => {
    const from = todayKey();
    const until = addDays(from, LOOKAHEAD_DAYS);
    const upcoming = projects.filter((p) => {
      const r = projectDateRange(p);
      return p.workflowStatus !== 'done' && r.end >= from && r.start <= until;
    });
    const todos = conflicts.filter((c) => c.end >= from && c.start <= until).map(conflictTodo);
    for (const p of upcoming) {
      const r = projectDateRange(p);
      const { shortage } = headcount(p);
      const base = { date: r.start, to: `/projects/${p.id}`, tone: 'warn' as const, detail: `${formatRange(r.start, r.end)}　${p.name}` };
      if (shortage > 0) todos.push({ ...base, key: `${p.id}:short`, title: `人員があと${shortage}名足りません` });
      else if (p.assignedMembers.length > 0 && !p.contactMemberId) todos.push({ ...base, key: `${p.id}:contact`, title: '連絡係が決まっていません' });
    }
    return todos.sort((a, b) => a.date.localeCompare(b.date) || a.tone.localeCompare(b.tone));
  }, [projects, conflicts]);
};

const DayStrip = ({ selected, onSelect }: { selected: string; onSelect: (key: string) => void }) => {
  const projects = useActiveProjects();
  const members = useActiveMembers();
  const events = useStore((s) => s.calendarEvents);
  const start = todayKey();
  const days = useMemo(
    () => eachDay(start, addDays(start, LOOKAHEAD_DAYS - 1)).map((key) => ({ key, roster: dayRoster(key, projects, members, events) })),
    [start, projects, members, events]
  );
  return (
    <div className="scroll-thin flex overflow-x-auto p-2">
      {days.map(({ key, roster }) => {
        const dow = weekday(key);
        const holiday = holidayName(key);
        const none = roster.free.length === 0;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={key === selected}
            aria-label={`${formatDay(key)} 現場${roster.projects.length}件 空き${roster.free.length}人`}
            title={holiday}
            onClick={() => onSelect(key)}
            className={cn(
              'flex min-w-[4.25rem] flex-1 flex-col items-center gap-1 rounded-lg px-1 py-2 text-center transition-colors',
              key === selected ? 'bg-accent' : 'hover:bg-muted'
            )}
          >
            <span className={cn('text-xs', dow === 0 || holiday ? 'text-sun' : dow === 6 ? 'text-sat' : 'text-muted-foreground')}>
              {Number(key.slice(8))}日({WEEKDAYS[dow]})
            </span>
            <span className={cn('text-lg font-bold leading-none tabular-nums', none && 'text-danger')}>
              {roster.free.length}
              <span className="text-xs font-normal">人</span>
            </span>
            <span className="text-xs text-muted-foreground">現場 {roster.projects.length}</span>
          </button>
        );
      })}
    </div>
  );
};

export const HomePage = () => {
  const [date, setDate] = useDateParam();
  const projects = useActiveProjects();
  const members = useActiveMembers();
  const events = useStore((s) => s.calendarEvents);
  const todos = useTodos();
  const roster = useMemo(() => dayRoster(date, projects, members, events), [date, projects, members, events]);
  const notices = events.filter((e) => e.date === date && e.memberIds.length === 0);
  const next = useMemo(
    () =>
      projects
        .filter((p) => p.date > date)
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 6),
    [projects, date]
  );
  const holiday = holidayName(date);

  return (
    <>
      <PageHeader title={date === todayKey() ? '今日の現場' : `${formatDay(date)}の現場`}>
        <Stepper label={formatShort(date)} unit="日" isToday={date === todayKey()} onStep={(d) => setDate(addDays(date, d))} onToday={() => setDate(todayKey())} />
        <Link to={`/workplan?date=${date}`} className={buttonClass()}>
          <Printer />
          作業計画表
        </Link>
      </PageHeader>

      <div className="mx-auto grid max-w-[1400px] gap-4 p-4 md:p-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Section title="これから2週間の空き人員" className="min-w-0 xl:col-span-2" bodyClassName="p-0">
          <DayStrip selected={date} onSelect={setDate} />
        </Section>

        <div className="min-w-0 space-y-4">
          <Section
            title={
              <>
                動く現場 {roster.projects.length}件
                {holiday && <span className="font-normal text-sun">{holiday}</span>}
              </>
            }
            bodyClassName="divide-y p-0"
          >
            {roster.projects.map((p) => (
              <SiteRow key={p.id} project={p} dateKey={date} />
            ))}
            {roster.projects.length === 0 && (
              <EmptyState
                title="この日に動く現場はありません"
                action={
                  <Link to={`/projects/new?date=${date}`} className={buttonClass()}>
                    <FolderPlus />
                    この日の案件を作る
                  </Link>
                }
              />
            )}
          </Section>

          {notices.length > 0 && (
            <Section title="全員向けの予定" bodyClassName="space-y-2">
              {notices.map((e) => (
                <div key={e.id} className="chip rounded-md px-3 py-2 text-sm" style={{ '--c': e.color } as React.CSSProperties}>
                  <span className="font-bold">{e.title}</span>
                  {!e.isAllDay && <span className="ml-2 tabular-nums">{e.startTime}〜{e.endTime}</span>}
                  {e.memo && <p className="mt-0.5">{e.memo}</p>}
                </div>
              ))}
            </Section>
          )}

          {next.length > 0 && (
            <Section title="このあとの案件" action={<Link to="/projects" className="text-sm text-primary hover:underline">すべて見る</Link>} bodyClassName="divide-y p-0">
              {next.map((p) => (
                <Link key={p.id} to={`/projects/${p.id}`} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-muted/60">
                  <span className="w-24 shrink-0 text-sm tabular-nums">
                    {formatShort(p.date)}
                    <span className="block text-xs text-muted-foreground">{relativeDay(p.date)}</span>
                  </span>
                  <ProjectDot projectId={p.id} className="h-8" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                  <Headcount project={p} />
                </Link>
              ))}
            </Section>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <Section title={`対応が必要 ${todos.length}件`} bodyClassName={todos.length ? 'divide-y p-0' : ''}>
            {todos.length === 0 && (
              <p className="flex items-center gap-2 text-sm text-ok">
                <CircleCheck className="h-4 w-4" />
                2週間先まで、足りない人員や重なりはありません
              </p>
            )}
            {todos.map((t) => (
              <Link key={t.key} to={t.to} className="flex gap-2.5 px-4 py-3 hover:bg-muted/60">
                <TriangleAlert className={cn('mt-0.5 h-4 w-4 shrink-0', t.tone === 'danger' ? 'text-danger' : 'text-warn')} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{t.title}</span>
                  <span className="block text-xs text-muted-foreground">{t.detail}</span>
                </span>
              </Link>
            ))}
          </Section>

          <Section title={<><UsersRound className="h-4 w-4 text-muted-foreground" />空いている人 {roster.free.length}人</>}>
            {roster.free.length === 0 ? (
              <p className="text-sm text-muted-foreground">全員、現場か予定が入っています</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {roster.free.map((m) => (
                  <li key={m.id}>
                    <Link to={`/members/${m.id}`} className="inline-flex h-9 items-center rounded-lg bg-muted px-3 text-sm hover:bg-accent md:h-7 md:px-2.5" title={`${m.team}　${m.qualifications.join('・')}`}>
                      {m.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {roster.absent.length > 0 && (
            <Section title={<><UserRoundX className="h-4 w-4 text-muted-foreground" />不在・別作業 {roster.absent.length}人</>}>
              <ul className="space-y-1.5 text-sm">
                {roster.absent.map(({ member, event }) => (
                  <li key={member.id} className="flex justify-between gap-3">
                    <span title={member.name}>{surname(member.name)}</span>
                    <span className="text-muted-foreground">{getEventType(event.eventType)?.label ?? event.title}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>
    </>
  );
};
