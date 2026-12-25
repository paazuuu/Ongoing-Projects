import { useMemo } from 'react';
import { Printer } from 'lucide-react';
import { Project } from '../types';
import { addDays, eachDay, formatFull, formatShort, todayKey } from '../lib/dates';
import { projectDateRange } from '../utils/availability';
import { memberTime } from '../utils/conflicts';
import { getEventType } from '../utils/eventTypes';
import { dayRoster } from '../utils/staffing';
import { vehicleCategoryLabel } from '../utils/vehicles';
import { useActiveMembers, useActiveProjects, useStore } from '../store/useStore';
import { Button } from '../components/ui/button';
import { PageHeader } from '../components/ui/display';
import { Stepper, useDateParam } from '../components/shared/Stepper';

const cell = 'border border-neutral-400 px-1.5 py-1 align-top';
const head = `${cell} whitespace-nowrap bg-neutral-100 text-left font-medium`;

const JobSheet = ({ project, dateKey }: { project: Project; dateKey: string }) => {
  const members = useStore((s) => s.members);
  const partners = useStore((s) => s.externalPartners);
  const vehicles = useStore((s) => s.vehicles);
  const range = projectDateRange(project);
  const days = eachDay(range.start, range.end);
  const crew = members
    .filter((m) => project.assignedMembers.includes(m.id))
    .sort((a, b) => Number(b.id === project.leadMemberId) - Number(a.id === project.leadMemberId));
  const cars = vehicles.filter((v) => project.assignedVehicleIds?.includes(v.id));

  return (
    <table className="print-keep mb-3 w-full table-fixed border-collapse text-[11px] leading-snug">
      <colgroup><col className="w-[4.5rem]" /><col /><col className="w-[4.5rem]" /><col /><col className="w-[4.5rem]" /><col /></colgroup>
      <tbody>
        <tr>
          <th scope="row" className={head}>JOB No.</th>
          <td className={`${cell} text-sm font-bold`}>{project.jobNo ?? ''}</td>
          <th scope="row" className={head}>現場名</th>
          <td className={`${cell} text-sm font-bold`} colSpan={3}>
            {project.name}
            {days.length > 1 && <span className="ml-2 text-[11px] font-normal">（{days.indexOf(dateKey) + 1}/{days.length}日目）</span>}
          </td>
        </tr>
        <tr>
          <th scope="row" className={head}>顧客名</th><td className={cell}>{project.customerName}</td>
          <th scope="row" className={head}>営業担当</th><td className={cell}>{project.salesRep}</td>
          <th scope="row" className={head}>発注形態</th><td className={cell}>{project.orderType}</td>
        </tr>
        <tr>
          <th scope="row" className={head}>場所</th><td className={cell} colSpan={3}>{project.location}</td>
          <th scope="row" className={head}>始〜終</th><td className={`${cell} font-bold tabular-nums`}>{project.workTime.start}〜{project.workTime.end}</td>
        </tr>
        <tr><th scope="row" className={head}>作業内容</th><td className={cell} colSpan={5}>{project.workContent}</td></tr>
        <tr>
          <th scope="row" className={head}>社員</th>
          <td className={cell} colSpan={5}>
            {crew.length === 0 && '未定'}
            <ul className="grid grid-cols-2 gap-x-6">
              {crew.map((m) => {
                const t = memberTime(project, m.id);
                const code = project.memberRoleCodes?.[m.id];
                return (
                  <li key={m.id} className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="font-bold">{m.name}</span>
                    {m.id === project.leadMemberId && <span className="border border-neutral-500 px-0.5 text-[9px]">リーダー</span>}
                    {m.id === project.contactMemberId && <span className="border border-neutral-500 px-0.5 text-[9px]">★連絡係</span>}
                    {code && <span className="bg-neutral-800 px-1 text-[9px] font-bold text-white">{code}</span>}
                    <span className="ml-auto tabular-nums">{t.start}〜{t.end}</span>
                  </li>
                );
              })}
            </ul>
          </td>
        </tr>
        {project.externalPartners.map((a) => {
          const isVehicle = a.kind === 'hired_vehicle';
          return (
            <tr key={a.partnerId}>
              <th scope="row" className={head}>{isVehicle ? '傭車' : '下請'}</th>
              <td className={cell} colSpan={5}>
                <span className="font-bold">{partners.find((p) => p.id === a.partnerId)?.name}</span>
                <span className="ml-3">{a.memberCount}{isVehicle ? '台' : '名'}</span>
                {a.representativeName && <span className="ml-3">{isVehicle ? '氏名' : '代表'}: {a.representativeName}</span>}
                {isVehicle && a.vehicleNumber && <span className="ml-3">車番: {a.vehicleNumber}</span>}
                {isVehicle && a.vehicleType && <span className="ml-3">車種: {a.vehicleType}</span>}
                {(a.startTime || a.endTime) && <span className="ml-3 tabular-nums">{a.startTime}〜{a.endTime}</span>}
              </td>
            </tr>
          );
        })}
        {cars.length > 0 && (
          <tr>
            <th scope="row" className={head}>車両</th>
            <td className={cell} colSpan={5}>{cars.map((v) => `${v.name}（${vehicleCategoryLabel(v.category)}${v.plateNumber ? ` ${v.plateNumber}` : ''}）`).join('　')}</td>
          </tr>
        )}
        {project.notes && <tr><th scope="row" className={head}>備考</th><td className={cell} colSpan={5}>{project.notes}</td></tr>}
      </tbody>
    </table>
  );
};

