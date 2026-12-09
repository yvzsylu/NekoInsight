/// Turkish number, currency, percent and date formatting (same rules as the console).
library;

import 'package:intl/intl.dart';

import 'report.dart';

const _locale = 'tr_TR';
final _numberPattern = RegExp(r'^-?\d+(\.\d+)?(e[+-]?\d+)?$', caseSensitive: false);
final _numericType = RegExp(r'^(int|integer|bigint|smallint|numeric|decimal|real|double|float|int2|int4|int8|float4|float8)', caseSensitive: false);
const _dateTypes = {'date', 'timestamp', 'timestamptz', 'timestamp without time zone', 'timestamp with time zone'};

/// Postgres numerics arrive as strings; anything that is not a finite number becomes null.
double? toNumber(Object? value) {
  if (value is num) return value.isFinite ? value.toDouble() : null;
  if (value is String && _numberPattern.hasMatch(value.trim())) return double.tryParse(value.trim());
  return null;
}

bool isNumericType(String type) => _numericType.hasMatch(type);

int _fractionDigits(double n) => n == n.roundToDouble() || n.abs() >= 100 ? 0 : 2;

/// Percent values are already in percent (12.5 means 12.5 %), see the planning prompt.
String formatValue(double value, [ValueFormat format = ValueFormat.number]) {
  switch (format) {
    case ValueFormat.currency:
      return NumberFormat.currency(locale: _locale, symbol: '₺', decimalDigits: value.abs() >= 1000 ? 0 : 2).format(value);
    case ValueFormat.percent:
      return '%${NumberFormat.decimalPatternDigits(locale: _locale, decimalDigits: value == value.roundToDouble() ? 0 : 1).format(value)}';
    case ValueFormat.number:
      return NumberFormat.decimalPatternDigits(locale: _locale, decimalDigits: _fractionDigits(value)).format(value);
  }
}

/// Short axis labels: 1,2 B / 3,4 Mn.
String formatCompact(double value) => NumberFormat.compact(locale: _locale).format(value);

/// Relative change from compare to value in percent, or null when it is undefined.
double? percentChange(double value, double compare) => compare == 0 ? null : (value - compare) / compare.abs() * 100;

/// One table cell or chart label as text.
String formatCell(Object? value, [String type = '']) {
  if (value == null) return '–';
  if (value is bool) return value ? 'Evet' : 'Hayır';
  final t = type.toLowerCase();
  if (_dateTypes.contains(t) && value is String) return _formatDate(value, t == 'date');
  final n = isNumericType(type) || value is num ? toNumber(value) : null;
  if (n != null) return formatValue(n);
  if (value is Map || value is List) return value.toString();
  return value.toString();
}

String _formatDate(String value, bool dateOnly) {
  final parsed = DateTime.tryParse(value);
  if (parsed == null) return value;
  // Istanbul is UTC+3 all year.
  final local = dateOnly ? parsed : parsed.toUtc().add(const Duration(hours: 3));
  return (dateOnly ? DateFormat.yMMMd(_locale) : DateFormat.yMMMd(_locale).add_Hm()).format(local);
}

String formatDuration(int ms) =>
    ms < 1000 ? '$ms ms' : '${NumberFormat.decimalPatternDigits(locale: _locale, decimalDigits: 1).format(ms / 1000)} sn';

class ChartData {
  const ChartData({required this.labels, required this.series, required this.values});

  /// One label per x value, in result order.
  final List<String> labels;

  /// Plotted series names, in order.
  final List<String> series;

  /// values[seriesIndex][labelIndex]; null where the result has no value.
  final List<List<double?>> values;
}

/// Long format (x, series, one y) is pivoted to one series per value; wide format (x, y1…yn)
/// is used as is.
ChartData toChartData(ChartBlock block, BlockResult result) {
  final label = axisLabeler(result.typeOf(block.x), [for (final row in result.rows) row[block.x]]);
  final series = block.series;
  if (series != null && block.chart != ChartKind.pie) {
    final names = <String>[];
    final labels = <String>[];
    final cells = <(String, String), double?>{};
    for (final row in result.rows) {
      final name = (row[series] ?? '–').toString();
      final x = label(row[block.x]);
      if (!names.contains(name)) names.add(name);
      if (!labels.contains(x)) labels.add(x);
      cells[(name, x)] = toNumber(row[block.y.first]);
    }
    return ChartData(
      labels: labels,
      series: names,
      values: [for (final n in names) [for (final x in labels) cells[(n, x)]]],
    );
  }
  return ChartData(
    labels: [for (final row in result.rows) label(row[block.x])],
    series: block.y,
    values: [for (final y in block.y) [for (final row in result.rows) toNumber(row[y])]],
  );
}

/// Short labels for a chart's x axis: month starts become "Haz 26", other dates "3 Haz";
/// everything else is formatted like a table cell.
String Function(Object?) axisLabeler(String type, List<Object?> values) {
  final t = type.toLowerCase();
  if (!_dateTypes.contains(t)) return (v) => formatCell(v, type);
  final dates = values.map((v) => v is String ? DateTime.tryParse(v) : null).toList();
  if (dates.any((d) => d == null)) return (v) => formatCell(v, type);
  final monthly = dates.every((d) => d!.day == 1);
  final format = monthly ? DateFormat('MMM yy', _locale) : DateFormat('d MMM', _locale);
  return (v) {
    final d = v is String ? DateTime.tryParse(v) : null;
    return d == null ? formatCell(v, type) : format.format(d);
  };
}

/// Narrative as plain text: paragraphs, "- " bullet lists and **bold**. No markup is interpreted.
sealed class NarrativePart {
  const NarrativePart();
}

class NarrativeParagraph extends NarrativePart {
  const NarrativeParagraph(this.spans);

  final List<(String, bool)> spans;
}

class NarrativeBullets extends NarrativePart {
  const NarrativeBullets(this.items);

  final List<List<(String, bool)>> items;
}

final _bullet = RegExp(r'^[-•*]\s+');

List<NarrativePart> parseNarrative(String text) {
  List<(String, bool)> inline(String s) {
    final spans = <(String, bool)>[];
    var last = 0;
    for (final m in RegExp(r'\*\*([^*]+)\*\*').allMatches(s)) {
      if (m.start > last) spans.add((s.substring(last, m.start), false));
      spans.add((m.group(1)!, true));
      last = m.end;
    }
    if (last < s.length) spans.add((s.substring(last), false));
    return spans;
  }

  final parts = <NarrativePart>[];
  for (final block in text.trim().split(RegExp(r'\n{2,}'))) {
    final lines = block.split('\n').map((l) => l.trim()).where((l) => l.isNotEmpty).toList();
    if (lines.isEmpty) continue;
    if (lines.every(_bullet.hasMatch)) {
      parts.add(NarrativeBullets([for (final l in lines) inline(l.replaceFirst(_bullet, ''))]));
    } else {
      parts.add(NarrativeParagraph(inline(lines.join(' '))));
    }
  }
  return parts;
}
