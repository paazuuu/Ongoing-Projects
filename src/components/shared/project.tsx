import { Flag } from 'lucide-react';
import { Label, Project, ProjectWorkflowStatus } from '../../types';
import { cn } from '../../lib/cn';
import { projectColor, readableOn } from '../../lib/colors';
import { workflowStatusLabel } from '../../utils/workflowStatus';
import { headcount } from '../../utils/staffing';
import { Badge } from '../ui/display';

export const ProjectDot = ({ projectId, className }: { projectId: string; className?: string }) => (
  <span aria-hidden className={cn('h-3 w-1 shrink-0 rounded-full', className)} style={{ backgroundColor: projectColor(projectId) }} />
);

export const StatusBadge = ({ status }: { status: ProjectWorkflowStatus }) => (
  <Badge tone={status === 'done' ? 'ok' : status === 'in_progress' ? 'primary' : 'neutral'}>{workflowStatusLabel(status)}</Badge>
);

/** 優先度は「高」だけを目立たせる。全部に印を付けると急ぎが埋もれるため */
export const PriorityMark = ({ priority }: { priority: Project['priority'] }) =>
  priority === 'high' ? (
    <Badge tone="danger">
      <Flag />
      優先
    </Badge>
  ) : null;

export const LabelTags = ({ labels, ids }: { labels: Label[]; ids: string[] }) => (
  <>
    {labels
      .filter((l) => ids.includes(l.id))
      .map((l) => (
        <span
          key={l.id}
          className="inline-flex shrink-0 rounded-md px-1.5 py-0.5 text-xs font-medium"
          style={{ backgroundColor: l.color, color: readableOn(l.color) }}
        >
          {l.name}
        </span>
      ))}
  </>
);

/** 必要人数に足りているか。色だけでなく言葉でも示す */
export const Headcount = ({ project, showBreakdown }: { project: Project; showBreakdown?: boolean }) => {
  const c = headcount(project);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm tabular-nums">
      <span className="font-medium">
        {c.total}/{c.required}名
      </span>
      {c.shortage > 0 ? <Badge tone="warn">あと{c.shortage}名</Badge> : <Badge tone="ok">充足</Badge>}
      {showBreakdown && c.external > 0 && (
        <span className="text-xs text-muted-foreground">
          社員{c.staff}・社外{c.external}
        </span>
      )}
    </span>
  );
};
