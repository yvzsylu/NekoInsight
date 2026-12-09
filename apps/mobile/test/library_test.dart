import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:neko_insight/data/library.dart';
import 'package:neko_insight/data/models.dart';
import 'package:neko_insight/data/report_pdf.dart';
import 'package:neko_insight/data/run.dart';
import 'package:pdf/widgets.dart' as pw;

import 'fakes.dart';
import 'report_fixtures.dart';

LibraryReport report(String id, String title, {String owner = 'user-1', String ownerName = 'Ayşe Analist', bool saved = false, RunStatus? status}) =>
    LibraryReport(
      id: id,
      title: title,
      ownerId: owner,
      ownerName: ownerName,
      isSaved: saved,
      currentVersion: 2,
      updatedAt: DateTime.utc(2026, 12, 9, 8),
      lastRunStatus: status,
      lastRunAt: status == null ? null : DateTime.utc(2026, 12, 9, 8, 30),
    );

FakeReportRepository libraryRepo() => FakeReportRepository()
  ..details[1] = detail()
  ..libraryReports.addAll([
    report('a', 'İzmir satışları', status: RunStatus.succeeded),
    report('b', 'Kanal payları', owner: 'other', ownerName: 'Mert Kaya', saved: true, status: RunStatus.failed),
    report('c', 'Stok durumu', owner: 'other', ownerName: 'Mert Kaya'),
  ])
  ..historyRuns.addAll([
    HistoryRun(runId: 'h1', reportId: 'a', reportTitle: 'İzmir satışları', version: 2, status: RunStatus.succeeded, at: DateTime.utc(2026, 12, 9, 9), scheduled: false),
    HistoryRun(runId: 'h2', reportId: 'b', reportTitle: 'Kanal payları', version: 1, status: RunStatus.failed, at: DateTime.utc(2026, 12, 8, 5), scheduled: true),
  ]);

Future<void> openReportsTab(WidgetTester tester, FakeReportRepository reports, {Project project = neko, FakePdfShare? pdf}) async {
  await tester.pumpWidget(testApp(FakeAuthRepository(userId: 'user-1'), FakeSessionRepository([project]), reports: reports, pdf: pdf));
  await tester.pumpAndSettle();
  await tester.tap(find.text('Raporlar').last);
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(() => initializeDateFormatting('tr_TR'));

  test('library search folds Turkish casing and filters by saved and owner', () {
    final all = libraryRepo().libraryReports;
    expect(filterLibrary(all, 'IZMIR', LibraryFilter.all, 'user-1').map((r) => r.id), ['a']);
    expect(filterLibrary(all, 'mert', LibraryFilter.all, 'user-1').map((r) => r.id), ['b', 'c']);
    expect(filterLibrary(all, '', LibraryFilter.saved, 'user-1').map((r) => r.id), ['b']);
    expect(filterLibrary(all, '', LibraryFilter.mine, 'user-1').map((r) => r.id), ['a']);
    expect(foldTurkish('ŞEKER Ğ ı İ'), 'seker g i i');
  });

  test('PDF: a real document with the bundled Turkish font, and a safe file name', () async {
    final bytes = await buildReportPdf(
      detail(),
      regular: pw.Font.ttf(File('assets/fonts/Inter-Regular.ttf').readAsBytesSync().buffer.asByteData()),
      bold: pw.Font.ttf(File('assets/fonts/Inter-SemiBold.ttf').readAsBytesSync().buffer.asByteData()),
      now: DateTime.utc(2026, 12, 9, 9),
    );
    expect(ascii.decode(bytes.sublist(0, 5)), '%PDF-');
    expect(bytes.length, greaterThan(10000));
    expect(pdfFileName('Bölgelere göre ciro: 2026 (Şubat)'), 'bolgelere-gore-ciro-2026-subat.pdf');
    expect(pdfFileName('???'), 'rapor.pdf');
  });

  testWidgets('library: list, search, filters, open a report', (tester) async {
    await openReportsTab(tester, libraryRepo());
    expect(find.text('İzmir satışları'), findsOneWidget);
    expect(find.text('Kanal payları'), findsOneWidget);
    expect(find.byIcon(Icons.bookmark), findsOneWidget);

    await tester.enterText(find.byKey(const Key('library-search')), 'izmir');
    await tester.pumpAndSettle();
    expect(find.text('Kanal payları'), findsNothing);
    await tester.enterText(find.byKey(const Key('library-search')), 'yok böyle');
    await tester.pumpAndSettle();
    expect(find.text('Aramanızla eşleşen rapor yok.'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('library-search')), '');
    await tester.tap(find.text('Kaydedilenler'));
    await tester.pumpAndSettle();
    expect(find.text('İzmir satışları'), findsNothing);
    expect(find.text('Kanal payları'), findsOneWidget);
    await tester.tap(find.text('Benim'));
    await tester.pumpAndSettle();
    expect(find.text('İzmir satışları'), findsOneWidget);

    await tester.tap(find.text('İzmir satışları'));
    await tester.pumpAndSettle();
    expect(find.text('Bölgelere göre ciro (v1)'), findsOneWidget);
  });

  testWidgets('history lists my runs with status, version and schedule', (tester) async {
    await openReportsTab(tester, libraryRepo());
    await tester.tap(find.text('Geçmişim'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('history-h1')), findsOneWidget);
    expect(find.textContaining('v1 · '), findsOneWidget);
    expect(find.textContaining('Zamanlanmış'), findsOneWidget);
    expect(find.byIcon(Icons.error_outline), findsOneWidget);
  });

  testWidgets('viewers: no "mine" filter and a viewer empty state', (tester) async {
    const viewer = Project(id: 'p-neko', name: 'Neko Parts', role: ProjectRole.viewer);
    await openReportsTab(tester, FakeReportRepository(), project: viewer);
    expect(find.text('Benim'), findsNothing);
    expect(find.text('Paylaşılan (kaydedilen) raporlar burada görünür.'), findsOneWidget);
  });

  testWidgets('report menu: rerun and PDF share', (tester) async {
    final reports = libraryRepo();
    final pdf = FakePdfShare();
    await openReportsTab(tester, reports, pdf: pdf);
    await tester.tap(find.text('İzmir satışları'));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('report-menu')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Yeniden çalıştır'));
    await tester.pumpAndSettle();
    expect(reports.actions, ['rerun:a']);
    expect(find.text('Rapor güncel verilerle yeniden çalıştırıldı.'), findsOneWidget);

    await tester.tap(find.byKey(const Key('report-menu')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('PDF olarak paylaş'));
    await tester.runAsync(() => Future<void>.delayed(const Duration(seconds: 2)));
    await tester.pumpAndSettle();
    expect(pdf.shared, hasLength(1));
    expect(pdf.shared.single.$2, 'bolgelere-gore-ciro-v1.pdf');
    expect(ascii.decode(pdf.shared.single.$1.sublist(0, 5)), '%PDF-');
  });
}
