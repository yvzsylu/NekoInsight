/// Client copies of the report contracts (supabase/functions/_shared/schemas.ts), as the console
/// reads them: JSON from the database is parsed defensively and unknown fields are ignored.
library;

import 'run.dart';

enum ValueFormat { number, currency, percent }

enum ChartKind { line, bar, stackedBar, area, pie }

sealed class ReportBlock {
  const ReportBlock({required this.id, required this.sql});

  final String id;
  final String sql;

  String get title;

  static ReportBlock? tryParse(Object? json) {
    if (json is! Map) return null;
    final id = json['id'];
    final sql = json['sql'];
    if (id is! String || sql is! String) return null;
    String? str(String k) => json[k] is String ? json[k] as String : null;
    switch (json['type']) {
      case 'kpi':
        final label = str('label');
        final value = str('valueColumn');
        if (label == null || value == null) return null;
        return KpiBlock(
          id: id,
          sql: sql,
          label: label,
          valueColumn: value,
          format: switch (json['format']) {
            'currency' => ValueFormat.currency,
            'percent' => ValueFormat.percent,
            _ => ValueFormat.number,
          },
          compareColumn: str('compareColumn'),
        );
      case 'chart':
        final title = str('title');
        final x = str('x');
        final y = json['y'] is List ? (json['y'] as List).whereType<String>().toList() : const <String>[];
        final kind = switch (json['chart']) {
          'line' => ChartKind.line,
          'bar' => ChartKind.bar,
          'stacked_bar' => ChartKind.stackedBar,
          'area' => ChartKind.area,
          'pie' => ChartKind.pie,
          _ => null,
        };
        if (title == null || x == null || y.isEmpty || kind == null) return null;
        return ChartBlock(id: id, sql: sql, title: title, chart: kind, x: x, y: y, series: str('series'));
      case 'table':
        final title = str('title');
        if (title == null) return null;
        final columns = json['columns'] is List ? (json['columns'] as List).whereType<String>().toList() : null;
        return TableBlock(id: id, sql: sql, title: title, columns: columns);
      default:
        return null;
    }
  }
}

class KpiBlock extends ReportBlock {
  const KpiBlock({required super.id, required super.sql, required this.label, required this.valueColumn, required this.format, this.compareColumn});

  final String label;
  final String valueColumn;
  final ValueFormat format;
  final String? compareColumn;

  @override
  String get title => label;
}

class ChartBlock extends ReportBlock {
  const ChartBlock({required super.id, required super.sql, required this.title, required this.chart, required this.x, required this.y, this.series});

  @override
  final String title;
  final ChartKind chart;
  final String x;
  final List<String> y;
  final String? series;
}

class TableBlock extends ReportBlock {
  const TableBlock({required super.id, required super.sql, required this.title, this.columns});

  @override
  final String title;
  final List<String>? columns;
}

class Clarification {
  const Clarification({required this.question, required this.options});

  final String question;
  final List<String> options;
}

class ReportSpec {
  const ReportSpec({
    required this.title,
    required this.question,
    this.assumptions = const [],
    this.blocks = const [],
    this.clarification,
    this.narrative,
    this.suggestions,
  });

  final String title;
  final String question;
  final List<String> assumptions;
  final List<ReportBlock> blocks;
  final Clarification? clarification;
  final String? narrative;
  final List<String>? suggestions;

  static ReportSpec? tryParse(Object? json) {
    if (json is! Map || json['title'] is! String || json['question'] is! String) return null;
    final c = json['clarification'];
    return ReportSpec(
      title: json['title'] as String,
      question: json['question'] as String,
      assumptions: _strings(json['assumptions']) ?? const [],
      blocks: json['blocks'] is List ? (json['blocks'] as List).map(ReportBlock.tryParse).nonNulls.toList() : const [],
      clarification: c is Map && c['question'] is String
          ? Clarification(question: c['question'] as String, options: _strings(c['options']) ?? const [])
          : null,
      narrative: json['narrative'] is String ? json['narrative'] as String : null,
      suggestions: _strings(json['suggestions']),
    );
  }
}

