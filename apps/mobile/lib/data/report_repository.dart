import 'dart:async';

import 'package:supabase_flutter/supabase_flutter.dart';

import 'library.dart';
import 'report.dart';
import 'run.dart';

/// Error codes from supabase/functions/_shared/errors.ts, plus `network`.
enum AgentErrorCode {
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  payloadTooLarge,
  rateLimited,
  dailyCapReached,
  upstreamUnavailable,
  internal,
  network,
}

class AgentException implements Exception {
  const AgentException(this.code);

  final AgentErrorCode code;

  @override
  String toString() => 'AgentException(${code.name})';
}

AgentErrorCode parseAgentErrorCode(Object? body) {
  final code = body is Map && body['error'] is Map ? (body['error'] as Map)['code'] : null;
  return switch (code) {
    'bad_request' => AgentErrorCode.badRequest,
    'unauthorized' => AgentErrorCode.unauthorized,
    'forbidden' => AgentErrorCode.forbidden,
    'not_found' => AgentErrorCode.notFound,
    'conflict' => AgentErrorCode.conflict,
    'payload_too_large' => AgentErrorCode.payloadTooLarge,
    'rate_limited' => AgentErrorCode.rateLimited,
    'daily_cap_reached' => AgentErrorCode.dailyCapReached,
    'upstream_unavailable' => AgentErrorCode.upstreamUnavailable,
    _ => AgentErrorCode.internal,
  };
}

class AgentResponse {
  const AgentResponse({required this.reportId, required this.version, required this.runId});

  final String reportId;
  final int version;
  final String runId;
}

abstract interface class ReportRepository {
  Future<List<String>> starterQuestions(String projectId);

  /// Starts a report (the agent answers 202 and works in the background).
  Future<AgentResponse> ask({required String projectId, required String question});

  /// The run as it progresses; completes after a finished state.
  Stream<ReportRun> watchRun(String runId);

  /// The current version (or [version]) with the run to show: the latest run of the current
  /// version, or the latest successful run of an older one. Null when RLS hides the report.
  Future<ReportDetail?> loadReport(String reportId, {int? version});

  /// All versions, newest first.
  Future<List<VersionEntry>> loadVersions(String reportId);

  Future<AgentResponse> refine(String reportId, String instruction);

  Future<AgentResponse> refineBlock(String reportId, String blockId, String instruction);

  Future<AgentResponse> revert(String reportId, int version);

  Future<AgentResponse> answerClarification(String reportId, String answer);

  /// The project's reports the user can read (own and saved, by RLS), newest first.
  Future<List<LibraryReport>> library(String projectId);

  /// Runs the user triggered in the project, newest first.
  Future<List<HistoryRun>> history({required String projectId, required String userId});

  /// Reruns the current version now (synchronous); returns the run status.
  Future<RunStatus> rerun(String reportId);
}

class SupabaseReportRepository implements ReportRepository {
  SupabaseReportRepository(this._client, {this.pollInterval = const Duration(seconds: 3)});

  final SupabaseClient _client;
  final Duration pollInterval;

  @override
  Future<List<String>> starterQuestions(String projectId) async {
    final rows = await _client.from('starter_questions').select('question').eq('project_id', projectId).limit(10);
    return [for (final r in rows) r['question'] as String];
  }

  /// Calls an Edge Function as the signed-in user; failures carry the server's error code.
  Future<Map<String, dynamic>> invoke(String name, Map<String, Object?> body) async {
    try {
      final res = await _client.functions.invoke(name, body: body);
      final data = res.data;
      if (data is Map<String, dynamic>) return data;
      throw const AgentException(AgentErrorCode.internal);
    } on FunctionException catch (e) {
      throw AgentException(parseAgentErrorCode(e.details));
    } on AgentException {
      rethrow;
    } catch (_) {
      throw const AgentException(AgentErrorCode.network);
    }
  }

  @override
  Future<AgentResponse> ask({required String projectId, required String question}) {
    return _agent({'action': 'create', 'projectId': projectId, 'question': question.trim()});
  }

  Future<AgentResponse> _agent(Map<String, Object?> body) async {
    final data = await invoke('report-agent', body);
    return AgentResponse(
      reportId: data['reportId'] as String,
      version: (data['version'] as num).toInt(),
      runId: data['runId'] as String,
    );
  }

  @override
  Future<AgentResponse> refine(String reportId, String instruction) =>
      _agent({'action': 'refine', 'reportId': reportId, 'instruction': instruction.trim()});

  @override
  Future<AgentResponse> refineBlock(String reportId, String blockId, String instruction) =>
      _agent({'action': 'refine_block', 'reportId': reportId, 'blockId': blockId, 'instruction': instruction.trim()});

  @override
  Future<AgentResponse> revert(String reportId, int version) => _agent({'action': 'revert', 'reportId': reportId, 'version': version});

  @override
  Future<AgentResponse> answerClarification(String reportId, String answer) =>
      _agent({'action': 'answer_clarification', 'reportId': reportId, 'answer': answer.trim()});

