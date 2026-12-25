import { CSSProperties, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { CalendarPlus, Printer } from 'lucide-react';
import { CalendarEvent, Member, Project } from '../types';
import { cn } from '../lib/cn';
import { projectColor } from '../lib/colors';
import { addDays, eachDay, formatDay, formatRange, monthDays, monthTitle, parseKey, todayKey, weekday, WEEKDAYS } from '../lib/dates';
import { newId } from '../lib/id';
import { getMemberAvailability, isActiveOn, projectDateRange } from '../utils/availability';
import { eventTypeBlocks, getEventType } from '../utils/eventTypes';
import { holidayName } from '../utils/holidays';
import { assignLanes } from '../utils/lanes';
import { dayRoster, headcount } from '../utils/staffing';
import { assignMember, deleteEvent, saveEvent, unassignMember, useActiveMembers, useActiveProjects, useStore } from '../store/useStore';
import { openEvent, toastUndo } from '../store/ui';
import { Button } from '../components/ui/button';
import { EmptyState, PageHeader } from '../components/ui/display';
import { SearchInput, Segmented, Select } from '../components/ui/form';
import { ProjectDot } from '../components/shared/project';
import { matchesMember } from '../components/shared/MemberPicker';
import { shiftMonth, Stepper, useDateParam } from '../components/shared/Stepper';

type Span = 'month' | 'twoweeks';

interface Bar {
  key: string;
  start: number;
  end: number;
  label: string;
  code?: string;
  color: string;
  off: boolean;
  title: string;
  open: () => void;
}

interface Target {
  member: Member;
  date: string;
  element: HTMLElement;
}

const QUICK_EVENTS = ['nenkyu', 'yasumi', 'furikyu', 'byouketsu', 'dandori', 'idou'];

const dayTone = (key: string): string =>
  weekday(key) === 0 || holidayName(key) ? 'text-sun' : weekday(key) === 6 ? 'text-sat' : 'text-foreground';

const isOffDay = (key: string): boolean => weekday(key) % 6 === 0 || Boolean(holidayName(key));

interface RowProps {
  member: Member;
  days: string[];
  bars: Bar[];
  today: string;
  template: CSSProperties;
  onCell: (target: Target) => void;
}

const Row = memo(({ member, days, bars, today, template, onCell }: RowProps) => {
  const { items, laneCount } = useMemo(() => assignLanes(bars), [bars]);
  const lanes = Math.max(1, laneCount);
  return (
    <div role="row" className="print-keep grid border-b" style={{ ...template, gridTemplateRows: `4px repeat(${lanes}, minmax(1.75rem, auto)) 4px` }}>
      <div role="rowheader" className="sticky left-0 z-10 flex flex-col justify-center border-r bg-card px-3 print:bg-transparent print:px-1" style={{ gridColumn: 1, gridRow: '1 / -1' }}>
        <span className="truncate text-sm font-medium print:text-[10px]">{member.name}</span>
      </div>
      {days.map((key, i) => (
        <button
          key={key}
          type="button"
          tabIndex={-1}
          aria-label={`${member.name} ${formatDay(key)}に入れる`}
          onClick={(e) => onCell({ member, date: key, element: e.currentTarget })}
          className={cn(
            'border-r border-border/60 transition-colors hover:bg-accent',
            isOffDay(key) && 'bg-muted/60',
            key === today && 'bg-primary/10'
          )}
          style={{ gridColumn: i + 2, gridRow: '1 / -1' }}
        />
      ))}
      {items.map((bar) => (
        <button
          key={bar.key}
          type="button"
          onClick={bar.open}
          title={bar.title}
          className={cn(
            'z-[1] mx-0.5 my-0.5 flex min-w-0 items-center rounded-md text-left text-xs font-medium hover:brightness-95 print:mx-px print:rounded-none print:text-[8px] print:leading-tight',
            bar.off ? 'chip-off' : 'chip'
          )}
          style={{ '--c': bar.color, gridColumn: `${bar.start + 2} / ${bar.end + 3}`, gridRow: bar.lane + 2 } as CSSProperties}
        >
          {/* 横に送っても、長い案件の名前が見え続けるようにする */}
          <span className="sticky left-[9.5rem] flex min-w-0 max-w-full items-center gap-1 px-1.5 print:static print:flex-col print:items-start print:gap-0 print:px-1">
            {bar.code && <span className="shrink-0 rounded bg-foreground px-1 text-[11px] font-bold text-background print:text-[8px]">{bar.code}</span>}
            <span className="truncate print:whitespace-normal print:break-all">{bar.label}</span>
          </span>
        </button>
      ))}
    </div>
  );
});
Row.displayName = 'Row';

const QuickEntry = ({ target, projects, events, onClose }: { target: Target; projects: Project[]; events: CalendarEvent[]; onClose: () => void }) => {
  const { member, date } = target;
  const candidates = projects
    .filter((p) => isActiveOn(p, date) && !p.assignedMembers.includes(member.id))
    .map((p) => ({ project: p, range: projectDateRange(p), availability: getMemberAvailability(member.id, projectDateRange(p), projects, events, p.id) }));

  const assign = (p: Project) => {
    assignMember(p.id, member.id);
    toastUndo(`${member.name}さんを「${p.name}」に配置しました`, () => unassignMember(p.id, member.id));
    onClose();
  };

  const addEvent = (code: string) => {
    const type = getEventType(code);
    if (!type) return;
    const now = new Date().toISOString();
    const event: CalendarEvent = {
      id: newId('event'), title: type.label, date, isAllDay: true, color: type.color, memo: '',
      memberIds: [member.id], eventType: code, createdAt: now, updatedAt: now,
    };
    saveEvent(event);
    toastUndo(`${member.name}さんの${formatDay(date)}に「${type.label}」を入れました`, () => deleteEvent(event.id));
    onClose();
  };

  return (
    <div>
      <p className="border-b px-4 py-2.5 text-sm">
        <span className="font-bold">{member.name}</span>
        <span className="ml-2 text-muted-foreground">{formatDay(date)}</span>
      </p>
      <div className="max-h-64 overflow-y-auto p-1.5">
        <p className="px-2.5 py-1 text-xs text-muted-foreground">案件に配置する</p>
        {candidates.length === 0 && <p className="px-2.5 py-2 text-sm text-muted-foreground">この日に入れる案件はありません</p>}
        {candidates.map(({ project, range, availability }) => {
          const { shortage } = headcount(project);
          return (
            <button
              key={project.id}
              type="button"
              disabled={!availability.available}
              onClick={() => assign(project)}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left hover:bg-muted disabled:cursor-not-allowed disabled:hover:bg-transparent"
            >
              <ProjectDot projectId={project.id} className="h-7" />
              <span className={cn('min-w-0 flex-1', !availability.available && 'opacity-60')}>
                <span className="block truncate text-sm font-medium">{project.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {availability.available
                    ? `${formatRange(range.start, range.end)}${range.start === range.end ? '' : ' の全日程'}${shortage > 0 ? `・あと${shortage}名` : ''}`
                    : `配置できません: ${availability.reason}`}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="border-t p-3">
        <p className="mb-2 text-xs text-muted-foreground">休み・勤怠を入れる</p>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_EVENTS.map((code) => (
            <Button key={code} size="sm" onClick={() => addEvent(code)}>
              {getEventType(code)?.label}
            </Button>
          ))}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              onClose();
              openEvent({ date, memberIds: [member.id] });
            }}
          >
            <CalendarPlus />
            ほかの予定
          </Button>
        </div>
      </div>
    </div>
  );
};

export const MatrixPage = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [date, setDate] = useDateParam();
  const span: Span = params.get('span') === 'twoweeks' ? 'twoweeks' : 'month';
  const projects = useActiveProjects();
  const members = useActiveMembers();
  const events = useStore((s) => s.calendarEvents);
  const [keyword, setKeyword] = useState('');
  const [team, setTeam] = useState('');
  const [target, setTarget] = useState<Target | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const today = todayKey();

  const base = parseKey(date);
  const days = useMemo(
    () => (span === 'month' ? monthDays(parseKey(date).getFullYear(), parseKey(date).getMonth()) : eachDay(date, addDays(date, 13))),
    [span, date]
  );
  const first = days[0];
  const last = days[days.length - 1];

  const template = useMemo<CSSProperties>(
    () => ({ gridTemplateColumns: `var(--name-col) repeat(${days.length}, minmax(var(--day-col), 1fr))` }),
    [days.length]
  );

  const barsByMember = useMemo(() => {
    const map = new Map<string, Bar[]>();
    const add = (memberId: string, bar: Bar) => map.set(memberId, [...(map.get(memberId) ?? []), bar]);
    const column = (key: string) => days.indexOf(key < first ? first : key > last ? last : key);

    for (const p of projects) {
      const r = projectDateRange(p);
      if (r.end < first || r.start > last) continue;
      for (const id of p.assignedMembers) {
        const code = p.memberRoleCodes?.[id];
        add(id, {
          key: p.id, start: column(r.start), end: column(r.end), label: p.name, code, color: projectColor(p.id), off: false,
          title: `${p.name}${code ? `（${code}）` : ''}\n${formatRange(r.start, r.end)}　${p.location}`,
          open: () => navigate(`/projects/${p.id}`),
        });
      }
    }
    for (const e of events) {
      if (e.date < first || e.date > last) continue;
      const label = getEventType(e.eventType)?.label ?? e.title;
      for (const id of e.memberIds) {
        add(id, {
          key: e.id, start: column(e.date), end: column(e.date), label, color: e.color, off: eventTypeBlocks(e.eventType),
          title: `${e.title}${e.memo ? `\n${e.memo}` : ''}`,
          open: () => openEvent({ event: e }),
        });
      }
    }
    return map;
  }, [projects, events, days, first, last, navigate]);

  const freeByDay = useMemo(() => days.map((key) => dayRoster(key, projects, members, events).free.length), [days, projects, members, events]);

  const teams = [...new Set(members.map((m) => m.team))];
  const visible = members.filter((m) => (!team || m.team === team) && matchesMember(m, keyword));
  const groups = teams.map((name) => ({ name, members: visible.filter((m) => m.team === name) })).filter((g) => g.members.length > 0);

  // 開いたときに今日の列が見えるところまで送る
  useEffect(() => {
    const index = days.indexOf(today);
    const cell = scrollRef.current?.querySelector<HTMLElement>(`[data-day="${today}"]`);
    if (index > 1 && cell && scrollRef.current) {
      const nameWidth = scrollRef.current.querySelector<HTMLElement>('[data-corner]')?.offsetWidth ?? 0;
      scrollRef.current.scrollLeft = cell.offsetLeft - nameWidth - cell.offsetWidth * 2;
    }
  }, [days, today]);

  useEffect(() => {
    document.body.classList.add('print-landscape');
    return () => document.body.classList.remove('print-landscape');
  }, []);

  const openCell = useCallback((next: Target) => {
    anchorRef.current = next.element;
    setTarget(next);
  }, []);

  const setSpan = (value: Span) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value === 'month') next.delete('span');
      else next.set('span', value);
      return next;
    }, { replace: true });

  const title = span === 'month' ? monthTitle(base.getFullYear(), base.getMonth()) : formatRange(first, last);

  return (
    <div className="flex h-full flex-col print:block">
      <PageHeader title="操配表">
        <Stepper
          label={title}
          unit={span === 'month' ? '月' : '2週間'}
          isToday={date === today}
          onStep={(d) => setDate(span === 'month' ? shiftMonth(date, d) : addDays(date, d * 14))}
          onToday={() => setDate(today)}
        />
        <Segmented label="表示期間" value={span} onChange={setSpan} options={[{ value: 'month', label: '1か月' }, { value: 'twoweeks', label: '2週間' }]} />
        <Button onClick={() => window.print()} className="hidden md:inline-flex">
          <Printer />
          印刷
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2 border-b bg-card px-4 py-2 md:px-6 print:hidden">
        <SearchInput value={keyword} onChange={setKeyword} placeholder="氏名・資格で絞り込む" className="min-w-0 flex-1 sm:w-56 sm:flex-none" />
        {teams.length > 1 && (
          <Select aria-label="班" value={team} onChange={(e) => setTeam(e.target.value)} className="min-w-0 flex-1 sm:w-44 sm:flex-none">
            <option value="">すべての班</option>
            {teams.map((t) => <option key={t}>{t}</option>)}
          </Select>
        )}
        <p className="ml-auto hidden text-xs text-muted-foreground md:block">
          マスを押すと配置や休みを入れられます。
          <span className="chip-off ml-1 inline-block rounded px-1.5 py-0.5" style={{ '--c': '#7c3aed' } as CSSProperties}>斜線</span>
          は現場に出られない日です。
        </p>
      </div>

      <div className="min-h-0 flex-1 print:block">
        <h1 className="mb-2 hidden text-base font-bold print:block">操配表　{title}</h1>
        <div
          ref={scrollRef}
          role="grid"
          aria-label={`操配表 ${title}`}
          className="h-full overflow-auto bg-card [--name-col:7rem] md:[--name-col:9rem] print:h-auto print:overflow-visible print:border-l print:border-t print:[--day-col:0px] print:[--name-col:4.5rem]"
          style={{ '--day-col': span === 'month' ? '3rem' : '5.5rem' } as CSSProperties}
        >
          <div className="min-w-[calc(var(--name-col)+var(--day-col)*var(--days))]" style={{ '--days': days.length } as CSSProperties}>
            <div role="row" className="sticky top-0 z-20 grid border-b bg-card print:static" style={template}>
              <div data-corner className="sticky left-0 z-10 flex items-end border-r bg-card px-3 pb-1 text-xs text-muted-foreground print:px-1">空き人数</div>
              {days.map((key, i) => (
                <div
                  key={key}
                  data-day={key}
                  role="columnheader"
                  title={holidayName(key)}
                  className={cn('border-r border-border/60 py-1 text-center', isOffDay(key) && 'bg-muted/60', key === today && 'bg-primary text-primary-foreground')}
                >
                  <div className={cn('text-sm font-bold leading-tight tabular-nums print:text-[9px]', key !== today && dayTone(key))}>{Number(key.slice(8))}</div>
                  <div className={cn('text-[11px] leading-tight print:text-[7px]', key !== today && dayTone(key))}>{WEEKDAYS[weekday(key)]}</div>
                  <div className={cn('mt-0.5 text-xs leading-tight tabular-nums print:text-[8px]', key !== today && (freeByDay[i] === 0 ? 'font-bold text-danger' : 'text-muted-foreground'))}>
                    {freeByDay[i]}
                  </div>
                </div>
              ))}
            </div>

            {groups.map((group) => (
              <div key={group.name} role="rowgroup">
                {teams.length > 1 && (
                  <div className="border-b bg-muted">
                    <span className="sticky left-0 inline-block px-3 py-1 text-xs font-medium text-muted-foreground print:px-1 print:py-0 print:text-[8px]">
                      {group.name}（{group.members.length}人）
                    </span>
                  </div>
                )}
                {group.members.map((m) => (
                  <Row key={m.id} member={m} days={days} bars={barsByMember.get(m.id) ?? NO_BARS} today={today} template={template} onCell={openCell} />
                ))}
              </div>
            ))}
          </div>
          {groups.length === 0 && (
            <EmptyState title={members.length === 0 ? '作業員が登録されていません' : '条件に合う作業員がいません'}>
              {members.length === 0 ? '「作業員」画面から登録すると、ここに予定が並びます' : ''}
            </EmptyState>
          )}
        </div>
      </div>

      <PopoverPrimitive.Root open={Boolean(target)} onOpenChange={(open) => !open && setTarget(null)}>
        <PopoverPrimitive.Anchor virtualRef={anchorRef as React.RefObject<HTMLElement>} />
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            side="bottom"
            align="start"
            sideOffset={4}
            collisionPadding={8}
            className="z-50 w-[min(22rem,calc(100vw-1rem))] rounded-xl border bg-card shadow-xl outline-none animate-fade-in"
          >
            {target && <QuickEntry target={target} projects={projects} events={events} onClose={() => setTarget(null)} />}
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
    </div>
  );
};

const NO_BARS: Bar[] = [];
