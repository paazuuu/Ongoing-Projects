import { ReactNode, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Command } from 'cmdk';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { CalendarPlus, FolderPlus, Search } from 'lucide-react';
import { formatRange } from '../../lib/dates';
import { projectDateRange } from '../../utils/availability';
import { useActiveMembers, useActiveProjects, useIsAdmin } from '../../store/useStore';
import { openEvent, useUi } from '../../store/ui';
import { MemberAvatar } from '../shared/member';
import { ProjectDot } from '../shared/project';
import { navGroups } from './nav';

const close = () => useUi.setState({ paletteOpen: false });

const Item = ({ value, onSelect, children }: { value: string; onSelect: () => void; children: ReactNode }) => (
  <Command.Item
    value={value}
    onSelect={() => {
      close();
      onSelect();
    }}
    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm data-[selected=true]:bg-muted md:min-h-9 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:text-muted-foreground"
  >
    {children}
  </Command.Item>
);

const groupClass =
  '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted-foreground';

export const CommandPalette = () => {
  const open = useUi((s) => s.paletteOpen);
  const navigate = useNavigate();
  const projects = useActiveProjects();
  const members = useActiveMembers();
  const isAdmin = useIsAdmin();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        useUi.setState((s) => ({ paletteOpen: !s.paletteOpen }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(paletteOpen) => useUi.setState({ paletteOpen })}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/45 animate-fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-x-3 top-3 z-50 overflow-hidden rounded-xl border bg-card shadow-xl outline-none animate-fade-in md:inset-x-auto md:left-1/2 md:top-[12vh] md:w-full md:max-w-xl md:-translate-x-1/2"
        >
          <DialogPrimitive.Title className="sr-only">検索</DialogPrimitive.Title>
          <Command
            // あいまい一致だと日本語で無関係な候補が出るため、含まれるかどうかで絞る
            filter={(value, search) =>
              search.toLowerCase().split(/\s+/).every((word) => value.toLowerCase().includes(word)) ? 1 : 0
            }
          >
            <div className="flex items-center gap-2 border-b px-4">
              <Search className="h-4 w-4 text-muted-foreground" />
              <Command.Input
                autoFocus
                placeholder={isAdmin ? '案件名・JOB No.・顧客・作業員・画面を検索' : '案件名・JOB No.・顧客・画面を検索'}
                className="h-12 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
              />
            </div>
            <Command.List className="max-h-[60vh] overflow-y-auto p-1.5">
              <Command.Empty className="px-3 py-8 text-center text-sm text-muted-foreground">
                見つかりませんでした
              </Command.Empty>
              <Command.Group heading="案件" className={groupClass}>
                {projects.map((p) => {
                  const r = projectDateRange(p);
                  return (
                    <Item
                      key={p.id}
                      value={`${p.name} ${p.jobNo ?? ''} ${p.customerName ?? ''} ${p.salesRep ?? ''} ${p.location} ${p.workContent} ${p.id}`}
                      onSelect={() => navigate(`/projects/${p.id}`)}
                    >
                      <ProjectDot projectId={p.id} className="h-5" />
                      <span className="min-w-0 flex-1 truncate">
                        {p.name}
                        {p.customerName && <span className="ml-2 text-xs text-muted-foreground">{p.customerName}</span>}
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{formatRange(r.start, r.end)}</span>
                    </Item>
                  );
                })}
              </Command.Group>
              {isAdmin && <Command.Group heading="作業員" className={groupClass}>
                {members.map((m) => (
                  <Item
                    key={m.id}
                    value={`${m.name} ${m.name.replace(/\s/g, '')} ${m.team} ${m.qualifications.join(' ')} ${m.id}`}
                    onSelect={() => navigate(`/members/${m.id}`)}
                  >
                    <MemberAvatar member={m} size="sm" />
                    <span className="flex-1 truncate">{m.name}</span>
                    <span className="text-xs text-muted-foreground">{m.team}</span>
                  </Item>
                ))}
              </Command.Group>}
              <Command.Group heading="操作" className={groupClass}>
                {isAdmin && (
                  <Item value="新しい案件を作る 新規プロジェクト" onSelect={() => navigate('/projects/new')}>
                    <FolderPlus />
                    新しい案件を作る
                  </Item>
                )}
                <Item value="予定・休みを入れる 勤怠 年休" onSelect={() => openEvent({})}>
                  <CalendarPlus />
                  予定・休みを入れる
                </Item>
              </Command.Group>
              <Command.Group heading="画面" className={groupClass}>
                {navGroups(isAdmin).flatMap((g) => g.items).map((n) => (
                  <Item key={n.to} value={`${n.label} 画面`} onSelect={() => navigate(n.to)}>
                    <n.icon />
                    {n.label}
                  </Item>
                ))}
              </Command.Group>
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};
