import 'package:flutter_test/flutter_test.dart';
import 'package:neko_insight/config.dart';
import 'package:neko_insight/data/auth_repository.dart';
import 'package:neko_insight/data/models.dart';
import 'package:neko_insight/router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  group('AppConfig', () {
    test('accepts an http(s) URL and a publishable key', () {
      final c = AppConfig.parse(url: 'http://127.0.0.1:54321/', key: ' sb_publishable_abc ');
      expect(c.supabaseUrl, 'http://127.0.0.1:54321');
      expect(c.publishableKey, 'sb_publishable_abc');
    });
    test('rejects secret keys, legacy keys and bad URLs', () {
      expect(() => AppConfig.parse(url: 'https://x.supabase.co', key: 'sb_secret_abc'), throwsA(isA<ConfigException>()));
      expect(() => AppConfig.parse(url: 'https://x.supabase.co', key: 'eyJhbGciOi.legacy'), throwsA(isA<ConfigException>()));
      expect(() => AppConfig.parse(url: '', key: 'sb_publishable_abc'), throwsA(isA<ConfigException>()));
      expect(() => AppConfig.parse(url: 'ftp://x', key: 'sb_publishable_abc'), throwsA(isA<ConfigException>()));
    });
  });

  group('roles and projects', () {
    test('org admins act as project admins everywhere', () {
      expect(effectiveRole(OrgRole.owner, null), ProjectRole.projectAdmin);
      expect(effectiveRole(OrgRole.member, ProjectRole.viewer), ProjectRole.viewer);
      expect(effectiveRole(OrgRole.member, null), isNull);
    });
    test('lists only projects the user can open', () {
      final list = visibleProjects(OrgRole.member, [(id: 'a', name: 'A'), (id: 'b', name: 'B')], {'b': ProjectRole.analyst});
      expect(list, [const Project(id: 'b', name: 'B', role: ProjectRole.analyst)]);
      expect(visibleProjects(OrgRole.admin, [(id: 'a', name: 'A')], {}).single.role, ProjectRole.projectAdmin);
    });
    test('parses and orders roles', () {
      expect(ProjectRole.parse('project_admin'), ProjectRole.projectAdmin);
      expect(ProjectRole.parse('owner'), isNull);
      expect(ProjectRole.analyst.atLeast(ProjectRole.viewer), isTrue);
      expect(ProjectRole.viewer.atLeast(ProjectRole.analyst), isFalse);
      expect(OrgRole.parse('owner').isAdmin, isTrue);
      expect(OrgRole.parse(null), OrgRole.member);
    });
  });

  group('redirects', () {
    test('restoring → splash, signed out → login, no project → picker, done → home', () {
      expect(redirectFor(signedIn: null, projectChosen: false, location: Routes.home), Routes.splash);
      expect(redirectFor(signedIn: false, projectChosen: false, location: Routes.home), Routes.login);
      expect(redirectFor(signedIn: false, projectChosen: false, location: Routes.login), isNull);
      expect(redirectFor(signedIn: true, projectChosen: false, location: Routes.home), Routes.projects);
      expect(redirectFor(signedIn: true, projectChosen: true, location: Routes.login), Routes.home);
      expect(redirectFor(signedIn: true, projectChosen: true, location: Routes.projects), isNull, reason: 'switching projects');
      expect(
        redirectFor(signedIn: true, projectChosen: true, location: Routes.projects, singleProject: true),
        Routes.home,
        reason: 'a single project needs no picker, even when the session loaded on the picker',
      );
    });
  });

  group('auth errors', () {
    test('map Supabase error codes to messages', () {
      expect(classifyAuthError(const AuthException('x', code: 'invalid_credentials')), AuthFailure.invalidCredentials);
      expect(classifyAuthError(const AuthException('x', code: 'otp_expired')), AuthFailure.invalidCode);
      expect(classifyAuthError(const AuthException('x', code: 'over_email_send_rate_limit')), AuthFailure.rateLimited);
      expect(classifyAuthError(const AuthException('x', statusCode: '429')), AuthFailure.rateLimited);
      expect(classifyAuthError(AuthRetryableFetchException()), AuthFailure.network);
      expect(classifyAuthError(StateError('?')), AuthFailure.generic);
    });
  });
}
