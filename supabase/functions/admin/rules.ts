/** Who may do what in the admin function (PROJECT.md §2, §9). Pure, so it is unit-tested. */
import { AppError } from '../_shared/errors.ts';
import type { AdminRequest } from '../_shared/schemas.ts';

export type OrgRole = 'member' | 'admin' | 'owner';

export interface Member {
  id: string;
  orgId: string;
  orgRole: OrgRole;
  isActive: boolean;
}

export function assertOrgAdmin(actor: Member | undefined): asserts actor is Member {
  if (!actor || !actor.isActive || actor.orgRole === 'member') {
    throw new AppError('forbidden', 'Only organization admins can do this');
  }
}

/** Org admins must have completed MFA (aal2) unless the organization switched the requirement off. */
export function assertMfa(aal: 'aal1' | 'aal2' | undefined, required: boolean): void {
  if (required && aal !== 'aal2') throw new AppError('forbidden', 'Multi-factor authentication (aal2) is required');
}

/** Another member of the actor's organization; others look like missing users. */
export function assertSameOrg(actor: Member, target: Member | undefined): asserts target is Member {
  if (!target || target.orgId !== actor.orgId) throw new AppError('not_found', 'User not found');
}

/**
 * Org role rules: nobody changes their own role or deactivates themselves (no lock-out);
 * only owners grant, take or touch the owner role; the last active owner cannot be removed.
 */
export function checkOrgRoleChange(
  actor: Member,
  target: Member,
  next: OrgRole | 'deactivated',
  activeOwners: number,
): void {
  if (actor.id === target.id) {
    throw new AppError('bad_request', 'You cannot change your own role or deactivate yourself');
  }
  const touchesOwner = target.orgRole === 'owner' || next === 'owner';
  if (touchesOwner && actor.orgRole !== 'owner') {
    throw new AppError('forbidden', 'Only owners can grant or change the owner role');
  }
  if (target.orgRole === 'owner' && next !== 'owner' && target.isActive && activeOwners <= 1) {
    throw new AppError('conflict', 'The organization needs at least one active owner');
  }
}

/** Inviting with an elevated role follows the same rule as granting it. */
export function checkInviteRole(actor: Member, orgRole: OrgRole): void {
  if (orgRole === 'owner' && actor.orgRole !== 'owner') {
    throw new AppError('forbidden', 'Only owners can grant the owner role');
  }
}

export function auditAction(request: AdminRequest): string {
  return `admin.${request.action}`;
}
