import { describe, expect, it } from 'vitest';
import { buildMatrix, isElevation, type Member, projectRoleRequest, sortMembers } from '@/lib/members/model';

describe('members model', () => {
  it('builds a user × project matrix', () => {
    const m = buildMatrix([
      { user_id: 'u1', project_id: 'p1', role: 'viewer' },
      { user_id: 'u1', project_id: 'p2', role: 'analyst' },
      { user_id: 'u2', project_id: 'p1', role: 'project_admin' },
    ]);
    expect(m.get('u1')?.get('p2')).toBe('analyst');
    expect(m.get('u2')?.get('p1')).toBe('project_admin');
    expect(m.get('u3')).toBeUndefined();
  });

  it('detects elevations for org and project roles', () => {
    expect(isElevation('member', 'admin')).toBe(true);
    expect(isElevation('owner', 'admin')).toBe(false);
    expect(isElevation('none', 'viewer')).toBe(true);
    expect(isElevation('analyst', 'viewer')).toBe(false);
    expect(isElevation('viewer', 'project_admin')).toBe(true);
    expect(isElevation('analyst', 'none')).toBe(false);
  });

  it('turns a matrix change into the admin request', () => {
    expect(projectRoleRequest('u', 'p', 'analyst')).toEqual({ action: 'grant_project_role', userId: 'u', projectId: 'p', role: 'analyst' });
    expect(projectRoleRequest('u', 'p', 'none')).toEqual({ action: 'revoke_project_role', userId: 'u', projectId: 'p' });
  });

  it('lists active members first, by Turkish name order', () => {
    const member = (id: string, fullName: string, isActive = true): Member => ({ id, email: `${id}@x`, fullName, orgRole: 'member', isActive });
    expect(sortMembers([member('a', 'Zeynep'), member('b', 'Çağla'), member('c', 'Can'), member('d', 'Ahmet', false)]).map((m) => m.id))
      .toEqual(['c', 'b', 'a', 'd']);
  });
});
