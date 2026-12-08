import { assertEquals } from 'jsr:@std/assert@1';
import { AdminRequest, IngestFileRequest, ReportAgentRequest, ReportSpec } from './schemas.ts';

const dataSourceId = '00000000-0000-4000-8000-000000000001';
const spec = {
  title: 'Satışlar',
  question: 'Son 3 ay satışlar',
  dataSourceId,
  assumptions: ['Net satış KDV hariç'],
  blocks: [
    { id: 'total', type: 'kpi', label: 'Toplam', sql: 'select 1 as v', valueColumn: 'v', format: 'currency' },
    { id: 'by_month', type: 'chart', title: 'Aylık', sql: 'select 1', chart: 'line', x: 'month', y: ['net'] },
    { id: 'rows', type: 'table', title: 'Detay', sql: 'select 1' },
  ],
};

Deno.test('a valid report spec parses', () => {
  assertEquals(ReportSpec.safeParse(spec).success, true);
});

Deno.test('unknown keys, duplicate ids and unknown chart types are rejected', () => {
  assertEquals(ReportSpec.safeParse({ ...spec, extra: 1 }).success, false);
  assertEquals(ReportSpec.safeParse({ ...spec, blocks: [spec.blocks[0], spec.blocks[0]] }).success, false);
  const badChart = { ...spec, blocks: [{ ...spec.blocks[1], chart: 'radar' }] };
  assertEquals(ReportSpec.safeParse(badChart).success, false);
});

Deno.test('a spec needs blocks unless it asks for clarification', () => {
  assertEquals(ReportSpec.safeParse({ ...spec, blocks: [] }).success, false);
  const clarification = { question: 'Hangi dönem?', options: ['Son 3 ay', 'Bu yıl'] };
  assertEquals(ReportSpec.safeParse({ ...spec, blocks: [], clarification }).success, true);
});

Deno.test('report agent actions are a closed set', () => {
  const projectId = dataSourceId;
  assertEquals(
    ReportAgentRequest.safeParse({ action: 'create', projectId, question: 'Satışlar nasıl?' }).success,
    true,
  );
  assertEquals(ReportAgentRequest.safeParse({ action: 'drop', projectId }).success, false);
  assertEquals(ReportAgentRequest.safeParse({ action: 'create', projectId, question: 'x' }).success, false);
});

Deno.test('ingest paths must stay inside the project folder', () => {
  const projectId = dataSourceId;
  const ok = { projectId, path: `${projectId}/sales.csv`, dataSourceName: 'Satış', tableName: 'sales' };
  assertEquals(IngestFileRequest.safeParse(ok).success, true);
  assertEquals(IngestFileRequest.safeParse({ ...ok, path: `${projectId}/../x.csv` }).success, false);
  assertEquals(IngestFileRequest.safeParse({ ...ok, tableName: 'Sales; drop' }).success, false);
});

Deno.test('admin requests default the org role to member', () => {
  const parsed = AdminRequest.parse({ action: 'invite_user', email: 'new@demo.local' });
  assertEquals(parsed.action === 'invite_user' && parsed.orgRole, 'member');
});
