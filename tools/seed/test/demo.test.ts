import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEMO_PROJECTS, DEMO_USERS, membershipRows, profileRows } from '../src/demo.ts';

const ids = new Map(DEMO_USERS.map((u, i) => [u.email, `00000000-0000-0000-0000-00000000000${i}`]));

test('every demo user gets one profile with a unique email', () => {
  const rows = profileRows(ids);
  assert.equal(rows.length, DEMO_USERS.length);
  assert.equal(new Set(rows.map((r) => r.email)).size, rows.length);
});

test('foods user is only on Fresh Foods; viewer is a viewer on Neko Parts', () => {
  const rows = membershipRows(ids);
  const foods = rows.filter((r) => r.user_id === ids.get('foods@demo.local'));
  assert.deepEqual(foods.map((r) => [r.project_id, r.role]), [[DEMO_PROJECTS.freshFoods.id, 'analyst']]);
  const viewer = rows.filter((r) => r.user_id === ids.get('viewer@demo.local'));
  assert.deepEqual(viewer.map((r) => [r.project_id, r.role]), [[DEMO_PROJECTS.nekoParts.id, 'viewer']]);
});

test('the admin is org owner without explicit memberships', () => {
  const admin = profileRows(ids).find((r) => r.email === 'admin@demo.local');
  assert.equal(admin?.org_role, 'owner');
  assert.equal(membershipRows(ids).filter((r) => r.user_id === ids.get('admin@demo.local')).length, 0);
});

test('missing auth id fails loudly', () => {
  assert.throws(() => profileRows(new Map()), /no auth user id/);
});
