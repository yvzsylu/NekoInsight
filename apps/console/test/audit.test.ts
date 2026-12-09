import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from '@/lib/audit/csv';
import { actionPattern, filterHref, parseFilters, timeRange } from '@/lib/audit/filters';
import { reportIdOf, sqlOf } from '@/lib/audit/load';

const U = '11111111-2222-3333-4444-555555555555';

describe('audit filters', () => {
  it('keeps valid values and drops malformed ones', () => {
    expect(parseFilters({ user: U, project: 'nope', action: 'report.create', from: '2026-12-01', to: '12/09/2026', page: '3' }))
      .toEqual({ user: U, project: undefined, action: 'report.create', from: '2026-12-01', to: undefined, page: 3, view: 'log' });
    expect(parseFilters({ action: "x'; drop", page: '-1', view: 'other' })).toEqual({
      user: undefined, project: undefined, action: undefined, from: undefined, to: undefined, page: 1, view: 'log',
    });
    expect(parseFilters({ view: ['activity', 'log'] }).view).toBe('activity');
  });

  it('maps Istanbul days to a half-open UTC range', () => {
    expect(timeRange({ from: '2026-12-01', to: '2026-12-09' })).toEqual({ from: '2026-11-30T21:00:00.000Z', to: '2026-12-09T21:00:00.000Z' });
    expect(timeRange({ to: '2026-12-31' })).toEqual({ to: '2026-12-31T21:00:00.000Z' });
    expect(timeRange({})).toEqual({});
  });

  it('builds links without defaults', () => {
    expect(filterHref('/audit', { view: 'log', page: 1 })).toBe('/audit');
    expect(filterHref('/audit', { view: 'activity', user: U, page: 1 }, { page: 2 })).toBe(`/audit?view=activity&user=${U}&page=2`);
    expect(filterHref('/audit/export', { action: 'report.create', from: '2026-12-01' })).toBe('/audit/export?action=report.create&from=2026-12-01');
  });

  it('matches one action or a family', () => {
    expect(actionPattern('report.create')).toEqual({ exact: 'report.create' });
    expect(actionPattern('data_source')).toEqual({ prefix: 'data_source.' });
  });
});

describe('audit CSV', () => {
  it('quotes, serializes JSON and neutralizes formulas', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('-1+1')).toBe("'-1+1");
    expect(csvCell({ sql: 'select 1' })).toBe('"{""sql"":""select 1""}"');
    expect(toCsv(['a', 'b'], [[1, 'ş']])).toBe('﻿a,b\r\n1,ş\r\n');
  });
});

describe('audit detail helpers', () => {
  it('finds the report a row refers to', () => {
    expect(reportIdOf({ entity: 'report', entityId: U, details: {} })).toBe(U);
    expect(reportIdOf({ entity: 'report_schedule', entityId: 's', details: { reportId: U } })).toBe(U);
    expect(reportIdOf({ entity: 'report', entityId: 'r1', details: {} })).toBeNull();
  });
  it('extracts SQL from details', () => {
    expect(sqlOf({ sql: 'select 1' })).toBe('select 1');
    expect(sqlOf({ sql: '  ' })).toBeNull();
    expect(sqlOf({})).toBeNull();
  });
});
