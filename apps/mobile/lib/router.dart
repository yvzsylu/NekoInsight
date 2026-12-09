import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'screens/home_screen.dart';
import 'screens/login_screen.dart';
import 'screens/projects_screen.dart';
import 'screens/report_screen.dart';
import 'screens/splash_screen.dart';
import 'state/providers.dart';

abstract final class Routes {
  static const splash = '/';
  static const login = '/login';
  static const projects = '/projects';
  static const home = '/home';
  static String report(String id) => '/reports/$id';
}

/// Where a user in this state must be sent, or null to stay.
/// [signedIn] is null while the stored session is being restored.
/// [singleProject] is true when the user has exactly one project: there is nothing to pick,
/// so the picker is skipped (also after the session finishes loading on the picker).
String? redirectFor({required bool? signedIn, required bool projectChosen, required String location, bool singleProject = false}) {
  if (signedIn == null) return location == Routes.splash ? null : Routes.splash;
  if (!signedIn) return location == Routes.login ? null : Routes.login;
  if (!projectChosen) return location == Routes.projects ? null : Routes.projects;
  if (location == Routes.login || location == Routes.splash) return Routes.home;
  if (location == Routes.projects && singleProject) return Routes.home;
  return null;
}

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier<int>(0);
  ref
    ..listen(userIdProvider, (_, _) => refresh.value++)
    ..listen(currentProjectProvider, (_, _) => refresh.value++)
    ..onDispose(refresh.dispose);
  final router = GoRouter(
    initialLocation: Routes.splash,
    refreshListenable: refresh,
    redirect: (context, state) {
      final user = ref.read(userIdProvider);
      return redirectFor(
        signedIn: user.isLoading && !user.hasValue ? null : user.value != null,
        projectChosen: ref.read(currentProjectProvider) != null,
        location: state.matchedLocation,
        singleProject: ref.read(sessionProvider).value?.projects.length == 1,
      );
    },
    routes: [
      GoRoute(path: Routes.splash, builder: (_, _) => const SplashScreen()),
      GoRoute(path: Routes.login, builder: (_, _) => const LoginScreen()),
      GoRoute(path: Routes.projects, builder: (_, _) => const ProjectsScreen()),
      GoRoute(path: Routes.home, builder: (_, _) => const HomeScreen()),
      GoRoute(
        path: '/reports/:id',
        builder: (_, state) => ReportScreen(reportId: state.pathParameters['id']!),
      ),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});