  @override
  Future<List<LibraryReport>> library(String projectId) async {
    final reports = await _client
        .from('reports')
        .select('id, title, owner_id, is_saved, current_version, updated_at, profiles(full_name, email)')
        .eq('project_id', projectId)
        .order('updated_at', ascending: false)
        .limit(300);
    if (reports.isEmpty) return const [];
    final runs = await _client
        .from('report_runs')
        .select('report_id, status, created_at')
        .inFilter('report_id', [for (final r in reports) r['id'] as String])
        .order('created_at', ascending: false)
        .limit(1000);
    final latest = <String, Map<String, dynamic>>{};
    for (final run in runs) {
      latest.putIfAbsent(run['report_id'] as String, () => run);
    }
    return [
      for (final r in reports)
        LibraryReport(
          id: r['id'] as String,
          title: r['title'] as String,
          ownerId: r['owner_id'] as String,
          ownerName: switch (r['profiles']) {
            {'full_name': final String name} when name.isNotEmpty => name,
            {'email': final String email} => email,
            _ => '–',
          },
          isSaved: r['is_saved'] == true,
          currentVersion: (r['current_version'] as num).toInt(),
          updatedAt: DateTime.parse(r['updated_at'] as String),
          lastRunStatus: latest[r['id']] == null ? null : RunStatus.parse(latest[r['id']]!['status']),
          lastRunAt: latest[r['id']] == null ? null : DateTime.parse(latest[r['id']]!['created_at'] as String),
        ),
    ];
  }

  @override
  Future<List<HistoryRun>> history({required String projectId, required String userId}) async {
    final rows = await _client
        .from('report_runs')
        .select('id, report_id, version, status, created_at, triggered_by, reports!inner(title, project_id)')
        .eq('triggered_by_user', userId)
        .eq('reports.project_id', projectId)
        .order('created_at', ascending: false)
        .limit(50);
    return [
      for (final r in rows)
        HistoryRun(
          runId: r['id'] as String,
          reportId: r['report_id'] as String,
          reportTitle: (r['reports'] as Map)['title'] as String,
          version: (r['version'] as num).toInt(),
          status: RunStatus.parse(r['status']),
          at: DateTime.parse(r['created_at'] as String),
          scheduled: r['triggered_by'] == 'schedule',
        ),
    ];
  }

  @override
  Future<RunStatus> rerun(String reportId) async {
    final data = await invoke('run-report', {'reportId': reportId});
    return RunStatus.parse(data['status']);
  }

  @override
  Future<ReportDetail?> loadReport(String reportId, {int? version}) async {
    final report = await _client
        .from('reports')
        .select('id, project_id, owner_id, title, current_version, is_saved')
        .eq('id', reportId)
        .maybeSingle();
    if (report == null) return null;
    final record = ReportRecord(
      id: report['id'] as String,
      projectId: report['project_id'] as String,
      ownerId: report['owner_id'] as String,
      title: report['title'] as String,
      currentVersion: (report['current_version'] as num).toInt(),
      isSaved: report['is_saved'] == true,
    );
    final v = version ?? record.currentVersion;
    var runs = _client.from('report_runs').select(ReportRun.columns).eq('report_id', reportId).eq('version', v);
    if (v != record.currentVersion) runs = runs.eq('status', 'succeeded');
    final (spec, run) = await (
      _client.from('report_versions').select('spec').eq('report_id', reportId).eq('version', v).maybeSingle(),
      runs.order('created_at', ascending: false).limit(1).maybeSingle(),
    ).wait;
    return ReportDetail(
      report: record,
      version: v,
      spec: ReportSpec.tryParse(spec?['spec']),
      run: run == null ? null : ReportRun.fromRow(run),
    );
  }

  @override
  Future<List<VersionEntry>> loadVersions(String reportId) async {
    final rows = await _client
        .from('report_versions')
        .select('version, instruction, change_summary, created_at, profiles(full_name, email)')
        .eq('report_id', reportId)
        .order('version', ascending: false);
    return [
      for (final r in rows)
        VersionEntry(
          version: (r['version'] as num).toInt(),
          instruction: r['instruction'] as String? ?? '',
          changeSummary: r['change_summary'] as String?,
          createdAt: DateTime.parse(r['created_at'] as String),
          createdBy: switch (r['profiles']) {
            {'full_name': final String name} when name.isNotEmpty => name,
            {'email': final String email} => email,
            _ => null,
          },
        ),
    ];
  }

  @override
  Stream<ReportRun> watchRun(String runId) {
    late final StreamController<ReportRun> controller;
    RealtimeChannel? channel;
    Timer? poll;
    var closed = false;

    Future<void> reload() async {
      if (closed) return;
      try {
        final row = await _client.from('report_runs').select(ReportRun.columns).eq('id', runId).single();
        if (closed) return;
        final run = ReportRun.fromRow(row);
        controller.add(run);
        if (!run.status.isActive) await controller.close();
      } catch (error) {
        // A failed poll is retried by the next tick; only report it when nothing else will come.
        if (!closed && poll == null) controller.addError(error);
      }
    }

    void stop() {
      closed = true;
      poll?.cancel();
      final c = channel;
      if (c != null) unawaited(_client.removeChannel(c));
    }

    controller = StreamController<ReportRun>(
      onListen: () {
        // Realtime carries each step; the poll covers a dropped socket.
        channel = _client
            .channel('report-run:$runId')
            .onPostgresChanges(
              event: PostgresChangeEvent.all,
              schema: 'public',
              table: 'report_runs',
              filter: PostgresChangeFilter(type: PostgresChangeFilterType.eq, column: 'id', value: runId),
              callback: (_) => unawaited(reload()),
            )
            .subscribe();
        poll = Timer.periodic(pollInterval, (_) => unawaited(reload()));
        unawaited(reload());
      },
      onCancel: stop,
    );
    controller.done.whenComplete(stop);
    return controller.stream;
  }
}
