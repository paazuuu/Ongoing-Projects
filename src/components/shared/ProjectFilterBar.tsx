import { X } from 'lucide-react';
import { emptyProjectFilter, isFilterActive, ProjectFilterState } from '../../utils/projectFilter';
import { useActiveMembers, useIsAdmin, useStore } from '../../store/useStore';
import { Button } from '../ui/button';
import { SearchInput, Select } from '../ui/form';

interface Props {
  filter: ProjectFilterState;
  onChange: (filter: ProjectFilterState) => void;
  count: number;
}

export const ProjectFilterBar = ({ filter, onChange, count }: Props) => {
  const members = useActiveMembers();
  const isAdmin = useIsAdmin();
  const labels = useStore((s) => s.labels);
  const set = (patch: Partial<ProjectFilterState>) => onChange({ ...filter, ...patch });

  return (
    <div className="flex flex-wrap items-center gap-2 border-b bg-card px-4 py-2 md:px-6 print:hidden">
      <SearchInput value={filter.keyword} onChange={(keyword) => set({ keyword })} placeholder="案件名・JOB No.・顧客・場所" className="w-full sm:w-64" />
      {isAdmin && <Select aria-label="作業員" value={filter.memberId} onChange={(e) => set({ memberId: e.target.value })} className="flex-1 sm:w-36 sm:flex-none">
        <option value="">作業員</option>
        {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </Select>}
      <Select aria-label="優先度" value={filter.priority} onChange={(e) => set({ priority: e.target.value as ProjectFilterState['priority'] })} className="flex-1 sm:w-28 sm:flex-none">
        <option value="">優先度</option>
        <option value="high">高</option>
        <option value="medium">中</option>
        <option value="low">低</option>
      </Select>
      <Select aria-label="ラベル" value={filter.labelId} onChange={(e) => set({ labelId: e.target.value })} className="flex-1 sm:w-32 sm:flex-none">
        <option value="">ラベル</option>
        {labels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </Select>
      {isFilterActive(filter) && (
        <Button variant="ghost" onClick={() => onChange(emptyProjectFilter)}>
          <X />
          解除
        </Button>
      )}
      <span className="ml-auto text-sm tabular-nums text-muted-foreground" aria-live="polite">{count}件</span>
    </div>
  );
};
