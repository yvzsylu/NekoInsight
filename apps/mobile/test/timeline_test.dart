import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:neko_insight/data/report_repository.dart';
import 'package:neko_insight/data/run.dart';
import 'package:neko_insight/l10n/app_localizations.dart';
import 'package:neko_insight/theme/app_theme.dart';
import 'package:neko_insight/widgets/step_timeline.dart';

import 'fakes.dart';

const done = StepStatus.done;
const running = StepStatus.running;

Widget wrap(Widget child) => MaterialApp(
      theme: buildTheme(Brightness.light),
      locale: const Locale('tr'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: Scaffold(body: SingleChildScrollView(child: child)),
    );

void main() {
  group('buildTimeline', () {
    List<(StepKey, StepStatus)> statuses(List<TimelineItem> items) => [for (final i in items) (i.key, i.status)];

    test('an active run shows the base steps, later ones pending', () {
      final items = buildTimeline(run(RunStatus.running, [(StepKey.understand, done), (StepKey.plan, running)]).steps, RunStatus.running);
      expect(statuses(items), [
        (StepKey.understand, done),
        (StepKey.plan, running),
        (StepKey.execute, StepStatus.pending),
        (StepKey.narrate, StepStatus.pending),
        (StepKey.save, StepStatus.pending),
      ]);
      expect(timelineProgress(items), (done: 1, total: 5));
    });

    test('guard and repair appear only when reported; latest entry per step wins', () {
      final steps = run(RunStatus.running, [
        (StepKey.understand, done),
        (StepKey.plan, done),
        (StepKey.guard, done),
        (StepKey.execute, running),
        (StepKey.repair, running),
        (StepKey.execute, done),
      ]).steps;
      final items = buildTimeline(steps, RunStatus.running);
      expect(items.map((i) => i.key), [StepKey.understand, StepKey.plan, StepKey.guard, StepKey.execute, StepKey.repair, StepKey.narrate, StepKey.save]);
      expect(items[3].status, done);
    });

    test('a failed run marks a cut-short step failed and the rest skipped', () {
      final items = buildTimeline(run(RunStatus.failed, [(StepKey.understand, done), (StepKey.plan, running)]).steps, RunStatus.failed);
      expect(statuses(items), [
        (StepKey.understand, done),
        (StepKey.plan, StepStatus.failed),
        (StepKey.execute, StepStatus.skipped),
        (StepKey.narrate, StepStatus.skipped),
        (StepKey.save, StepStatus.skipped),
      ]);
    });

    test('a succeeded run drops steps it never needed', () {
      final items = buildTimeline(
        run(RunStatus.succeeded, [(StepKey.understand, done), (StepKey.plan, done), (StepKey.execute, done), (StepKey.save, done)]).steps,
        RunStatus.succeeded,
      );
      expect(items.map((i) => i.key), [StepKey.understand, StepKey.plan, StepKey.execute, StepKey.save]);
    });

    test('parsing drops unknown steps and statuses', () {
      final r = ReportRun.fromRow({
        'id': 'x',
        'report_id': 'r',
        'version': 2,
        'status': 'needs_clarification',
        'steps': [
          {'key': 'plan', 'status': 'done', 'durationMs': 812.6, 'at': 'now'},
          {'key': 'hack', 'status': 'done'},
          {'key': 'save', 'status': 'weird'},
          'nope',
        ],
      });
      expect(r.status, RunStatus.needsClarification);
      expect(r.steps.single.key, StepKey.plan);
      expect(r.steps.single.durationMs, 813);
    });

    test('agent error bodies map to codes', () {
      expect(parseAgentErrorCode({'error': {'code': 'rate_limited'}}), AgentErrorCode.rateLimited);
      expect(parseAgentErrorCode({'error': {'code': 'daily_cap_reached'}}), AgentErrorCode.dailyCapReached);
      expect(parseAgentErrorCode({'error': {'code': 'upstream_unavailable'}}), AgentErrorCode.upstreamUnavailable);
      expect(parseAgentErrorCode('<html>'), AgentErrorCode.internal);
    });
  });

  group('StepTimeline widget', () {
    testWidgets('running: spinner on the current step, pending later steps, progress', (tester) async {
      await tester.pumpWidget(wrap(StepTimeline(run: run(RunStatus.running, [(StepKey.understand, done), (StepKey.plan, running)]))));
      expect(find.text('Rapor hazırlanıyor'), findsOneWidget);
      expect(find.text('1/5 adım'), findsOneWidget);
      expect(find.byKey(const Key('step-understand-done')), findsOneWidget);
      expect(find.text('1,2 sn'), findsOneWidget);
      expect(find.byKey(const Key('step-plan-running')), findsOneWidget);
      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      expect(find.text('Bekliyor'), findsNWidgets(3));
    });

    testWidgets('succeeded: every step done', (tester) async {
      final steps = [for (final k in [StepKey.understand, StepKey.plan, StepKey.execute, StepKey.narrate, StepKey.save]) (k, done)];
      await tester.pumpWidget(wrap(StepTimeline(run: run(RunStatus.succeeded, steps))));
      expect(find.text('Rapor hazır'), findsOneWidget);
      expect(find.text('5/5 adım'), findsOneWidget);
      expect(find.byIcon(Icons.check_circle), findsNWidgets(5));
      expect(find.byType(CircularProgressIndicator), findsNothing);
    });

    testWidgets('failed: failed and skipped steps', (tester) async {
      await tester.pumpWidget(wrap(StepTimeline(run: run(RunStatus.failed, [(StepKey.understand, done), (StepKey.plan, running)]))));
      expect(find.text('Rapor tamamlanamadı'), findsOneWidget);
      expect(find.byKey(const Key('step-plan-failed')), findsOneWidget);
      expect(find.text('Başarısız'), findsOneWidget);
      expect(find.text('Atlandı'), findsNWidgets(3));
    });

    testWidgets('clarification: titled accordingly', (tester) async {
      await tester.pumpWidget(wrap(StepTimeline(run: run(RunStatus.needsClarification, [(StepKey.understand, done)]))));
      expect(find.text('Netleştirme gerekiyor'), findsOneWidget);
      expect(find.byKey(const Key('step-plan-skipped')), findsOneWidget);
    });
  });
}
