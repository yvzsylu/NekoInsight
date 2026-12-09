import 'dart:async';

import 'package:supabase_flutter/supabase_flutter.dart';

import 'run.dart';

/// Error codes from supabase/functions/_shared/errors.ts, plus `network`.
enum AgentErrorCode { badRequest, unauthorized, forbidden, notFound, conflict, payloadTooLarge, rateLimited, upstreamUnavailable, internal, network }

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
  Future<AgentResponse> ask({required String projectId, required String question}) async {
    final data = await invoke('report-agent', {'action': 'create', 'projectId': projectId, 'question': question.trim()});
    return AgentResponse(
      reportId: data['reportId'] as String,
      version: (data['version'] as num).toInt(),
      runId: data['runId'] as String,
    );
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
