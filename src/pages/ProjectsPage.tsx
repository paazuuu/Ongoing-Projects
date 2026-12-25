import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, FolderPlus } from 'lucide-react';
import { Project } from '../types';
import { cn } from '../lib/cn';
import { formatRange, todayKey } from '../lib/dates';
import { projectDateRange } from '../utils/availability';
import { applyProjectFilter, emptyProjectFilter } from '../utils/projectFilter';
import { headcount } from '../utils/staffing';
import { WORKFLOW_STATUSES } from '../utils/workflowStatus';
import { updateProject, useActiveMembers, useActiveProjects, useIsAdmin, useStore } from '../store/useStore';
import { toastUndo } from '../store/ui';
import { Button, buttonClass } from '../components/ui/button';
import { EmptyState, PageHeader } from '../components/ui/display';
import { Segmented } from '../components/ui/form';
import { surname } from '../components/shared/member';
import { Headcount, LabelTags, PriorityMark, ProjectDot, StatusBadge } from '../components/shared/project';
import { ProjectFilterBar } from '../components/shared/ProjectFilterBar';

type Scope = 'current' | 'past' | 'deleted';
type SortKey = 'date' | 'jobNo' | 'name' | 'customerName' | 'status' | 'shortage';

const SORTS: Record<SortKey, (a: Project, b: Project) => number> = {
  date: (a, b) => a.date.localeCompare(b.date),
  jobNo: (a, b) => (a.jobNo ?? '').localeCompare(b.jobNo ?? '', 'ja', { numeric: true }),
  name: (a, b) => a.name.localeCompare(b.name, 'ja'),
  customerName: (a, b) => (a.customerName ?? '').localeCompare(b.customerName ?? '', 'ja'),
  status: (a, b) => WORKFLOW_STATUSES.indexOf(a.workflowStatus) - WORKFLOW_STATUSES.indexOf(b.workflowStatus),
  shortage: (a, b) => headcount(b).shortage - headcount(a).shortage,
};

