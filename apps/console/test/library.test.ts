import { describe, expect, it } from 'vitest';
import { fileNameFrom } from '@/lib/report/filename';
import { filterLibrary, latestRunByReport, type LibraryReport } from '@/lib/report/library';
import { describeSchedule, ScheduleInput, scheduleRow, weekdayName } from '@/lib/report/schedule';

const report = (id: string, title: string, ownerId: string, isSaved: boolean, ownerName = 'Mert Kaya'): LibraryReport => ({
  id, title, ownerId, ownerName, isSaved, currentVersion: 1, updatedAt: '2026-12-09T08:00:00Z', lastRun: null,
});
const reports = [
  report('1', 'İzmir bayileri ciro', 'me', false),
  report('2', 'Aylık sipariş trendi', 'other', true, 'Ayşe Demir'),
  report('3', 'Stok durumu', 'me', true),
];

describe('library filter', () => {
  it('searches title and owner, ignoring case, accents and Turkish dotted I', () => {
    expect(filterLibrary(reports, 'izmir', 'all', 'me').map((r) => r.id)).toEqual(['1']);
    expect(filterLibrary(reports, 'IZMIR CİRO', 'all', 'me').map((r) => r.id)).toEqual(['1']);
    expect(filterLibrary(reports, 'siparis', 'all', 'me').map((r) => r.id)).toEqual(['2']);
    expect(filterLibrary(reports, 'ayşe', 'all', 'me').map((r) => r.id)).toEqual(['2']);
    expect(filterLibrary(reports, '', 'all', 'me')).toHaveLength(3);
  });

  it('filters by owner and saved state', () => {
    expect(filterLibrary(reports, '', 'mine', 'me').map((r) => r.id)).toEqual(['1', '3']);
    expect(filterLibrary(reports, '', 'saved', 'me').map((r) => r.id)).toEqual(['2', '3']);
  });

  it('keeps the newest run per report', () => {
    const latest = latestRunByReport([
      { report_id: 'a', status: 'running' },
      { report_id: 'b', status: 'failed' },
      { report_id: 'a', status: 'succeeded' },
    ]);
    expect(latest.get('a')?.status).toBe('running');
    expect(latest.size).toBe(2);
  });
});

describe('schedules', () => {
  it('validates input and builds rows in Istanbul time', () => {
    expect(ScheduleInput.safeParse({ frequency: 'daily', time: '24:00' }).success).toBe(false);
    expect(ScheduleInput.safeParse({ frequency: 'weekly', time: '08:00' }).success).toBe(false);
    const weekly = ScheduleInput.parse({ frequency: 'weekly', time: '09:30', weekday: 1 });
    expect(scheduleRow(weekly, 'r', 'u')).toEqual({
      report_id: 'r', owner_id: 'u', frequency: 'weekly', weekday: 1, run_at_local: '09:30:00', timezone: 'Europe/Istanbul',
    });
    expect(scheduleRow(ScheduleInput.parse({ frequency: 'daily', time: '08:00' }), 'r', 'u').weekday).toBeNull();
  });

  it('describes schedules in Turkish', () => {
    expect(weekdayName(1)).toBe('Pazartesi');
    expect(weekdayName(7)).toBe('Pazar');
    expect(describeSchedule({ frequency: 'daily', weekday: null, run_at_local: '08:00:00' })).toBe('Her gün 08:00');
    expect(describeSchedule({ frequency: 'weekly', weekday: 5, run_at_local: '17:15:00' })).toBe('Her Cuma 17:15');
  });
});

describe('csv file name', () => {
  it('reads quoted and RFC 5987 names', () => {
    expect(fileNameFrom('attachment; filename="ciro-raporu_tablo.csv"', 'x.csv')).toBe('ciro-raporu_tablo.csv');
    expect(fileNameFrom("attachment; filename*=UTF-8''%C3%A7%C4%B1kt%C4%B1.csv", 'x.csv')).toBe('çıktı.csv');
    expect(fileNameFrom(null, 'x.csv')).toBe('x.csv');
  });
});