export const WorkPlanPage = () => {
  const [date, setDate] = useDateParam();
  const projects = useActiveProjects();
  const members = useActiveMembers();
  const events = useStore((s) => s.calendarEvents);
  const roster = useMemo(() => dayRoster(date, projects, members, events), [date, projects, members, events]);
  const jobs = [...roster.projects].sort((a, b) => (a.jobNo ?? '~').localeCompare(b.jobNo ?? '~', 'ja', { numeric: true }));
  const dayEvents = events.filter((e) => e.date === date);

  const sum = (kind: 'subcontractor' | 'hired_vehicle') =>
    jobs.flatMap((p) => p.externalPartners).filter((a) => (a.kind ?? 'subcontractor') === kind).reduce((n, a) => n + a.memberCount, 0);
  const summary = [
    `現場 ${jobs.length}件`,
    `社員 ${roster.working.length}名`,
    sum('subcontractor') > 0 && `下請 ${sum('subcontractor')}名`,
    sum('hired_vehicle') > 0 && `傭車 ${sum('hired_vehicle')}台`,
  ].filter(Boolean).join('　');

  return (
    <>
      <PageHeader title="作業計画表">
        <Stepper label={formatShort(date)} unit="日" isToday={date === todayKey()} onStep={(d) => setDate(addDays(date, d))} onToday={() => setDate(todayKey())} />
        <Button onClick={() => setDate(addDays(todayKey(), 1))}>明日</Button>
        <Button variant="primary" onClick={() => window.print()}><Printer />印刷・PDF</Button>
      </PageHeader>
      <div className="overflow-x-auto p-4 md:p-6 print:overflow-visible print:p-0">
        {/* 紙に出るものなので、画面が暗い設定でも白い紙として見せる */}
        <div className="mx-auto min-w-[42rem] max-w-[190mm] bg-white p-6 text-neutral-900 shadow-sm print:min-w-0 print:max-w-none print:p-px print:shadow-none">
          <div className="mb-3 flex items-end justify-between border-b-2 border-neutral-900 pb-1.5">
            <h2 className="text-lg font-bold">作業計画表</h2>
            <div className="text-right">
              <p className="font-bold">{formatFull(date)}</p>
              <p className="text-xs">{summary}</p>
            </div>
          </div>
          {jobs.map((p) => <JobSheet key={p.id} project={p} dateKey={date} />)}
          {jobs.length === 0 && <p className="py-12 text-center text-sm text-neutral-600">この日に動く現場はありません</p>}
          {dayEvents.length > 0 && (
            <table className="print-keep w-full border-collapse text-[11px]">
              <tbody>
                <tr>
                  <th scope="row" className={`${head} w-[4.5rem]`}>勤怠・予定</th>
                  <td className={cell}>
                    {dayEvents.map((e) => (
                      <span key={e.id} className="mr-4 inline-block">
                        <span className="font-bold">{getEventType(e.eventType)?.label ?? e.title}</span>{' '}
                        {e.memberIds.length === 0 ? `全員${e.isAllDay ? '' : ` ${e.startTime}〜${e.endTime}`}` : members.filter((m) => e.memberIds.includes(m.id)).map((m) => m.name).join('・')}
                      </span>
                    ))}
                  </td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
};
