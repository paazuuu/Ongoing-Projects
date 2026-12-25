import { describe, expect, it } from 'vitest';
import { CalendarEvent, Member, Project } from '../types';
import { getMemberAvailability, getMemberCautions, getVehicleAvailability } from '../utils/availability';
import { findConflicts, isTimeOverlap } from '../utils/conflicts';
import { assignLanes } from '../utils/lanes';
import { dayRoster, headcount } from '../utils/staffing';
import { withoutMember } from '../store/useStore';
import { addDays, diffDays, isDateKey, monthWeeks } from '../lib/dates';
import { parseData } from '../store/storage';

const member = (id: string, over: Partial<Member> = {}): Member => ({
  id, name: id, team: 'A', qualifications: [], availableHours: { start: '08:00', end: '18:00' },
  availableAreas: [], notes: '', isActive: true, createdAt: '', updatedAt: '', ...over,
});
const project = (id: string, over: Partial<Project> = {}): Project => ({
  id, name: id, date: '2026-09-01', workTime: { start: '09:00', end: '17:00' }, location: '', workContent: '',
  requiredMembers: 2, notes: '', assignedMembers: [], externalPartners: [], labelIds: [],
  workflowStatus: 'todo', priority: 'medium', isActive: true, createdAt: '', updatedAt: '', ...over,
});
const event = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e', title: '年休', date: '2026-09-07', isAllDay: true, color: '#000000', memo: '', memberIds: ['a'],
  eventType: 'nenkyu', createdAt: '', updatedAt: '', ...over,
});

describe('空き判定', () => {
  const trip = project('出張', { date: '2026-09-01', endDate: '2026-09-10', assignedMembers: ['a'] });

  it('9/1〜9/10 に出ている人は 9/7 の別案件に選べない', () => {
    const r = getMemberAvailability('a', { start: '2026-09-07', end: '2026-09-07' }, [trip], []);
    expect(r.available).toBe(false);
    expect(r.reason).toContain('出張');
  });
  it('翌日からは選べる。自分の案件自体は重なりに数えない', () => {
    expect(getMemberAvailability('a', { start: '2026-09-11', end: '2026-09-11' }, [trip], []).available).toBe(true);
    expect(getMemberAvailability('a', { start: '2026-09-01', end: '2026-09-10' }, [trip], [], '出張').available).toBe(true);
  });
  it('休暇は塞ぐが、会議・待機は塞がない', () => {
    const day = { start: '2026-09-07', end: '2026-09-07' };
    expect(getMemberAvailability('a', day, [], [event()]).available).toBe(false);
    expect(getMemberAvailability('a', day, [], [event({ eventType: 'taiki' })]).available).toBe(true);
  });
  it('車両の重複使用を見つける', () => {
    const v = { id: 'v', name: 'v', category: 'wcab' as const, isActive: true, createdAt: '', updatedAt: '' };
    const p = project('p', { assignedVehicleIds: ['v'] });
    expect(getVehicleAvailability(v, { start: '2026-09-01', end: '2026-09-02' }, [p]).available).toBe(false);
  });
  it('エリア外・稼働時間外を注意として返す', () => {
    const m = member('a', { availableAreas: ['東京都'] });
    expect(getMemberCautions(m, project('p', { location: '大阪府堺市' }))).toContain('エリア外');
    expect(getMemberCautions(m, project('p', { location: '東京都中央区' }))).toEqual([]);
    expect(getMemberCautions(m, project('p', { location: '本社', workTime: { start: '06:00', end: '12:00' } }))).toHaveLength(1);
  });
});

describe('競合の検出', () => {
  it('開始日が違っても、日程が重なる複数日案件を見つける', () => {
    const list = findConflicts([
      project('p1', { date: '2026-09-01', endDate: '2026-09-10', assignedMembers: ['a'] }),
      project('p2', { date: '2026-09-07', assignedMembers: ['a'] }),
    ], [member('a')], []);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: 'double', start: '2026-09-07', end: '2026-09-07' });
  });
  it('個別の始/終で午前と午後に分かれていれば競合ではない', () => {
    const list = findConflicts([
      project('p1', { assignedMembers: ['a'], memberTimes: { a: { start: '08:00', end: '12:00' } } }),
      project('p2', { assignedMembers: ['a'], memberTimes: { a: { start: '13:00', end: '17:00' } } }),
    ], [member('a')], []);
    expect(list).toEqual([]);
  });
  it('休みの日に配置されていれば知らせる', () => {
    const list = findConflicts([project('p', { endDate: '2026-09-10', assignedMembers: ['a'] })], [member('a')], [event()]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: 'absence', detail: '年休' });
  });
  it('夜勤（日またぎ）を扱う', () => {
    expect(isTimeOverlap({ start: '22:00', end: '05:00' }, { start: '20:00', end: '23:00' })).toBe(true);
    expect(isTimeOverlap({ start: '22:00', end: '05:00' }, { start: '09:00', end: '17:00' })).toBe(false);
  });
});

describe('配置', () => {
  it('リーダー兼連絡係を外すと、役割・時間・略号も消える', () => {
    const p = project('p', {
      assignedMembers: ['a', 'b'], leadMemberId: 'a', contactMemberId: 'a',
      memberTimes: { a: { start: '08:00', end: '12:00' } }, memberRoleCodes: { a: '幅', b: 'W' },
    });
    expect({ ...p, ...withoutMember(p, 'a') }).toMatchObject({
      assignedMembers: ['b'], leadMemberId: undefined, contactMemberId: undefined, memberTimes: {}, memberRoleCodes: { b: 'W' },
    });
  });
  it('人数と、その日の空き・不在を数える', () => {
    const p = project('p', { assignedMembers: ['a'], requiredMembers: 4, externalPartners: [{ partnerId: 'x', memberCount: 2, representativeName: '' }] });
    expect(headcount(p)).toMatchObject({ staff: 1, external: 2, total: 3, shortage: 1 });
    const r = dayRoster('2026-09-01', [p], [member('a'), member('b'), member('c')], [event({ date: '2026-09-01', memberIds: ['b'] })]);
    expect([r.working, r.absent.map((x) => x.member), r.free].map((l) => l.map((m) => m.id))).toEqual([['a'], ['b'], ['c']]);
  });
});

describe('日付と帯の配置', () => {
  it('月・年をまたいで計算できる', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(diffDays('2026-02-28', '2026-03-01')).toBe(1);
    expect(isDateKey('2026-02-30')).toBe(false);
    expect(monthWeeks(2026, 11)[0][0]).toBe('2026-11-29');
  });
  it('重なる帯は別の段、続く帯は同じ段', () => {
    const { items, laneCount } = assignLanes([{ start: 0, end: 2 }, { start: 1, end: 1 }, { start: 3, end: 4 }]);
    expect(laneCount).toBe(2);
    expect(items.map((i) => i.lane)).toEqual([0, 1, 0]);
  });
});

describe('バックアップの読み込み', () => {
  it('壊れたファイルは拒否し、足りない項目は補う', () => {
    expect(parseData({ foo: 1 })).toBeNull();
    expect(parseData({ members: [], projects: [{ id: 1 }] })).toBeNull();
    expect(parseData({ members: [], projects: [{ id: 'p', name: 'p' }] })?.projects[0].assignedMembers).toEqual([]);
  });
});
