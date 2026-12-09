import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/auth_repository.dart';
import '../data/library.dart';
import '../data/models.dart';
import '../data/pdf_share.dart';
import '../data/report.dart';
import '../data/report_repository.dart';
import '../data/run.dart';
import '../data/session_repository.dart';
import '../data/speech.dart';

/// Overridden in main() (Supabase) and in tests (fakes).
final authRepositoryProvider = Provider<AuthRepository>((ref) => throw UnimplementedError('authRepositoryProvider'));
final sessionRepositoryProvider = Provider<SessionRepository>((ref) => throw UnimplementedError('sessionRepositoryProvider'));

/// The signed-in user id, starting from the restored session.
final userIdProvider = StreamProvider<String?>((ref) async* {
  final auth = ref.watch(authRepositoryProvider);
  yield auth.currentUserId;
  yield* auth.userChanges();
});

/// Profile and projects of the signed-in user; null when signed out.
final sessionProvider = FutureProvider<UserSession?>((ref) async {
  final userId = ref.watch(userIdProvider).value;
  if (userId == null) return null;
  return ref.watch(sessionRepositoryProvider).load(userId);
});

/// The project the user picked (kept for the app's lifetime).
class SelectedProjectId extends Notifier<String?> {
  @override
  String? build() {
    // A different user (or sign-out) clears the choice.
    ref.watch(userIdProvider.select((v) => v.value));
    return null;
  }

  void select(String id) => state = id;
}

final selectedProjectIdProvider = NotifierProvider<SelectedProjectId, String?>(SelectedProjectId.new);

/// The current project, only if the user can still open it. With a single project there is
/// nothing to choose, so it is current without a pick.
final currentProjectProvider = Provider<Project?>((ref) {
  final id = ref.watch(selectedProjectIdProvider);
  final projects = ref.watch(sessionProvider).value?.projects ?? const <Project>[];
  for (final p in projects) {
    if (p.id == id) return p;
  }
  return id == null && projects.length == 1 ? projects.single : null;
});

final reportRepositoryProvider = Provider<ReportRepository>((ref) => throw UnimplementedError('reportRepositoryProvider'));
final speechInputProvider = Provider<SpeechInput>((ref) => throw UnimplementedError('speechInputProvider'));

final starterQuestionsProvider = FutureProvider.autoDispose.family<List<String>, String>(
  (ref, projectId) => ref.watch(reportRepositoryProvider).starterQuestions(projectId),
);

final runProvider = StreamProvider.autoDispose.family<ReportRun, String>(
  (ref, runId) => ref.watch(reportRepositoryProvider).watchRun(runId),
);

/// A report at its current version (version null) or at an older one.
final reportDetailProvider = FutureProvider.autoDispose.family<ReportDetail?, (String, int?)>(
  (ref, key) => ref.watch(reportRepositoryProvider).loadReport(key.$1, version: key.$2),
);

final versionsProvider = FutureProvider.autoDispose.family<List<VersionEntry>, String>(
  (ref, reportId) => ref.watch(reportRepositoryProvider).loadVersions(reportId),
);

final pdfShareProvider = Provider<PdfShare>((ref) => SystemPdfShare());

final libraryProvider = FutureProvider.autoDispose.family<List<LibraryReport>, String>(
  (ref, projectId) => ref.watch(reportRepositoryProvider).library(projectId),
);

final historyProvider = FutureProvider.autoDispose.family<List<HistoryRun>, (String, String)>(
  (ref, key) => ref.watch(reportRepositoryProvider).history(projectId: key.$1, userId: key.$2),
);
