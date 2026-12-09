import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:neko_insight/data/format.dart';
import 'package:neko_insight/data/report.dart';

import 'report_fixtures.dart';

void main() {
  setUpAll(() => initializeDateFormatting('tr_TR'));

  test('spec parsing keeps valid blocks of every type and drops invalid ones', () {
    final spec = ReportSpec.tryParse(specJson())!;
    expect(spec.blocks.map((b) => b.runtimeType.toString()).toSet(), {'KpiBlock', 'ChartBlock', 'TableBlock'});
    expect(spec.blocks.map((b) => b.id), isNot(contains('bozuk')));
    expect((spec.blocks.first as KpiBlock).format, ValueFormat.currency);
    expect(ReportSpec.tryParse({'title': 1}), isNull);
    expect(RunResult.tryParse(resultJson())!.resultFor('ciro_kpi')!.repairs.single.sql, 'select revenue');
  });

  test('Turkish number, currency, percent and date formatting', () {
    expect(toNumber('1250.5'), 1250.5);
    expect(toNumber('12a'), isNull);
    expect(toNumber(double.nan), isNull);
    expect(formatValue(1234567), '1.234.567');
    expect(formatValue(12.345), '12,35');
    expect(formatValue(1500, ValueFormat.currency), '₺1.500');
    expect(formatValue(99.5, ValueFormat.currency), '₺99,50');
    expect(formatValue(12.5, ValueFormat.percent), '%12,5');
    expect(formatValue(40, ValueFormat.percent), '%40');
    expect(percentChange(120, 100), closeTo(20, 1e-9));
    expect(percentChange(5, 0), isNull);
    expect(formatCell(null), '–');
    expect(formatCell(true), 'Evet');
    expect(formatCell('1520', 'bigint'), '1.520');
    expect(formatCell('2026-03-01', 'date'), '1 Mar 2026');
    expect(formatDuration(850), '850 ms');
    expect(formatDuration(3200), '3,2 sn');
  });

  test('chart data: long format is pivoted per series, wide format kept', () {
    final spec = ReportSpec.tryParse(specJson())!;
    final result = RunResult.tryParse(resultJson())!;
    final trend = spec.blocks.firstWhere((b) => b.id == 'aylik_trend') as ChartBlock;
    final long = toChartData(trend, result.resultFor('aylik_trend')!);
    expect(long.series, ['Bayi', 'Online']);
    expect(long.labels, ['1 Oca 2026', '1 Şub 2026']);
    expect(long.values, [[10, 12], [5, 7]]);
    final bars = spec.blocks.firstWhere((b) => b.id == 'bolge_grafik') as ChartBlock;
    final wide = toChartData(bars, result.resultFor('bolge_grafik')!);
    expect(wide.labels, ['Marmara', 'Ege']);
    expect(wide.values, [[500, 300]]);
  });

  test('narrative: paragraphs, bullets and bold only', () {
    final parts = parseNarrative('Ciro **Marmara** bölgesinde.\nDevamı <b>x</b>\n\n- bir\n* iki');
    final p = parts.first as NarrativeParagraph;
    expect(p.spans, [('Ciro ', false), ('Marmara', true), (' bölgesinde. Devamı <b>x</b>', false)]);
    expect((parts.last as NarrativeBullets).items.length, 2);
  });

  test('only the owner or a project admin can change a report', () {
    expect(canChangeReport(userId: 'a', ownerId: 'a', isProjectAdmin: false), isTrue);
    expect(canChangeReport(userId: 'b', ownerId: 'a', isProjectAdmin: true), isTrue);
    expect(canChangeReport(userId: 'b', ownerId: 'a', isProjectAdmin: false), isFalse);
  });
}
