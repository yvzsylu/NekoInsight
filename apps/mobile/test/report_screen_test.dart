import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:neko_insight/data/models.dart';
import 'package:neko_insight/data/report.dart';
import 'package:neko_insight/data/run.dart';
import 'package:neko_insight/l10n/app_localizations.dart';
import 'package:neko_insight/screens/report_screen.dart';
import 'package:neko_insight/state/providers.dart';
import 'package:neko_insight/theme/app_theme.dart';

import 'fakes.dart';
import 'report_fixtures.dart';

Future<void> pumpReport(WidgetTester tester, FakeReportRepository reports, {Project project = neko, String userId = 'user-1'}) async {
  tester.view
    ..physicalSize = const Size(1200, 7000)
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        authRepositoryProvider.overrideWithValue(FakeAuthRepository(userId: userId)),
        sessionRepositoryProvider.overrideWithValue(FakeSessionRepository([project])),
        reportRepositoryProvider.overrideWithValue(reports),
        speechInputProvider.overrideWithValue(FakeSpeechInput()),
      ],
      child: MaterialApp(
        theme: buildTheme(Brightness.light),
        locale: const Locale('tr'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: const ReportScreen(reportId: 'r-1'),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(() => initializeDateFormatting('tr_TR'));

  testWidgets('renders KPI, bar, line, pie, table, empty, error, narrative and suggestions', (tester) async {
    final reports = FakeReportRepository()..details[1] = detail();
    await pumpReport(tester, reports);

    expect(find.text('Bölgelere göre ciro (v1)'), findsOneWidget);
    final kpi = tester.widget<Text>(find.byKey(const Key('kpi-ciro_kpi'))).data!;
    expect(kpi, startsWith('₺1.250.00'));
    expect(find.textContaining('%25'), findsOneWidget);
    expect(find.byType(BarChart), findsOneWidget);
    expect(find.byType(LineChart), findsOneWidget);
    expect(find.byType(PieChart), findsOneWidget);
    expect(find.text('Bayi'), findsNWidgets(2), reason: 'line legend + pie legend');
    expect(find.text('Fren balatası'), findsOneWidget);
    expect(find.text('1.520'), findsOneWidget);
    expect(find.text('gizli'), findsNothing, reason: 'only planned columns');
    expect(find.byKey(const Key('block-empty-bos')), findsOneWidget);
    expect(find.byKey(const Key('block-error-hata')), findsOneWidget);
    expect(find.byKey(const Key('block-bozuk')), findsNothing);
    expect(find.textContaining('Marmara', findRichText: true), findsWidgets);
    expect(find.textContaining('Ege ikinci sırada', findRichText: true), findsOneWidget);
    expect(find.text('Ciro, iptal edilmemiş siparişlerin toplamıdır.'), findsOneWidget);
    expect(find.text('Sadece Marmara ve Ege'), findsOneWidget);
    expect(find.byKey(const Key('refine-input')), findsOneWidget);
  });

  testWidgets('refine by text follows the new run live and shows the new version', (tester) async {
    final reports = FakeReportRepository()..details[1] = detail();
    await pumpReport(tester, reports);

    reports
      ..current = 2
      ..details[2] = detail(version: 2, current: 2, status: RunStatus.running);
    await tester.enterText(find.byKey(const Key('refine-input')), 'Sadece Marmara');
    await tester.pump();
    await tester.tap(find.byKey(const Key('refine-send')));
    await tester.pump();
    await tester.pump();
    expect(reports.actions, ['refine:Sadece Marmara']);

    reports.runs.add(run(RunStatus.running, [(StepKey.understand, StepStatus.done), (StepKey.plan, StepStatus.running)]));
    await tester.pump();
    await tester.pump();
    expect(find.text('Rapor hazırlanıyor'), findsOneWidget);
    expect(find.byKey(const Key('refine-input')), findsNothing, reason: 'no refining while a run is going');

    reports.details[2] = detail(version: 2, current: 2);
    reports.runs.add(run(RunStatus.succeeded, [for (final k in StepKey.values) (k, StepStatus.done)]));
    await tester.pumpAndSettle();
    expect(find.text('Bölgelere göre ciro (v2)'), findsOneWidget);
    expect(find.text('Rapor hazırlanıyor'), findsNothing);
    expect(find.byKey(const Key('refine-input')), findsOneWidget);
  });

  testWidgets('suggestion chip and "not right" prefill refine; block refine sends the block', (tester) async {
    final reports = FakeReportRepository()..details[1] = detail();
    await pumpReport(tester, reports);

    await tester.tap(find.text('Doğru değil'));
    await tester.pump();
    final input = tester.widget<TextField>(find.byKey(const Key('refine-input')));
    expect(input.controller!.text, startsWith('Şu varsayım doğru değil: "Ciro'));

    await tester.tap(find.byKey(const Key('block-refine-bolge_grafik')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('block-refine-input')), 'pasta grafiğe çevir');
    await tester.tap(find.byKey(const Key('block-refine-send')));
    await tester.pump();
    await tester.pump();
    expect(reports.actions, ['block:bolge_grafik:pasta grafiğe çevir']);
  });

  testWidgets('version switcher with change summaries, old version view and revert', (tester) async {
    final reports = FakeReportRepository()
      ..current = 2
      ..details[2] = detail(version: 2, current: 2)
      ..details[1] = detail(version: 1, current: 2)
      ..versions.addAll([
        VersionEntry(version: 2, instruction: 'Sadece Marmara', changeSummary: 'Rapor Marmara ile sınırlandı.', createdAt: DateTime.utc(2026, 12, 9, 9), createdBy: 'Ayşe Analist'),
        VersionEntry(version: 1, instruction: 'Bu yıl bölgelere göre toplam ciro', changeSummary: null, createdAt: DateTime.utc(2026, 12, 9, 8), createdBy: 'Ayşe Analist'),
      ]);
    await pumpReport(tester, reports);

    await tester.tap(find.byKey(const Key('report-versions')));
    await tester.pumpAndSettle();
    expect(find.text('Rapor Marmara ile sınırlandı.'), findsOneWidget);
    expect(find.textContaining('“Sadece Marmara”'), findsOneWidget);
    expect(find.text('Güncel'), findsOneWidget);
    await tester.tap(find.byKey(const Key('version-1')));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('old-version-banner')), findsOneWidget);
    expect(find.text('v1 görüntüleniyor (güncel: v2)'), findsOneWidget);
    expect(find.text('Bölgelere göre ciro (v1)'), findsOneWidget);
    expect(find.byKey(const Key('refine-input')), findsNothing, reason: 'old versions are read-only');

    await tester.tap(find.byKey(const Key('revert')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('revert-confirm')));
    await tester.pump();
    await tester.pump();
    expect(reports.actions, ['revert:1']);
    expect(find.byKey(const Key('old-version-banner')), findsNothing);
  });

  testWidgets('clarification options answer the agent', (tester) async {
    final reports = FakeReportRepository()
      ..details[1] = detail(
        status: RunStatus.needsClarification,
        spec: specJson(blocks: const [], clarification: {'question': 'Hangi dönem?', 'options': ['Bu yıl', 'Geçen yıl']}),
      );
    await pumpReport(tester, reports);
    expect(find.text('Hangi dönem?'), findsOneWidget);
    expect(find.text('Netleştirme gerekiyor'), findsNothing);
    expect(find.byKey(const Key('refine-input')), findsNothing);
    await tester.tap(find.text('Geçen yıl'));
    await tester.pump();
    await tester.pump();
    expect(reports.actions, ['answer:Geçen yıl']);
  });

  testWidgets('readers who cannot change see no refine controls but can open the AI details', (tester) async {
    final reports = FakeReportRepository()..details[1] = detail(ownerId: 'someone-else');
    await pumpReport(tester, reports);
    expect(find.byKey(const Key('refine-input')), findsNothing);
    expect(find.byKey(const Key('block-refine-bolge_grafik')), findsNothing);
    expect(find.text('Doğru değil'), findsNothing);
    expect(find.text('Sadece Marmara ve Ege'), findsNothing);

    await tester.tap(find.byKey(const Key('report-ai-details')));
    await tester.pumpAndSettle();
    expect(find.text('Yapay zekâ ne yaptı?'), findsOneWidget);
    expect(find.textContaining('1.843 token'), findsOneWidget);
    expect(find.text('select region, ciro from t'), findsOneWidget);
    expect(find.text('Düzeltilen sorgular'), findsOneWidget);
    expect(find.text('column "revenue" does not exist'), findsOneWidget);
  });

  testWidgets('project admins can change reports they do not own', (tester) async {
    final reports = FakeReportRepository()..details[1] = detail(ownerId: 'someone-else');
    await pumpReport(tester, reports, project: const Project(id: 'p-neko', name: 'Neko Parts', role: ProjectRole.projectAdmin));
    expect(find.byKey(const Key('refine-input')), findsOneWidget);
  });

  testWidgets('missing report and agent errors', (tester) async {
    await pumpReport(tester, FakeReportRepository());
    expect(find.text('Rapor bulunamadı ya da görme yetkiniz yok.'), findsOneWidget);
  });
}