List<String>? _strings(Object? value) => value is List ? value.whereType<String>().toList() : null;

class ResultColumn {
  const ResultColumn(this.name, this.type);

  final String name;
  final String type;
}

class Repair {
  const Repair({required this.error, required this.sql});

  final String error;
  final String sql;
}

class BlockResult {
  const BlockResult({
    required this.blockId,
    required this.sql,
    required this.columns,
    required this.rows,
    required this.rowCount,
    required this.truncated,
    required this.durationMs,
    this.repairs = const [],
    this.error,
  });

  final String blockId;
  final String sql;
  final List<ResultColumn> columns;
  final List<Map<String, Object?>> rows;
  final int rowCount;
  final bool truncated;
  final int durationMs;
  final List<Repair> repairs;
  final String? error;

  String typeOf(String column) {
    for (final c in columns) {
      if (c.name == column) return c.type;
    }
    return '';
  }

  static BlockResult? tryParse(Object? json) {
    if (json is! Map || json['blockId'] is! String) return null;
    final columns = json['columns'] is List ? json['columns'] as List : const <Object?>[];
    final rows = json['rows'] is List ? json['rows'] as List : const <Object?>[];
    final repairs = json['repairs'] is List ? json['repairs'] as List : const <Object?>[];
    return BlockResult(
      blockId: json['blockId'] as String,
      sql: json['sql'] is String ? json['sql'] as String : '',
      columns: [
        for (final c in columns)
          if (c is Map && c['name'] is String) ResultColumn(c['name'] as String, c['type'] is String ? c['type'] as String : ''),
      ],
      rows: [for (final r in rows) if (r is Map) r.map((k, v) => MapEntry(k.toString(), v as Object?))],
      rowCount: (json['rowCount'] as num?)?.toInt() ?? rows.length,
      truncated: json['truncated'] == true,
      durationMs: (json['durationMs'] as num?)?.round() ?? 0,
      repairs: [
        for (final r in repairs)
          if (r is Map && r['sql'] is String) Repair(error: r['error'] is String ? r['error'] as String : '', sql: r['sql'] as String),
      ],
      error: json['error'] is String ? json['error'] as String : null,
    );
  }
}

class RunResult {
  const RunResult({required this.blocks, this.narrative, this.suggestions});

  final List<BlockResult> blocks;
  final String? narrative;
  final List<String>? suggestions;

  static RunResult? tryParse(Object? json) {
    if (json is! Map) return null;
    return RunResult(
      blocks: json['blocks'] is List ? (json['blocks'] as List).map(BlockResult.tryParse).nonNulls.toList() : const [],
      narrative: json['narrative'] is String ? json['narrative'] as String : null,
      suggestions: _strings(json['suggestions']),
    );
  }

  BlockResult? resultFor(String blockId) {
    for (final b in blocks) {
      if (b.blockId == blockId) return b;
    }
    return null;
  }
}

class ReportRecord {
  const ReportRecord({required this.id, required this.projectId, required this.ownerId, required this.title, required this.currentVersion, required this.isSaved});

  final String id;
  final String projectId;
  final String ownerId;
  final String title;
  final int currentVersion;
  final bool isSaved;
}

/// A report version with its spec and the run to show for it.
class ReportDetail {
  const ReportDetail({required this.report, required this.version, required this.spec, required this.run});

  final ReportRecord report;
  final int version;
  final ReportSpec? spec;
  final ReportRun? run;

  bool get isCurrent => version == report.currentVersion;
  String? get narrative => run?.result?.narrative ?? spec?.narrative;
  List<String> get suggestions => run?.result?.suggestions ?? spec?.suggestions ?? const [];
}

class VersionEntry {
  const VersionEntry({required this.version, required this.instruction, required this.changeSummary, required this.createdAt, required this.createdBy});

  final int version;
  final String instruction;
  final String? changeSummary;
  final DateTime createdAt;
  final String? createdBy;
}

/// Same rule as report-agent's assertCanChange: the owner or a project admin.
bool canChangeReport({required String userId, required String ownerId, required bool isProjectAdmin}) =>
    isProjectAdmin || userId == ownerId;
