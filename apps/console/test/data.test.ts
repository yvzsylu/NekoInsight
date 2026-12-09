import { describe, expect, it } from 'vitest';
import { columnChanges, type DictColumn } from '@/lib/data/load';
import { isValidTableName, sourceNameFromFile, storagePath, toTableName } from '@/lib/data/names';
import { stageStatuses } from '@/lib/data/stages';

/** The server's IngestFileRequest path rule (supabase/functions/_shared/schemas.ts). */
const SERVER_PATH = /^[0-9a-f-]{36}\/[\w.\- ]+\.csv$/i;

describe('upload names', () => {
  it('turns Turkish file names into valid snake_case table names', () => {
    expect(toTableName('Kampanya Bütçeleri 2026.csv')).toBe('kampanya_butceleri_2026');
    expect(toTableName('İŞÇİ ÖĞÜN Çizelgesi.CSV')).toBe('isci_ogun_cizelgesi');
    expect(toTableName('2026-satışlar.csv')).toBe('t_2026_satislar');
    expect(toTableName('pg_stats.csv')).toBe('t_pg_stats');
    expect(toTableName('nekoinsight_q.csv')).toBe('t_nekoinsight_q');
    expect(toTableName('%%%.csv')).toBe('tablo');
    expect(toTableName(`${'a'.repeat(80)}.csv`)).toHaveLength(63);
    for (const name of ['Kampanya Bütçeleri 2026.csv', '2026-satışlar.csv', 'pg_stats.csv', '%%%.csv']) {
      expect(isValidTableName(toTableName(name))).toBe(true);
    }
  });

  it('rejects invalid table names', () => {
    for (const bad of ['', 'Kampanya', '1abc', 'pg_x', 'nekoinsight_q', 'a-b', 'ş']) expect(isValidTableName(bad)).toBe(false);
  });

  it('builds storage paths the ingest function accepts', () => {
    const path = storagePath('11111111-2222-3333-4444-555555555555', toTableName('Kampanya Bütçeleri.csv'), 1765267200000);
    expect(path).toBe('11111111-2222-3333-4444-555555555555/1765267200000-kampanya_butceleri.csv');
    expect(SERVER_PATH.test(path)).toBe(true);
  });

  it('suggests a readable data source name', () => {
    expect(sourceNameFromFile('kampanya_butceleri-2026.csv')).toBe('Kampanya butceleri 2026');
    expect(sourceNameFromFile('ilçe.csv')).toBe('İlçe');
  });
});

describe('stage statuses', () => {
  const order = ['upload', 'ingest', 'profile'];
  it('marks earlier stages done, the current one running or failed, later ones pending', () => {
    expect(stageStatuses(order, 'ingest', false)).toEqual({ upload: 'done', ingest: 'running', profile: 'pending' });
    expect(stageStatuses(order, 'ingest', true)).toEqual({ upload: 'done', ingest: 'failed', profile: 'pending' });
    expect(stageStatuses(order, 'done', false)).toEqual({ upload: 'done', ingest: 'done', profile: 'done' });
    expect(stageStatuses(order, 'idle', false)).toEqual({ upload: 'pending', ingest: 'pending', profile: 'pending' });
  });
});

describe('column changes', () => {
  const stored: DictColumn = {
    id: 'c', name: 'city', dataType: 'text', semantic: 'category', description: 'Şehir', aiDescription: null,
    samples: [], nullRatio: 0, distinct: 8, sensitive: false, aiSensitive: false,
  };
  it('sends only changed fields and normalizes blank descriptions to null', () => {
    expect(columnChanges(stored, { semantic: 'category', description: 'Şehir', sensitive: false })).toEqual({});
    expect(columnChanges(stored, { semantic: 'text', description: '  ', sensitive: true })).toEqual({
      semantic_type: 'text', description: null, is_sensitive: true,
    });
    expect(columnChanges(stored, { semantic: 'category', description: ' Bayi şehri ', sensitive: false })).toEqual({ description: 'Bayi şehri' });
  });
});
