import { CSSProperties, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarPlus, FolderPlus } from 'lucide-react';
import { CalendarEvent, Project } from '../types';
import { cn } from '../lib/cn';
import { projectColor } from '../lib/colors';
import { formatDay, monthTitle, monthWeeks, parseKey, todayKey, WEEKDAYS } from '../lib/dates';
import { isActiveOn, projectDateRange } from '../utils/availability';
import { formatEventTimeLabel } from '../utils/calendar';
import { eventTypeBlocks, getEventType } from '../utils/eventTypes';
import { holidayName } from '../utils/holidays';
import { assignLanes } from '../utils/lanes';
import { useActiveMembers, useActiveProjects, useIsAdmin, useStore } from '../store/useStore';
import { openEvent } from '../store/ui';
import { Button, buttonClass } from '../components/ui/button';
import { Badge, PageHeader } from '../components/ui/display';
import { Select } from '../components/ui/form';
import { CrewNames, surname } from '../components/shared/member';
import { Headcount, ProjectDot } from '../components/shared/project';
import { shiftMonth, Stepper, useDateParam } from '../components/shared/Stepper';

const MAX_LANES = 4;

type Entry = { kind: 'project'; project: Project } | { kind: 'event'; event: CalendarEvent };

export const CalendarPage = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [date, setDate] = useDateParam();
  const allProjects = useActiveProjects();
  const members = useActiveMembers();
  const isAdmin = useIsAdmin();
  const allEvents = useStore((s) => s.calendarEvents);
  const memberId = isAdmin && members.some((m) => m.id === params.get('member')) ? params.get('member')! : '';
  const today = todayKey();
  const base = parseKey(date);
  const month = date.slice(0, 7);

  const projects = useMemo(
    () => (memberId ? allProjects.filter((p) => p.assignedMembers.includes(memberId)) : allProjects),
    [allProjects, memberId]
  );
  const events = useMemo(
    () => (memberId ? allEvents.filter((e) => e.memberIds.length === 0 || e.memberIds.includes(memberId)) : allEvents),
    [allEvents, memberId]
  );

  const weeks = useMemo(() => {
    const d = parseKey(date);
    return monthWeeks(d.getFullYear(), d.getMonth()).map((days) => {
      const [first, last] = [days[0], days[6]];
      const entries = [
        ...projects
          .map((project) => ({ entry: { kind: 'project', project } as Entry, range: projectDateRange(project) }))
          .filter(({ range }) => range.start <= last && range.end >= first),
        ...events
          .filter((e) => e.date >= first && e.date <= last)
          .map((event) => ({ entry: { kind: 'event', event } as Entry, range: { start: event.date, end: event.date } })),
      ].map(({ entry, range }) => ({
        entry,
        start: Math.max(0, days.indexOf(range.start)),
        end: range.end > last ? 6 : days.indexOf(range.end),
        startsHere: range.start >= first,
        endsHere: range.end <= last,
      }));
      return { days, bars: assignLanes(entries).items };
    });
  }, [date, projects, events]);

  const dayProjects = projects.filter((p) => isActiveOn(p, date)).sort((a, b) => a.workTime.start.localeCompare(b.workTime.start));
  const dayEvents = events.filter((e) => e.date === date).sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? ''));

  const setMember = (id: string) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (id) next.set('member', id);
      else next.delete('member');
      return next;
    }, { replace: true });

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="カレンダー">
        <Stepper label={monthTitle(base.getFullYear(), base.getMonth())} unit="月" isToday={date === today} onStep={(d) => setDate(shiftMonth(date, d))} onToday={() => setDate(today)} />
        {isAdmin && <Select aria-label="作業員で絞り込む" value={memberId} onChange={(e) => setMember(e.target.value)} className="w-40">
          <option value="">全員</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </Select>}
      </PageHeader>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <div className="flex min-w-0 flex-col bg-card lg:flex-1 lg:overflow-y-auto">
          <div className="grid grid-cols-7 border-b" aria-hidden>
            {WEEKDAYS.map((w, i) => (
              <div key={w} className={cn('py-1.5 text-center text-xs', i === 0 ? 'text-sun' : i === 6 ? 'text-sat' : 'text-muted-foreground')}>{w}</div>
            ))}
          </div>
          <div className="flex flex-1 flex-col">
            {weeks.map(({ days, bars }) => (
              <div
                key={days[0]}
                className="grid min-h-[6.25rem] flex-1 grid-cols-7 border-b md:min-h-[8.25rem]"
                style={{ gridTemplateRows: `1.75rem repeat(${MAX_LANES}, 1.35rem) minmax(1.1rem, 1fr)` }}
              >
                {days.map((key, i) => {
                  const holiday = holidayName(key);
                  const outside = !key.startsWith(month);
                  const hidden = bars.filter((b) => b.lane >= MAX_LANES && b.start <= i && b.end >= i).length;
                  const count = bars.filter((b) => b.start <= i && b.end >= i).length;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={key === date}
                      aria-label={`${formatDay(key)}${holiday ? ` ${holiday}` : ''} ${count}件`}
                      onClick={() => setDate(key)}
                      onDoubleClick={() => openEvent({ date: key })}
                      className={cn(
                        'relative flex flex-col justify-between border-r px-1 pt-1 text-left last:border-r-0',
                        outside && 'bg-muted/50',
                        key === date ? 'bg-accent' : 'hover:bg-muted'
                      )}
                      style={{ gridColumn: i + 1, gridRow: '1 / -1' }}
                    >
                      <span className="flex items-center gap-1 overflow-hidden">
                        <span
                          className={cn(
                            'flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-sm tabular-nums',
                            key === today ? 'bg-primary font-bold text-primary-foreground' : i === 0 || holiday ? 'text-sun' : i === 6 && 'text-sat',
                            outside && key !== today && 'opacity-50'
                          )}
                        >
                          {Number(key.slice(8))}
                        </span>
                        {holiday && <span className="hidden truncate text-[11px] text-sun md:inline">{holiday}</span>}
                      </span>
                      {hidden > 0 && <span className="px-0.5 pb-0.5 text-[11px] text-muted-foreground">ほか{hidden}件</span>}
                    </button>
                  );
                })}
                {bars.filter((b) => b.lane < MAX_LANES).map(({ entry, start, end, lane, startsHere, endsHere }) => {
                  const isProject = entry.kind === 'project';
                  const label = isProject ? entry.project.name : entry.event.title;
                  const color = isProject ? projectColor(entry.project.id) : entry.event.color;
                  const off = !isProject && entry.event.memberIds.length > 0 && eventTypeBlocks(entry.event.eventType);
                  return (
                    <button
                      key={isProject ? entry.project.id : entry.event.id}
                      type="button"
                      title={label}
                      onClick={() => (isProject ? navigate(`/projects/${entry.project.id}`) : openEvent({ event: entry.event }))}
                      className={cn(
                        'z-[1] mb-px flex min-w-0 items-center overflow-hidden text-[11px] font-medium leading-none hover:brightness-95 md:text-xs',
                        off ? 'chip-off' : 'chip',
                        startsHere ? 'ml-0.5 rounded-l' : '',
                        endsHere ? 'mr-0.5 rounded-r' : ''
                      )}
                      style={{ '--c': color, gridColumn: `${start + 1} / ${end + 2}`, gridRow: lane + 2 } as CSSProperties}
                    >
                      <span className="truncate pl-1.5 pr-1">{label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <aside className="flex shrink-0 flex-col border-t bg-card lg:w-80 lg:border-l lg:border-t-0" aria-label="選んだ日の予定">
          <h2 className="border-b px-4 py-3 text-base font-bold">
            {formatDay(date)}
            {holidayName(date) && <span className="ml-2 text-sm font-normal text-sun">{holidayName(date)}</span>}
          </h2>
          <div className="flex-1 divide-y lg:overflow-y-auto">
            {dayProjects.map((p) => (
              <Link key={p.id} to={`/projects/${p.id}`} className="flex gap-3 px-4 py-3 hover:bg-muted/60">
                <ProjectDot projectId={p.id} className="h-auto" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold">{p.name}</span>
                  <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">{p.workTime.start}〜{p.workTime.end}　{p.location}</span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Headcount project={p} />
                    <CrewNames project={p} members={members} />
                  </span>
                </span>
              </Link>
            ))}
            {dayEvents.map((e) => (
              <button key={e.id} type="button" onClick={() => openEvent({ event: e })} className="flex w-full gap-3 px-4 py-3 text-left hover:bg-muted/60">
                <span aria-hidden className="w-1 shrink-0 rounded-full" style={{ backgroundColor: e.color }} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                    {e.title}
                    {e.eventType && getEventType(e.eventType)?.label !== e.title && <Badge>{getEventType(e.eventType)?.label}</Badge>}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {formatEventTimeLabel(e)}{'　'}
                    {e.memberIds.length === 0 ? '全員' : members.filter((m) => e.memberIds.includes(m.id)).map((m) => surname(m.name)).join('・')}
                  </span>
                  {e.memo && <span className="mt-1 block text-sm">{e.memo}</span>}
                </span>
              </button>
            ))}
            {dayProjects.length + dayEvents.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted-foreground">予定はありません</p>}
          </div>
          <div className={cn('grid gap-2 border-t p-3', isAdmin && 'grid-cols-2')}>
            <Button variant="primary" onClick={() => openEvent({ date, memberIds: memberId ? [memberId] : [] })}>
              <CalendarPlus />
              {isAdmin ? '予定を入れる' : '自分の休み・予定を入れる'}
            </Button>
            {isAdmin && (
              <Link to={`/projects/new?date=${date}`} className={buttonClass()}>
                <FolderPlus />
                案件を作る
              </Link>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
