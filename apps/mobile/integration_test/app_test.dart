/// Drives the real app on a simulator against the local stack (run by scripts/mobile-e2e.sh).
/// Needs --dart-define-from-file=config/local.json and --dart-define=DEMO_PASSWORD=….
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:neko_insight/main.dart' as app;

const password = String.fromEnvironment('DEMO_PASSWORD');

Future<void> waitFor(WidgetTester tester, Finder finder, {Duration timeout = const Duration(seconds: 90)}) async {
  final end = DateTime.now().add(timeout);
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 250));
    if (finder.evaluate().isNotEmpty) return;
  }
  final visible = tester.widgetList<Text>(find.byType(Text)).map((t) => t.data ?? t.textSpan?.toPlainText()).join(' | ');
  throw TestFailure('timed out waiting for $finder; visible: $visible');
}

/// Marks a moment for the screenshot script, then holds the screen still.
Future<void> checkpoint(WidgetTester tester, String name) async {
  // ignore: avoid_print
  print('CHECKPOINT:$name');
  final end = DateTime.now().add(const Duration(seconds: 4));
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 200));
  }
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('analyst: sign in, ask, read, history, library, rerun, PDF', (tester) async {
    expect(password, isNotEmpty, reason: 'pass --dart-define=DEMO_PASSWORD');
    await app.main();
    await tester.pump(const Duration(seconds: 1));

    // A session from an earlier run is signed out first.
    final menu = find.byKey(const Key('home-menu'));
    if (menu.evaluate().isNotEmpty) {
      await tester.tap(menu);
      await tester.pump(const Duration(seconds: 1));
      await tester.tap(find.text('Çıkış yap'));
    }
    await waitFor(tester, find.byKey(const Key('login-email')));
    await tester.enterText(find.byKey(const Key('login-email')), 'analyst@demo.local');
    await tester.enterText(find.byKey(const Key('login-password')), password);
    await tester.tap(find.byKey(const Key('login-submit')));

    // The analyst has one project, so the app opens it directly.
    await waitFor(tester, find.text('Bu projede sorabilecekleriniz'));
    await checkpoint(tester, 'ask');
    await tester.enterText(find.byKey(const Key('ask-input')), 'Son 6 ayda aylık sipariş sayısı');
    await tester.pump(const Duration(milliseconds: 300));
    await tester.tap(find.byKey(const Key('ask-submit')));
    await waitFor(tester, find.text('Rapor hazırlanıyor'));
    await checkpoint(tester, 'timeline');
    await waitFor(tester, find.byKey(const Key('ask-open-report')));
    await tester.tap(find.byKey(const Key('ask-open-report')));
    await waitFor(tester, find.byKey(const Key('report-versions')));
    await tester.pump(const Duration(seconds: 2));
    await checkpoint(tester, 'report');

    await tester.tap(find.byKey(const Key('report-ai-details')));
    await waitFor(tester, find.text('Yapay zekâ ne yaptı?'));
    await checkpoint(tester, 'ai-details');
    await tester.tapAt(const Offset(20, 60));
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.byType(BackButton));
    await tester.pump(const Duration(seconds: 1));

    await tester.tap(find.text('Raporlar').last);
    await waitFor(tester, find.byKey(const Key('library-search')));
    await tester.tap(find.text('Geçmişim'));
    await waitFor(tester, find.textContaining(RegExp('son 6 ay', caseSensitive: false)));
    await checkpoint(tester, 'history');
    await tester.tap(find.text('Raporlar').first);
    await tester.pump(const Duration(seconds: 2));
    await checkpoint(tester, 'library');

    await tester.tap(find.textContaining(RegExp('son 6 ay', caseSensitive: false)).first);
    await waitFor(tester, find.byKey(const Key('report-menu')));
    await tester.tap(find.byKey(const Key('report-menu')));
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.text('Yeniden çalıştır'));
    await waitFor(tester, find.text('Rapor güncel verilerle yeniden çalıştırıldı.'), timeout: const Duration(seconds: 60));
    await checkpoint(tester, 'rerun');

    await tester.tap(find.byKey(const Key('report-menu')));
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.text('PDF olarak paylaş'));
    // Building the PDF takes a moment; then the system share sheet opens over the app.
    final end = DateTime.now().add(const Duration(seconds: 6));
    while (DateTime.now().isBefore(end)) {
      await tester.pump(const Duration(milliseconds: 200));
    }
    expect(find.text('PDF oluşturulamadı.'), findsNothing);
    await checkpoint(tester, 'pdf-share');
  });
}
