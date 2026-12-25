import { Project, Member, CalendarEvent, ConflictAlert } from '../types';
import { DateRange, projectDateRange, rangesOverlap } from './availability';
import { eventTypeBlocks, getEventType } from './eventTypes';

const toMinutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

interface TimeRange {
  start: string;
  end: string;
}

/** 終了が開始以前なら日をまたぐ夜勤とみなす */
export const isTimeOverlap = (a: TimeRange, b: TimeRange): boolean => {
  const span = ({ start, end }: TimeRange): [number, number] => {
    const s = toMinutes(start);
    const e = toMinutes(end);
    return [s, e > s ? e : e + 24 * 60];
  };
  const [aStart, aEnd] = span(a);
  const [bStart, bEnd] = span(b);
  return aStart < bEnd && bStart < aEnd;
};

/** 作業員個別の始/終。未設定なら案件全体の作業時間 */
export const memberTime = (project: Project, memberId: string): TimeRange =>
  project.memberTimes?.[memberId] ?? project.workTime;

const intersect = (a: DateRange, b: DateRange): DateRange => ({
  start: a.start > b.start ? a.start : b.start,
  end: a.end < b.end ? a.end : b.end,
});

/**
 * 二重配置と、不在なのに配置されている状態を洗い出す。
 * 複数日の案件は全日程どうし、時刻は作業員ごとの始/終で比べる。
 */
export const findConflicts = (
  projects: Project[],
  members: Member[],
  events: CalendarEvent[]
): ConflictAlert[] => {
  const active = projects.filter((p) => p.isActive);
  const conflicts: ConflictAlert[] = [];

  for (const member of members) {
    const mine = active.filter((p) => p.assignedMembers.includes(member.id));

    mine.forEach((a, i) => {
      for (const b of mine.slice(i + 1)) {
        const rangeA = projectDateRange(a);
        const rangeB = projectDateRange(b);
        const timeA = memberTime(a, member.id);
        const timeB = memberTime(b, member.id);
        if (!rangesOverlap(rangeA, rangeB) || !isTimeOverlap(timeA, timeB)) continue;
        conflicts.push({
          id: `${member.id}:${a.id}:${b.id}`,
          kind: 'double',
          memberId: member.id,
          memberName: member.name,
          projectIds: [a.id, b.id],
          projectNames: [a.name, b.name],
          ...intersect(rangeA, rangeB),
          detail: `${timeA.start}〜${timeA.end} と ${timeB.start}〜${timeB.end}`,
        });
      }

      const range = projectDateRange(a);
      for (const e of events) {
        if (!e.memberIds.includes(member.id) || !eventTypeBlocks(e.eventType)) continue;
        if (e.date < range.start || e.date > range.end) continue;
        conflicts.push({
          id: `${member.id}:${a.id}:${e.id}`,
          kind: 'absence',
          memberId: member.id,
          memberName: member.name,
          projectIds: [a.id],
          projectNames: [a.name],
          start: e.date,
          end: e.date,
          detail: getEventType(e.eventType)?.label ?? e.title,
        });
      }
    });
  }

  return conflicts.sort((a, b) => a.start.localeCompare(b.start));
};
