/// A report run as the app reads it from `report_runs` (same contract as the console).
library;

import 'report.dart';

enum RunStatus {
  queued,
  running,
  needsClarification,
  succeeded,
  failed;

  static RunStatus parse(Object? value) => switch (value) {
        'running' => running,
        'needs_clarification' => needsClarification,
        'succeeded' => succeeded,
        'failed' => failed,
        _ => queued,
      };

  bool get isActive => this == queued || this == running;
}

enum StepKey { understand, plan, guard, execute, repair, narrate, save }

enum StepStatus { pending, running, done, failed, skipped }

class RunStep {
  const RunStep({required this.key, required this.status, this.detail, this.durationMs});

  final StepKey key;
  final StepStatus status;
  final String? detail;
  final int? durationMs;

  /// Unknown keys or statuses are dropped, never trusted.
  static RunStep? tryParse(Object? json) {
    if (json is! Map) return null;
    final key = StepKey.values.where((k) => k.name == json['key']).firstOrNull;
    final status = switch (json['status']) {
      'running' => StepStatus.running,
      'done' => StepStatus.done,
      'failed' => StepStatus.failed,
      'skipped' => StepStatus.skipped,
      _ => null,
    };
    if (key == null || status == null) return null;
    final detail = json['detail'];
    final duration = json['durationMs'];
    return RunStep(
      key: key,
      status: status,
      detail: detail is String ? detail : null,
      durationMs: duration is num ? duration.round() : null,
    );
  }
}

class ReportRun {
  const ReportRun({
    required this.id,
    required this.reportId,
    required this.version,
    required this.status,
    required this.steps,
    this.error,
    this.result,
    this.durationMs,
    this.llmTokens,
    this.rowsRead,
  });

  final String id;
  final String reportId;
  final int version;
  final RunStatus status;
  final List<RunStep> steps;
  final String? error;
  final RunResult? result;
  final int? durationMs;
  final int? llmTokens;
  final int? rowsRead;

  static const columns = 'id, report_id, version, status, steps, error, result, duration_ms, llm_tokens, rows_read';

  factory ReportRun.fromRow(Map<String, dynamic> row) {
    final steps = row['steps'];
    return ReportRun(
      id: row['id'] as String,
      reportId: row['report_id'] as String,
      version: (row['version'] as num?)?.toInt() ?? 1,
      status: RunStatus.parse(row['status']),
      steps: steps is List ? steps.map(RunStep.tryParse).nonNulls.toList() : const [],
      error: row['error'] as String?,
      result: RunResult.tryParse(row['result']),
      durationMs: (row['duration_ms'] as num?)?.round(),
      llmTokens: (row['llm_tokens'] as num?)?.round(),
      rowsRead: (row['rows_read'] as num?)?.round(),
    );
  }
}

class TimelineItem {
  const TimelineItem(this.key, this.status, {this.detail, this.durationMs});

  final StepKey key;
  final StepStatus status;
  final String? detail;
  final int? durationMs;
}

const _base = {StepKey.understand, StepKey.plan, StepKey.execute, StepKey.narrate, StepKey.save};

/// Merges the stored steps (latest entry per key wins) with the steps still to come.
/// Guard and repair only appear when the run reports them.
List<TimelineItem> buildTimeline(List<RunStep> steps, RunStatus status) {
  final latest = <StepKey, RunStep>{for (final s in steps) s.key: s};
  final finished = !status.isActive;
  final items = <TimelineItem>[];
  for (final key in StepKey.values) {
    if (!_base.contains(key) && !latest.containsKey(key)) continue;
    final step = latest[key];
    if (step != null) {
      // A step still running when the run has ended was cut short.
      final s = step.status == StepStatus.running && finished ? StepStatus.failed : step.status;
      items.add(TimelineItem(key, s, detail: step.detail, durationMs: step.durationMs));
    } else if (!finished) {
      items.add(TimelineItem(key, StepStatus.pending));
    } else if (status != RunStatus.succeeded) {
      // A run that stopped early skips the steps it never reached.
      items.add(TimelineItem(key, StepStatus.skipped));
    }
  }
  return items;
}

({int done, int total}) timelineProgress(List<TimelineItem> items) => (
      done: items.where((i) => i.status == StepStatus.done || i.status == StepStatus.skipped || i.status == StepStatus.failed).length,
      total: items.length,
    );
