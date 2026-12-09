/// Live check of the Supabase repositories against the local stack (opt-in).
/// Run: DEMO_PASSWORD=… flutter test test/live --dart-define=LIVE=true
/// (reads the URL and publishable key from config/local.json; asks one question with the LLM).
library;

import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:neko_insight/data/report_repository.dart';
import 'package:neko_insight/data/run.dart';
import 'package:neko_insight/data/session_repository.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

const live = bool.fromEnvironment('LIVE');

void main() {
  test('analyst asks on Neko Parts and follows the run live', () async {
    final config = jsonDecode(File('config/local.json').readAsStringSync()) as Map<String, dynamic>;
    final client = SupabaseClient(
      config['SUPABASE_URL'] as String,
      config['SUPABASE_PUBLISHABLE_KEY'] as String,
      authOptions: const AuthClientOptions(autoRefreshToken: false),
    );
    final auth = await client.auth.signInWithPassword(email: 'analyst@demo.local', password: Platform.environment['DEMO_PASSWORD']!);
    await client.realtime.setAuth(auth.session!.accessToken);

    final session = await SupabaseSessionRepository(client).load(auth.user!.id);
    final project = session.projects.singleWhere((p) => p.name == 'Neko Parts');
    expect(session.projects.map((p) => p.name), isNot(contains('Fresh Foods')));

    final reports = SupabaseReportRepository(client);
    final starters = await reports.starterQuestions(project.id);
    expect(starters, isNotEmpty);

    final started = await reports.ask(projectId: project.id, question: 'Bu yıl bölgelere göre toplam ciro');
    final seen = <ReportRun>[];
    await for (final run in reports.watchRun(started.runId).timeout(const Duration(seconds: 90))) {
      seen.add(run);
    }
    final last = seen.last;
    final statuses = seen.map((r) => r.status.name).toSet();
    final steps = buildTimeline(last.steps, last.status);
    // ignore: avoid_print
    print('starters=${starters.length} updates=${seen.length} statuses=$statuses '
        'steps=${steps.map((s) => '${s.key.name}:${s.status.name}').join(',')}');
    expect(last.status, RunStatus.succeeded);
    expect(seen.length, greaterThan(1), reason: 'progress arrives before the end');
    expect(steps.every((s) => s.status == StepStatus.done), isTrue);

    await expectLater(
      reports.ask(projectId: '00000000-0000-0000-0000-000000000000', question: 'x'),
      throwsA(isA<AgentException>()),
    );
    await client.dispose();
  }, skip: live ? false : 'live test: pass --dart-define=LIVE=true', timeout: const Timeout(Duration(minutes: 2)));
}
