import 'server-only';

import { redirect } from 'next/navigation';

import { assertCan, canAny } from '../rbac/guard';
import type { PermissionKey } from '../rbac/permissions';

import {
  getCurrentGuardian,
  getCurrentStudent,
  getCurrentUser,
  type CurrentGuardian,
  type CurrentStudent,
  type CurrentUser,
} from './current-user';

/**
 * Page-level guards for server components. API routes use the handler
 * wrappers instead; these redirect rather than returning a 401, because a
 * person who lands on a page should be sent somewhere useful.
 */

export const requireStaffPage = async (options?: {
  allowPasswordChange?: boolean;
  /** The two-factor set-up page itself, reachable before set-up is done. */
  allowMfaSetup?: boolean;
}): Promise<CurrentUser> => {
  const user = await getCurrentUser();
  if (!user) redirect('/staff/login');
  if (user.mustChangePassword && !options?.allowPasswordChange) redirect('/staff/change-password');
  if (user.mfaRequired && !user.mfaEnabled && !options?.allowMfaSetup) {
    redirect('/admin/account/two-factor?required=1');
  }
  return user;
};

/** Requires every listed permission; otherwise shows the no-access page. */
export const requireStaffPermission = async (
  ...permissions: PermissionKey[]
): Promise<CurrentUser> => {
  const user = await requireStaffPage();
  try {
    assertCan(user, ...permissions);
  } catch {
    redirect('/admin/no-access');
  }
  return user;
};

/** Requires at least one of the listed permissions. */
export const requireAnyStaffPermission = async (
  ...permissions: PermissionKey[]
): Promise<CurrentUser> => {
  const user = await requireStaffPage();
  if (!canAny(user, permissions)) redirect('/admin/no-access');
  return user;
};

export const requireStudentPage = async (options?: {
  allowPasswordChange?: boolean;
}): Promise<CurrentStudent> => {
  const student = await getCurrentStudent();
  if (!student) redirect('/portal/login');
  if (student.mustChangePassword && !options?.allowPasswordChange)
    redirect('/portal/account?first=1');
  return student;
};

export const requireParentPage = async (): Promise<CurrentGuardian> => {
  const guardian = await getCurrentGuardian();
  if (!guardian) redirect('/parent/login');
  return guardian;
};

/** A parent may open a child's pages only when that child is linked to them. */
export const requireParentOfPage = async (studentId: string): Promise<CurrentGuardian> => {
  const guardian = await requireParentPage();
  if (!guardian.childIds.includes(studentId)) redirect('/parent');
  return guardian;
};
