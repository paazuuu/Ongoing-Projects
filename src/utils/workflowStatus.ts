import { ProjectPriority, ProjectWorkflowStatus } from '../types';

export const WORKFLOW_STATUSES: ProjectWorkflowStatus[] = ['todo', 'in_progress', 'done'];

export const workflowStatusLabel = (status: ProjectWorkflowStatus): string => {
  switch (status) {
    case 'todo':
      return '未着手';
    case 'in_progress':
      return '進行中';
    case 'done':
      return '完了';
  }
};

export const priorityLabel = (priority: ProjectPriority): string => {
  switch (priority) {
    case 'low':
      return '低';
    case 'medium':
      return '中';
    case 'high':
      return '高';
  }
};
