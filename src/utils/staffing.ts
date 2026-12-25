import { CalendarEvent, Member, Project } from '../types';
import { isActiveOn } from './availability';
import { eventTypeBlocks } from './eventTypes';

export interface Headcount {
  staff: number; // 社員
  external: number; // 下請・傭車
  total: number;
  required: number;
  shortage: number; // 不足人数（0以上）
}

export const headcount = (project: Project): Headcount => {
  const staff = project.assignedMembers.length;
  const external = project.externalPartners.reduce((sum, a) => sum + a.memberCount, 0);
  const total = staff + external;
  return {
    staff,
    external,
    total,
    required: project.requiredMembers,
    shortage: Math.max(0, project.requiredMembers - total),
  };
};

export interface DayRoster {
  projects: Project[]; // その日に動く案件
  working: Member[]; // どこかの現場に入っている人
  absent: { member: Member; event: CalendarEvent }[]; // 休暇・段取りなどで割り当てられない人
  free: Member[];
}

export const dayRoster = (
  dateKey: string,
  projects: Project[],
  members: Member[],
  events: CalendarEvent[]
): DayRoster => {
  const active = projects
    .filter((p) => p.isActive && isActiveOn(p, dateKey))
    .sort((a, b) => a.workTime.start.localeCompare(b.workTime.start) || a.name.localeCompare(b.name, 'ja'));
  const workingIds = new Set(active.flatMap((p) => p.assignedMembers));
  const blocking = events.filter((e) => e.date === dateKey && eventTypeBlocks(e.eventType));

  const roster: DayRoster = { projects: active, working: [], absent: [], free: [] };
  for (const member of members) {
    const event = blocking.find((e) => e.memberIds.includes(member.id));
    if (workingIds.has(member.id)) roster.working.push(member);
    else if (event) roster.absent.push({ member, event });
    else roster.free.push(member);
  }
  return roster;
};
