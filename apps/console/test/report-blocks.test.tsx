// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ReportBlocks } from '@/components/report/block-view';
import { Narrative } from '@/components/report/narrative';
import { StepTimeline } from '@/components/report/step-timeline';
import type { BlockResult } from '@/lib/report/schema';
import messages from '@/messages/tr.json';
import { results, spec } from './fixtures/report';

beforeAll(() => {
  // Recharts' ResponsiveContainer needs ResizeObserver, which jsdom lacks.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(cleanup);

const wrap = (node: ReactNode) =>
  render(<NextIntlClientProvider locale="tr" messages={messages} timeZone="Europe/Istanbul">{node}</NextIntlClientProvider>);
const resultMap = new Map<string, BlockResult>(results.map((r) => [r.blockId, r]));

describe('ReportBlocks', () => {
  it('renders KPI values in Turkish format with the change against the comparison', () => {
    wrap(<ReportBlocks blocks={spec.blocks} results={resultMap} />);
    expect(screen.getByTestId('kpi-total_revenue').textContent).toBe('₺1.250.001');
    expect(screen.getByTestId('kpi-order_count').textContent).toBe('4.821');
    expect(screen.getByText('%25')).toBeTruthy();
    expect(screen.getByText('karşılaştırma: ₺1.000.000')).toBeTruthy();
  });

  it('renders a chart region per chart block', () => {
    wrap(<ReportBlocks blocks={spec.blocks} results={resultMap} />);
    expect(screen.getByRole('img', { name: 'Aylık ciro' })).toBeTruthy();
  });

  it('shows only the planned table columns and sorts numerically', () => {
    wrap(<ReportBlocks blocks={spec.blocks} results={resultMap} />);
    const table = within(screen.getByRole('region', { name: 'Bölge tablosu' })).getByRole('table');
    const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent);
    expect(headers).toEqual(['region', 'revenue']);
    const firstColumn = () => within(table).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0]!.textContent);
    expect(firstColumn()).toEqual(['Ege', 'Marmara', 'İç Anadolu']);
    fireEvent.click(within(table).getByRole('button', { name: /revenue/ }));
    const sorted = within(table).getByRole('columnheader', { name: /revenue/ }).getAttribute('aria-sort');
    expect(['ascending', 'descending']).toContain(sorted);
    expect(firstColumn()).toEqual(sorted === 'ascending' ? ['Ege', 'Marmara', 'İç Anadolu'] : ['İç Anadolu', 'Marmara', 'Ege']);
    expect(within(table).getByText('1.000')).toBeTruthy();
    expect(screen.getByText('İlk 3 satır gösteriliyor.')).toBeTruthy();
  });

  it('shows error and empty states per block', () => {
    wrap(<ReportBlocks blocks={spec.blocks} results={resultMap} />);
    expect(within(screen.getByRole('region', { name: 'Kırık grafik' })).getByText('Bu bölüm hesaplanamadı.')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Boş tablo' })).getByText('Bu sorgu sonuç döndürmedi.')).toBeTruthy();
  });

  it('shows skeletons while results are pending', () => {
    const { container } = wrap(<ReportBlocks blocks={spec.blocks} results={undefined} />);
    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBe(spec.blocks.length);
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('Narrative', () => {
  it('renders paragraphs, bullet lists and bold text without HTML injection', () => {
    const { container } = wrap(<Narrative text={`${spec.narrative}\n\n<img src=x onerror=alert(1)>`} />);
    expect(container.querySelector('strong')?.textContent).toBe('%12');
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});

describe('StepTimeline', () => {
  it('shows finished, running and pending steps with progress', () => {
    wrap(
      <StepTimeline
        status="running"
        steps={[
          { key: 'understand', status: 'done', at: '2026-12-09T10:00:00Z', durationMs: 4 },
          { key: 'plan', status: 'done', at: '2026-12-09T10:00:01Z', durationMs: 2300 },
          { key: 'execute', status: 'running', at: '2026-12-09T10:00:03Z' },
        ]}
      />,
    );
    expect(screen.getByText('Rapor hazırlanıyor')).toBeTruthy();
    expect(screen.getByText('2/5 adım')).toBeTruthy();
    expect(screen.getByText('2,3 sn')).toBeTruthy();
    expect(screen.getByText('Sorgular çalıştırılıyor').className).toContain('font-medium');
  });
});
