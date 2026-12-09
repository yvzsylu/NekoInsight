import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:neko_insight/data/auth_repository.dart';
import 'package:neko_insight/data/session_repository.dart';

import 'fakes.dart';

void main() {
  testWidgets('password sign-in, project picker, home and sign-out', (tester) async {
    final auth = FakeAuthRepository();
    await tester.pumpWidget(testApp(auth, FakeSessionRepository([foods, neko])));
    await tester.pumpAndSettle();
    expect(find.text('Verine sor, raporunu al.'), findsOneWidget);

    // Validation runs before any call.
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    expect(find.text('Geçerli bir e-posta girin.'), findsOneWidget);
    expect(auth.calls, isEmpty);

    // A wrong password shows the Turkish message.
    await tester.enterText(find.byKey(const Key('login-email')), 'analyst@demo.local');
    await tester.enterText(find.byKey(const Key('login-password')), 'wrong');
    auth.failNext = AuthFailure.invalidCredentials;
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    expect(find.text('E-posta veya şifre hatalı.'), findsOneWidget);

    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    expect(find.text('Proje seçin'), findsOneWidget);
    expect(find.text('Fresh Foods'), findsOneWidget);
    expect(find.text('İzleyici'), findsOneWidget);

    await tester.tap(find.text('Neko Parts'));
    await tester.pumpAndSettle();
    expect(find.text('Neko Parts'), findsOneWidget);
    expect(find.text('Analist'), findsOneWidget);
    expect(find.text('Sor'), findsOneWidget);

    await tester.tap(find.byKey(const Key('home-menu')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Çıkış yap'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('login-submit')), findsOneWidget);
    expect(auth.calls, ['password:analyst@demo.local', 'password:analyst@demo.local', 'signOut']);
  });

  testWidgets('e-mail code sign-in opens the only project directly', (tester) async {
    final auth = FakeAuthRepository();
    await tester.pumpWidget(testApp(auth, FakeSessionRepository([neko])));
    await tester.pumpAndSettle();
    await tester.tap(find.text('E-posta kodu'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('login-email')), 'analyst@demo.local');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    expect(find.textContaining('6 haneli bir kod gönderdik'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('login-code')), '12');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    expect(find.text('6 haneli kodu girin.'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('login-code')), '123456');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    expect(auth.calls, ['send:analyst@demo.local', 'verify:analyst@demo.local:123456']);
    expect(find.text('Neko Parts'), findsOneWidget);
    expect(find.text('Raporlar'), findsOneWidget);
  });

  testWidgets('restored session without projects shows the empty state', (tester) async {
    await tester.pumpWidget(testApp(FakeAuthRepository(userId: 'user-1'), FakeSessionRepository([])));
    await tester.pumpAndSettle();
    expect(find.text('Henüz bir projeye eklenmediniz.'), findsOneWidget);
  });

  testWidgets('deactivated accounts get a clear error', (tester) async {
    await tester.pumpWidget(
      testApp(FakeAuthRepository(userId: 'user-1'), FakeSessionRepository([], error: const InactiveAccountException())),
    );
    await tester.pumpAndSettle();
    expect(find.text('Hesabınız devre dışı. Yöneticinizle görüşün.'), findsOneWidget);
    expect(find.text('Tekrar dene'), findsNothing);
  });

  testWidgets('signing out and in again with one project opens it directly', (tester) async {
    final auth = FakeAuthRepository(userId: 'user-1');
    await tester.pumpWidget(testApp(auth, FakeSessionRepository([neko])));
    await tester.pumpAndSettle();
    expect(find.text('Sor'), findsOneWidget);
    await tester.tap(find.byKey(const Key('home-menu')));
    await tester.pumpAndSettle();
    expect(find.text('Projeyi değiştir'), findsNothing);
    await tester.tap(find.text('Çıkış yap'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('login-email')), 'analyst@demo.local');
    await tester.enterText(find.byKey(const Key('login-password')), 'x');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    expect(find.text('Proje seçin'), findsNothing);
    expect(find.text('Sor'), findsOneWidget);
  });
}
