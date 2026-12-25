import { and, eq, or } from 'drizzle-orm';
import type { AuthUser } from '../bindings';
import type { Db } from '../db/client';
import { projectMemberAssignments, projects } from '../db/schema';

/**
 * その人が見てよい案件のID。管理者は制限なし（null）。
 * 作業員は、自分が配置されている（またはリーダーの）案件だけ。
 */
export const visibleProjectIds = async (db: Db, user: AuthUser): Promise<Set<string> | null> => {
  if (user.role === 'admin') return null;
  if (!user.memberId) return new Set();
  const rows = await db
    .selectDistinct({ id: projects.id })
    .from(projects)
    .leftJoin(projectMemberAssignments, eq(projectMemberAssignments.projectId, projects.id))
    .where(
      and(
        eq(projects.isActive, true),
        or(eq(projectMemberAssignments.memberId, user.memberId), eq(projects.leadMemberId, user.memberId))
      )
    );
  return new Set(rows.map((r) => r.id));
};

export const canSeeProject = async (db: Db, user: AuthUser, projectId: string): Promise<boolean> => {
  const ids = await visibleProjectIds(db, user);
  return ids === null || ids.has(projectId);
};
