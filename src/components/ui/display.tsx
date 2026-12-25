import { ReactNode } from 'react';
import { cn } from '../../lib/cn';

type Tone = 'neutral' | 'primary' | 'ok' | 'warn' | 'danger';

const TONES: Record<Tone, string> = {
  neutral: 'bg-muted text-muted-foreground',
  primary: 'bg-accent text-accent-foreground',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
};

export const Badge = ({ tone = 'neutral', className, children }: { tone?: Tone; className?: string; children: ReactNode }) => (
  <span
    className={cn(
      'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium [&_svg]:h-3 [&_svg]:w-3',
      TONES[tone],
      className
    )}
  >
    {children}
  </span>
);

interface SectionProps {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export const Section = ({ title, action, children, className, bodyClassName }: SectionProps) => (
  <section className={cn('rounded-xl border bg-card', className)}>
    <div className="flex min-h-12 items-center justify-between gap-3 border-b px-4 py-2">
      <h2 className="flex items-center gap-2 text-sm font-bold">{title}</h2>
      {action}
    </div>
    <div className={cn('p-4', bodyClassName)}>{children}</div>
  </section>
);

export const EmptyState = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="flex flex-col items-center px-4 py-10 text-center">
    <p className="font-medium">{title}</p>
    {children && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{children}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

interface PageHeaderProps {
  title: ReactNode;
  children?: ReactNode; // 右側の操作
  back?: ReactNode;
}

export const PageHeader = ({ title, children, back }: PageHeaderProps) => (
  <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-card px-4 py-3 md:px-6 print:hidden">
    {back}
    <h1 className="mr-auto min-w-0 text-lg font-bold md:text-xl">{title}</h1>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </header>
);
