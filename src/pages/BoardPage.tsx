import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DragDropContext, Draggable, Droppable, DropResult } from '@hello-pangea/dnd';
import { CalendarDays, ListChecks, TriangleAlert } from 'lucide-react';
import { Project, ProjectWorkflowStatus } from '../types';
import { cn } from '../lib/cn';
import { formatRange } from '../lib/dates';
import { projectDateRange } from '../utils/availability';
import { applyProjectFilter, emptyProjectFilter } from '../utils/projectFilter';
import { WORKFLOW_STATUSES, workflowStatusLabel } from '../utils/workflowStatus';
import { updateProject, useActiveMembers, useActiveProjects, useChecklistSummary, useConflicts, useStore } from '../store/useStore';
import { toastUndo } from '../store/ui';
import { PageHeader } from '../components/ui/display';
import { Segmented } from '../components/ui/form';
import { CrewNames } from '../components/shared/member';
import { Headcount, LabelTags, PriorityMark, ProjectDot } from '../components/shared/project';
import { ProjectFilterBar } from '../components/shared/ProjectFilterBar';

const Card = ({ project, hasConflict }: { project: Project; hasConflict: boolean }) => {
  const labels = useStore((s) => s.labels);
  const members = useActiveMembers();
  const checklist = useChecklistSummary(project);
  const range = projectDateRange(project);
  return (
    <>
      <div className="flex items-start gap-2">
        <ProjectDot projectId={project.id} className="mt-1 h-4" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-snug">{project.name}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {[project.jobNo && `JOB ${project.jobNo}`, project.customerName].filter(Boolean).join('　')}
          </p>
        </div>
      </div>
      {hasConflict && (
        <p className="mt-2 flex items-center gap-1 text-xs font-medium text-danger">
          <TriangleAlert className="h-3.5 w-3.5" />
          人員の重なりがあります
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <PriorityMark priority={project.priority} />
        <LabelTags labels={labels} ids={project.labelIds} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1 tabular-nums"><CalendarDays className="h-3.5 w-3.5" />{formatRange(range.start, range.end)}</span>
        {checklist.total > 0 && (
          <span className={cn('inline-flex items-center gap-1 tabular-nums', checklist.done === checklist.total && 'text-ok')}>
            <ListChecks className="h-3.5 w-3.5" />{checklist.done}/{checklist.total}
          </span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t pt-2">
        <CrewNames project={project} members={members} className="text-xs" />
        <Headcount project={project} />
      </div>
    </>
  );
};

export const BoardPage = () => {
  const navigate = useNavigate();
  const projects = useActiveProjects();
  const conflicts = useConflicts();
  const [filter, setFilter] = useState(emptyProjectFilter);
  const [mobileStatus, setMobileStatus] = useState<ProjectWorkflowStatus>('todo');
  const visible = useMemo(() => applyProjectFilter(projects, filter).sort((a, b) => a.date.localeCompare(b.date)), [projects, filter]);
  const conflictIds = useMemo(() => new Set(conflicts.flatMap((c) => c.projectIds)), [conflicts]);

  const onDragEnd = ({ destination, source, draggableId }: DropResult) => {
    if (!destination || destination.droppableId === source.droppableId) return;
    const status = destination.droppableId as ProjectWorkflowStatus;
    const previous = source.droppableId as ProjectWorkflowStatus;
    updateProject(draggableId, { workflowStatus: status });
    toastUndo(`「${workflowStatusLabel(status)}」に移しました`, () => updateProject(draggableId, { workflowStatus: previous }));
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="ステータスボード" />
      <ProjectFilterBar filter={filter} onChange={setFilter} count={visible.length} />
      <div className="px-4 pt-3 md:hidden">
        <Segmented
          label="ステータス"
          className="flex"
          value={mobileStatus}
          onChange={setMobileStatus}
          options={WORKFLOW_STATUSES.map((s) => ({ value: s, label: `${workflowStatusLabel(s)} ${visible.filter((p) => p.workflowStatus === s).length}` }))}
        />
      </div>
      <DragDropContext onDragEnd={onDragEnd}>
        <div className="grid min-h-0 flex-1 gap-4 p-4 md:grid-cols-3 md:p-6">
          {WORKFLOW_STATUSES.map((status) => {
            const list = visible.filter((p) => p.workflowStatus === status);
            return (
              <section key={status} aria-label={workflowStatusLabel(status)} className={cn('min-h-0 flex-col rounded-xl bg-muted/70 md:flex', mobileStatus === status ? 'flex' : 'hidden')}>
                <h2 className="hidden items-center justify-between px-4 py-3 text-sm font-bold md:flex">
                  {workflowStatusLabel(status)}
                  <span className="font-normal tabular-nums text-muted-foreground">{list.length}</span>
                </h2>
                <Droppable droppableId={status}>
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className={cn('scroll-thin min-h-24 flex-1 overflow-y-auto rounded-xl p-2 md:pt-0', snapshot.isDraggingOver && 'bg-accent')}
                    >
                      {list.map((p, index) => (
                        <Draggable key={p.id} draggableId={p.id} index={index}>
                          {(drag, dragState) => (
                            <article
                              ref={drag.innerRef}
                              {...drag.draggableProps}
                              {...drag.dragHandleProps}
                              onClick={() => navigate(`/projects/${p.id}`)}
                              onKeyDown={(e) => e.key === 'Enter' && navigate(`/projects/${p.id}`)}
                              aria-label={`${p.name}。Enterで開く、スペースで移動`}
                              className={cn('mb-2 cursor-pointer rounded-lg border bg-card p-3 hover:border-input', dragState.isDragging && 'shadow-lg')}
                            >
                              <Card project={p} hasConflict={conflictIds.has(p.id)} />
                            </article>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                      {list.length === 0 && !snapshot.isDraggingOver && <p className="py-8 text-center text-sm text-muted-foreground">案件はありません</p>}
                    </div>
                  )}
                </Droppable>
              </section>
            );
          })}
        </div>
      </DragDropContext>
    </div>
  );
};
