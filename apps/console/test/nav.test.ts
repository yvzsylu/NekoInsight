import { describe, expect, it } from 'vitest';
import { canOpen, homePath, visibleNav } from '@/lib/nav';
import { effectiveRole, roleAtLeast } from '@/lib/roles';

describe('navigation by role', () => {
  it('viewers only see reports', () => {
    expect(visibleNav({ orgRole: 'member', projectRole: 'viewer' })).toEqual(['reports']);
    expect(homePath({ orgRole: 'member', projectRole: 'viewer' })).toBe('/reports');
  });

  it('analysts ask and read reports, but do not manage data', () => {
    expect(visibleNav({ orgRole: 'member', projectRole: 'analyst' })).toEqual(['ask', 'reports']);
    expect(homePath({ orgRole: 'member', projectRole: 'analyst' })).toBe('/ask');
  });

  it('project admins also manage data and read the project audit log', () => {
    expect(visibleNav({ orgRole: 'member', projectRole: 'project_admin' })).toEqual(['ask', 'reports', 'data', 'audit']);
  });

  it('org admins see everything, members management included', () => {
    const access = { orgRole: 'admin' as const, projectRole: effectiveRole('admin', null) };
    expect(visibleNav(access)).toEqual(['ask', 'reports', 'data', 'members', 'audit']);
  });

  it('without a project only org-level areas remain', () => {
    expect(visibleNav({ orgRole: 'member', projectRole: null })).toEqual([]);
    expect(homePath({ orgRole: 'member', projectRole: null })).toBe('/no-project');
    expect(canOpen('members', { orgRole: 'owner', projectRole: null })).toBe(true);
  });

  it('ranks roles', () => {
    expect(roleAtLeast('analyst', 'viewer')).toBe(true);
    expect(roleAtLeast('viewer', 'analyst')).toBe(false);
    expect(roleAtLeast(null, 'viewer')).toBe(false);
    expect(effectiveRole('member', 'viewer')).toBe('viewer');
    expect(effectiveRole('owner', 'viewer')).toBe('project_admin');
  });
});
