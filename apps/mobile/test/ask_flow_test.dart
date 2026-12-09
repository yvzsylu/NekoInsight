import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:neko_insight/data/models.dart';
import 'package:neko_insight/data/report_repository.dart';
import 'package:neko_insight/data/run.dart';

import 'fakes.dart';
import 'report_fixtures.dart';

const done = StepStatus.done;

void main() {
  setUpAll(() => initializeDateFormatting('tr_TR'));

  testWidgets('starter question → live timeline → open the report', (tester) async {
    final reports = FakeReportRepository()..details[1] = detail();
    await tester.pumpWidget(testApp(FakeAuthRepository(userId: 'u'), FakeSessionRepository([neko]), reports: reports));
    await tester.pumpAndSettle();
    expect(find.text('Bu projede sorabilecekleriniz'), findsOneWidget);

    await tester.tap(find.text('Bu yıl bölgelere göre toplam ciro'));
    await tester.pump();
    expect(reports.asked, ['Bu yıl bölgelere göre toplam ciro']);

    reports.runs.add(run(RunStatus.running, [(StepKey.understand, done), (StepKey.plan, StepStatus.running)]));
    await tester.pump();
    expect(find.text('Rapor hazırlanıyor'), findsOneWidget);
    expect(find.byKey(const Key('step-plan-running')), findsOneWidget);
    expect(find.byKey(const Key('ask-open-report')), findsNothing);

    reports.runs.add(run(RunStatus.succeeded, [for (final k in [StepKey.understand, StepKey.plan, StepKey.execute, StepKey.narrate, StepKey.save]) (k, done)]));
    await tester.pump();
    expect(find.text('Rapor hazır'), findsOneWidget);
    await tester.tap(find.byKey(const Key('ask-open-report')));
    await tester.pumpAndSettle();
    expect(find.text('Bölgelere göre ciro (v1)'), findsOneWidget);
  });

  testWidgets('a failed or timed-out run shows the Turkish message, not the server text', (tester) async {
    final reports = FakeReportRepository()..details[1] = detail();
    await tester.pumpWidget(testApp(FakeAuthRepository(userId: 'u'), FakeSessionRepository([neko]), reports: reports));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Bu yıl bölgelere göre toplam ciro'));
    await tester.pump();
    reports.runs.add(run(RunStatus.failed, [(StepKey.understand, done), (StepKey.plan, StepStatus.failed)],
        error: 'Report generation timed out'));
    await tester.pump();
    expect(find.textContaining('Rapor çalıştırılamadı.'), findsOneWidget);
    expect(find.textContaining('timed out'), findsNothing);
  });

  testWidgets('typed question with an agent error, then voice dictation', (tester) async {
    final reports = FakeReportRepository(starters: const [])..failNext = AgentErrorCode.rateLimited;
    final speech = FakeSpeechInput();
    await tester.pumpWidget(testApp(FakeAuthRepository(userId: 'u'), FakeSessionRepository([neko]), reports: reports, speech: speech));
    await tester.pumpAndSettle();
    expect(find.text('Veri profillendikten sonra burada örnek sorular görünecek.'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('ask-input')), '  En çok ciro getiren 10 ürün ');
    await tester.pump();
    await tester.tap(find.byKey(const Key('ask-submit')));
    await tester.pump();
    await tester.pump();
    expect(find.text('Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin.'), findsOneWidget);
    expect(reports.asked, ['En çok ciro getiren 10 ürün']);

    await tester.tap(find.byKey(const Key('ask-voice')));
    await tester.pump();
    expect(speech.listening, isTrue);
    expect(find.text('Son 6 ayda aylık sipariş sayısı'), findsOneWidget);
    await tester.tap(find.byKey(const Key('ask-submit')));
    await tester.pump();
    await tester.pump();
    expect(speech.listening, isFalse);
    expect(reports.asked.last, 'Son 6 ayda aylık sipariş sayısı');
    expect(find.text('Rapor hazırlanıyor'), findsNothing, reason: 'no run event yet: loading state');
  });

  testWidgets('voice unavailable shows a message', (tester) async {
    await tester.pumpWidget(
      testApp(FakeAuthRepository(userId: 'u'), FakeSessionRepository([neko]), speech: FakeSpeechInput(available: false)),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('ask-voice')));
    await tester.pumpAndSettle();
    expect(find.textContaining('Ses tanıma başlatılamadı'), findsOneWidget);
  });

  testWidgets('viewers cannot ask', (tester) async {
    const viewerProject = Project(id: 'p', name: 'Neko Parts', role: ProjectRole.viewer);
    await tester.pumpWidget(testApp(FakeAuthRepository(userId: 'u'), FakeSessionRepository([viewerProject])));
    await tester.pumpAndSettle();
    expect(find.text('Soru sormak için analist rolü gerekir.'), findsOneWidget);
    expect(find.byKey(const Key('ask-input')), findsNothing);
  });
}