export const ProjectsPage = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const allProjects = useStore((s) => s.projects);
  const active = useActiveProjects();
  const isAdmin = useIsAdmin();
  const members = useActiveMembers();
  const labels = useStore((s) => s.labels);
  const [filter, setFilter] = useState(emptyProjectFilter);
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'date', asc: true });
  const raw = params.get('view');
  const scope: Scope = raw === 'past' || (raw === 'deleted' && isAdmin) ? raw : 'current';

  const rows = useMemo(() => {
    const today = todayKey();
    const inScope =
      scope === 'deleted'
        ? allProjects.filter((p) => !p.isActive)
        : active.filter((p) => (projectDateRange(p).end < today) === (scope === 'past'));
    const compare = SORTS[sort.key];
    // 過去は新しい順から見たいので、日付順のときだけ向きを逆にする
    const direction = (sort.asc ? 1 : -1) * (scope === 'past' && sort.key === 'date' ? -1 : 1);
    return applyProjectFilter(inScope, filter).sort((a, b) => compare(a, b) * direction || a.date.localeCompare(b.date));
  }, [allProjects, active, scope, filter, sort]);

  const SortHead = ({ id, children }: { id: SortKey; children: string }) => (
    <th scope="col" className="px-3 py-2 font-medium" aria-sort={sort.key === id ? (sort.asc ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => setSort((s) => ({ key: id, asc: s.key === id ? !s.asc : true }))} className="inline-flex items-center gap-1 hover:text-foreground">
        {children}
        {sort.key === id && (sort.asc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );

  const restore = (p: Project) => {
    updateProject(p.id, { isActive: true });
    toastUndo(`「${p.name}」を復元しました`, () => updateProject(p.id, { isActive: false }));
  };

  return (
    <>
      <PageHeader title={isAdmin ? '案件一覧' : '自分の案件'}>
        <Segmented
          label="表示する案件"
          value={scope}
          onChange={(v) => setParams(v === 'current' ? {} : { view: v }, { replace: true })}
          options={[{ value: 'current', label: '今後・進行中' }, { value: 'past', label: '過去' }, ...(isAdmin ? [{ value: 'deleted' as const, label: '削除済み' }] : [])]}
        />
        {isAdmin && (
          <Link to="/projects/new" className={buttonClass('primary')}>
            <FolderPlus />
            案件を作る
          </Link>
        )}
      </PageHeader>
      <ProjectFilterBar filter={filter} onChange={setFilter} count={rows.length} />

      {rows.length === 0 ? (
        <EmptyState title="該当する案件はありません" />
      ) : (
        <>
          <div className="hidden overflow-x-auto p-4 md:block md:p-6">
            <table className="w-full overflow-hidden rounded-xl border bg-card text-sm">
              <thead className="border-b bg-muted/60 text-left text-xs text-muted-foreground">
                <tr>
                  <SortHead id="date">日程</SortHead>
                  <SortHead id="jobNo">JOB No.</SortHead>
                  <SortHead id="name">案件名</SortHead>
                  <SortHead id="customerName">顧客名</SortHead>
                  <th scope="col" className="hidden px-3 py-2 font-medium xl:table-cell">営業担当</th>
                  <th scope="col" className="hidden px-3 py-2 font-medium xl:table-cell">発注形態</th>
                  <th scope="col" className="hidden px-3 py-2 font-medium lg:table-cell">場所</th>
                  <SortHead id="shortage">人員</SortHead>
                  <SortHead id="status">状態</SortHead>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((p) => {
                  const r = projectDateRange(p);
                  return (
                    <tr key={p.id} onClick={() => p.isActive && navigate(`/projects/${p.id}`)} className={cn(p.isActive && 'cursor-pointer hover:bg-muted/60')}>
                      <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">{formatRange(r.start, r.end)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted-foreground">{p.jobNo ?? '—'}</td>
                      <td className="min-w-[14rem] px-3 py-2.5">
                        <span className="flex items-center gap-2">
                          <ProjectDot projectId={p.id} className="h-5" />
                          {p.isActive ? <Link to={`/projects/${p.id}`} onClick={(e) => e.stopPropagation()} className="font-medium hover:underline">{p.name}</Link> : p.name}
                          <PriorityMark priority={p.priority} />
                          <LabelTags labels={labels} ids={p.labelIds} />
                        </span>
                      </td>
                      <td className="px-3 py-2.5">{p.customerName ?? '—'}</td>
                      <td className="hidden px-3 py-2.5 xl:table-cell">{p.salesRep ?? '—'}</td>
                      <td className="hidden px-3 py-2.5 xl:table-cell">{p.orderType ?? '—'}</td>
                      <td className="hidden px-3 py-2.5 lg:table-cell">{p.location}</td>
                      <td className="px-3 py-2.5"><Headcount project={p} /></td>
                      <td className="px-3 py-2.5">
                        {p.isActive ? <StatusBadge status={p.workflowStatus} /> : <Button size="sm" onClick={() => restore(p)}>復元</Button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="divide-y border-b bg-card md:hidden">
            {rows.map((p) => {
              const r = projectDateRange(p);
              const crew = members.filter((m) => p.assignedMembers.includes(m.id));
              const body = (
                <>
                  <span className="flex flex-wrap items-center gap-2">
                    <ProjectDot projectId={p.id} className="h-5" />
                    <span className="min-w-0 flex-1 font-bold">{p.name}</span>
                    <StatusBadge status={p.workflowStatus} />
                  </span>
                  <span className="mt-1 block text-sm tabular-nums text-muted-foreground">
                    {formatRange(r.start, r.end)}　{p.location}
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Headcount project={p} />
                    <span className="text-sm">{crew.map((m) => surname(m.name)).join('・')}</span>
                    <PriorityMark priority={p.priority} />
                  </span>
                </>
              );
              return (
                <li key={p.id} className="px-4 py-3">
                  {p.isActive ? <Link to={`/projects/${p.id}`} className="block">{body}</Link> : <>{body}<Button size="sm" className="mt-2" onClick={() => restore(p)}>復元</Button></>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
};
