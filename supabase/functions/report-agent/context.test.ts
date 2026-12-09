import { assert } from 'jsr:@std/assert@1';
import { type AgentContext, type ColumnContext, describeContext } from './context.ts';

const column = (name: string, samples: string[], distinct: number | null): ColumnContext => ({
  name,
  type: 'text',
  semantic: 'category',
  description: null,
  samples,
  distinct,
  min: null,
  max: null,
});

Deno.test('describeContext marks complete value lists and shortens partial ones', () => {
  const cities = ['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Konya', 'Adana', 'Gaziantep'];
  const names = Array.from({ length: 20 }, (_, i) => `Bayi ${i}`);
  const context: AgentContext = {
    project: { id: 'p', name: 'P', access: 'aggregates' },
    role: 'analyst',
    canSeeSensitive: false,
    sources: [{
      id: 's',
      name: 'S',
      kind: 'upload',
      schema: 'ds_x',
      vaultSecretName: null,
      tables: [{
        name: 'dealers',
        description: null,
        rowCount: 60,
        sensitiveColumns: [],
        columns: [column('city', cities, 8), column('dealer_name', names, 60)],
      }],
    }],
    metrics: [],
    verifiedQueries: [],
    today: '2026-12-09',
  };
  const text = describeContext(context);
  assert(text.includes('values (complete list) "İstanbul", "Ankara", "İzmir"'));
  assert(text.includes('"Gaziantep"'));
  assert(text.includes('values e.g. "Bayi 0", "Bayi 1", "Bayi 2", "Bayi 3", "Bayi 4"'));
  assert(!text.includes('"Bayi 5"'));
});
