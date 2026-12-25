import { Project, Member, CalendarEvent, Vehicle } from '../types';
import { formatRange } from '../lib/dates';
import { eventTypeBlocks } from './eventTypes';

export interface DateRange {
  start: string;
  end: string;
}

// 案件の実効的な日程（endDate 未設定なら単日）
export const projectDateRange = (project: Pick<Project, 'date' | 'endDate'>): DateRange => ({
  start: project.date,
  end: project.endDate && project.endDate > project.date ? project.endDate : project.date,
});

export const rangesOverlap = (a: DateRange, b: DateRange): boolean =>
  a.start <= b.end && b.start <= a.end;

export const isActiveOn = (project: Project, dateKey: string): boolean => {
  const r = projectDateRange(project);
  return r.start <= dateKey && dateKey <= r.end;
};

export interface AvailabilityBlock {
  source: 'project' | 'event';
  id: string;
  name: string;
  start: string;
  end: string;
}

export interface Availability {
  available: boolean;
  blocks: AvailabilityBlock[];
  reason: string; // 空いていない理由（空なら空き）
}

const toAvailability = (blocks: AvailabilityBlock[]): Availability => ({
  available: blocks.length === 0,
  blocks,
  reason: blocks.map((b) => `${formatRange(b.start, b.end)} ${b.name}`).join(' / '),
});

const overlappingProjects = (
  range: DateRange,
  projects: Project[],
  excludeProjectId: string | undefined,
  uses: (p: Project) => boolean
): AvailabilityBlock[] =>
  projects
    .filter((p) => p.isActive && p.id !== excludeProjectId && uses(p))
    .map((p) => ({ source: 'project' as const, id: p.id, name: p.name, ...projectDateRange(p) }))
    .filter((b) => rangesOverlap(range, b));

/**
 * その日程に作業員を配置できるか。1日でも別の案件や、占有する予定（休暇・段取り等）と
 * 重なれば配置できない。
 */
export const getMemberAvailability = (
  memberId: string,
  range: DateRange,
  projects: Project[],
  events: CalendarEvent[],
  excludeProjectId?: string
): Availability =>
  toAvailability([
    ...overlappingProjects(range, projects, excludeProjectId, (p) => p.assignedMembers.includes(memberId)),
    ...events
      .filter((e) => e.memberIds.includes(memberId) && eventTypeBlocks(e.eventType))
      .map((e) => ({ source: 'event' as const, id: e.id, name: e.title, start: e.date, end: e.date }))
      .filter((b) => rangesOverlap(range, b)),
  ]);

/** 社有車両がその日程に別の案件で使われていないか */
export const getVehicleAvailability = (
  vehicle: Vehicle,
  range: DateRange,
  projects: Project[],
  excludeProjectId?: string
): Availability =>
  toAvailability(
    overlappingProjects(range, projects, excludeProjectId, (p) =>
      (p.assignedVehicleIds ?? []).includes(vehicle.id)
    )
  );

/** 稼働時間・対応エリアが案件と合わない点（配置はできるが気をつけたいこと） */
export const getMemberCautions = (
  member: Member,
  project: Pick<Project, 'workTime' | 'location'>
): string[] => {
  const cautions: string[] = [];
  const { start, end } = member.availableHours;
  const isOvernight = project.workTime.end <= project.workTime.start;
  if (isOvernight || project.workTime.start < start || project.workTime.end > end) {
    cautions.push(`稼働時間外（${start}〜${end}）`);
  }
  // 場所に都道府県が書かれているときだけ判定する
  const prefecture = project.location.match(/(東京都|北海道|(?:京都|大阪)府|[^\s\d]{2,3}県)/)?.[1];
  if (prefecture && member.availableAreas.length > 0 && !member.availableAreas.includes(prefecture)) {
    cautions.push('エリア外');
  }
  return cautions;
};
