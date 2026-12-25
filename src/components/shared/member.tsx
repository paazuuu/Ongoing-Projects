import { Crown, Star } from 'lucide-react';
import { Member, Project } from '../../types';
import { cn } from '../../lib/cn';

/** 姓を見せる。2文字のイニシャルより、姓のほうが誰か分かる */
export const surname = (name: string): string => name.split(/[\s　]/)[0];

const SIZES = { sm: 'h-7 w-7 text-[11px]', md: 'h-9 w-9 text-xs', lg: 'h-14 w-14 text-base' };

export const MemberAvatar = ({ member, size = 'md', className }: { member: Member; size?: keyof typeof SIZES; className?: string }) => (
  <span
    aria-hidden
    className={cn(
      'inline-flex shrink-0 items-center justify-center rounded-full bg-accent font-bold text-accent-foreground',
      SIZES[size],
      className
    )}
  >
    {surname(member.name).slice(0, 2)}
  </span>
);

export const LeaderIcon = ({ className }: { className?: string }) => (
  <Crown aria-label="リーダー" className={cn('h-3.5 w-3.5 shrink-0 text-warn', className)} />
);

export const ContactIcon = ({ className }: { className?: string }) => (
  <Star aria-label="連絡係" className={cn('h-3.5 w-3.5 shrink-0 fill-warn text-warn', className)} />
);

/** 案件に入っている社員の名前。リーダーと連絡係は印を付け、先頭に置く */
export const CrewNames = ({ project, members, className }: { project: Project; members: Member[]; className?: string }) => {
  const rank = (m: Member) => (m.id === project.leadMemberId ? 0 : m.id === project.contactMemberId ? 1 : 2);
  const crew = members.filter((m) => project.assignedMembers.includes(m.id)).sort((a, b) => rank(a) - rank(b));
  if (crew.length === 0) return <span className={cn('text-sm text-muted-foreground', className)}>社員の配置なし</span>;
  return (
    <span className={cn('flex flex-wrap gap-x-2.5 gap-y-0.5 text-sm', className)}>
      {crew.map((m) => (
        <span key={m.id} className="inline-flex items-center gap-0.5" title={m.name}>
          {m.id === project.leadMemberId && <LeaderIcon />}
          {m.id === project.contactMemberId && <ContactIcon />}
          {surname(m.name)}
        </span>
      ))}
    </span>
  );
};
