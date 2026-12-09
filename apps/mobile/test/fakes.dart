import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:neko_insight/app.dart';
import 'package:neko_insight/data/auth_repository.dart';
import 'package:neko_insight/data/library.dart';
import 'package:neko_insight/data/models.dart';
import 'package:neko_insight/data/pdf_share.dart';
import 'package:neko_insight/data/report.dart';
import 'package:neko_insight/data/report_repository.dart';
import 'package:neko_insight/data/run.dart';
import 'package:neko_insight/data/session_repository.dart';
import 'package:neko_insight/data/speech.dart';
import 'package:neko_insight/state/providers.dart';

class FakeAuthRepository implements AuthRepository {
  FakeAuthRepository({this.userId});

  String? userId;
  final _changes = StreamController<String?>.broadcast();
  final calls = <String>[];

  /// The next call fails with this, once.
  AuthFailure? failNext;

  Future<void> _maybeFail() async {
    final failure = failNext;
    failNext = null;
    if (failure != null) throw AuthError(failure);
  }

  void _setUser(String? id) {
    userId = id;
    _changes.add(id);
  }

  @override
  String? get currentUserId => userId;

  @override
  Stream<String?> userChanges() => _changes.stream;

  @override
  Future<void> signInWithPassword({required String email, required String password}) async {
    calls.add('password:$email');
    await _maybeFail();
    _setUser('user-1');
  }

  @override
  Future<void> sendCode(String email) async {
    calls.add('send:$email');
    await _maybeFail();
  }

  @override
  Future<void> verifyCode({required String email, required String code}) async {
    calls.add('verify:$email:$code');
    await _maybeFail();
    _setUser('user-1');
  }

  @override
  Future<void> signOut() async {
    calls.add('signOut');
    _setUser(null);
  }
}

class FakeSessionRepository implements SessionRepository {
  FakeSessionRepository(this.projects, {this.error});

  final List<Project> projects;
  final Object? error;

  @override
  Future<UserSession> load(String userId) async {
    if (error != null) throw error!;
    return UserSession(userId: userId, email: 'analyst@demo.local', fullName: 'Ayşe Analist', orgRole: OrgRole.member, projects: projects);
  }
}

const neko = Project(id: 'p-neko', name: 'Neko Parts', role: ProjectRole.analyst);
const foods = Project(id: 'p-foods', name: 'Fresh Foods', role: ProjectRole.viewer);

Widget testApp(
  FakeAuthRepository auth,
  FakeSessionRepository sessions, {
  FakeReportRepository? reports,
  FakeSpeechInput? speech,
  FakePdfShare? pdf,
}) =>
    ProviderScope(
      overrides: [
        authRepositoryProvider.overrideWithValue(auth),
        sessionRepositoryProvider.overrideWithValue(sessions),
        reportRepositoryProvider.overrideWithValue(reports ?? FakeReportRepository()),
        speechInputProvider.overrideWithValue(speech ?? FakeSpeechInput()),
        pdfShareProvider.overrideWithValue(pdf ?? FakePdfShare()),
      ],
      child: const NekoApp(),
    );

class FakeReportRepository implements ReportRepository {
  FakeReportRepository({this.starters = const ['Bu yıl bölgelere göre toplam ciro', 'En çok satan 10 ürün']});

  final List<String> starters;
  final asked = <String>[];
  final runs = StreamController<ReportRun>.broadcast();
  AgentErrorCode? failNext;

  @override
  Future<List<String>> starterQuestions(String projectId) async => starters;

  @override
  Future<AgentResponse> ask({required String projectId, required String question}) async {
    asked.add(question);
    final failure = failNext;
    failNext = null;
    if (failure != null) throw AgentException(failure);
    return const AgentResponse(reportId: 'r-1', version: 1, runId: 'run-1');
  }

  @override
  Stream<ReportRun> watchRun(String runId) => runs.stream;

  /// Report details by version; `current` is the current version.
  final details = <int, ReportDetail>{};
  int current = 1;
  final actions = <String>[];
  final versions = <VersionEntry>[];

  @override
  Future<ReportDetail?> loadReport(String reportId, {int? version}) async => details[version ?? current];

  @override
  Future<List<VersionEntry>> loadVersions(String reportId) async => versions;

  Future<AgentResponse> _agent(String action) async {
    actions.add(action);
    final failure = failNext;
    failNext = null;
    if (failure != null) throw AgentException(failure);
    return AgentResponse(reportId: 'r-1', version: current + 1, runId: 'run-${actions.length}');
  }

  @override
  Future<AgentResponse> refine(String reportId, String instruction) => _agent('refine:$instruction');

  @override
  Future<AgentResponse> refineBlock(String reportId, String blockId, String instruction) => _agent('block:$blockId:$instruction');

  @override
  Future<AgentResponse> revert(String reportId, int version) => _agent('revert:$version');

  @override
  Future<AgentResponse> answerClarification(String reportId, String answer) => _agent('answer:$answer');

  final libraryReports = <LibraryReport>[];
  final historyRuns = <HistoryRun>[];

  @override
  Future<List<LibraryReport>> library(String projectId) async => libraryReports;

  @override
  Future<List<HistoryRun>> history({required String projectId, required String userId}) async => historyRuns;

  @override
  Future<RunStatus> rerun(String reportId) async {
    actions.add('rerun:$reportId');
    final failure = failNext;
    failNext = null;
    if (failure != null) throw AgentException(failure);
    return RunStatus.succeeded;
  }
}

class FakePdfShare implements PdfShare {
  final shared = <(Uint8List, String)>[];

  @override
  Future<void> share(Uint8List bytes, String filename) async => shared.add((bytes, filename));
}

class FakeSpeechInput implements SpeechInput {
  FakeSpeechInput({this.available = true, this.words = 'Son 6 ayda aylık sipariş sayısı'});

  final bool available;
  final String words;
  bool listening = false;

  @override
  Future<bool> initialize() async => available;

  @override
  Future<void> start({required void Function(String text, bool isFinal) onText, required void Function() onDone}) async {
    listening = true;
    onText(words, true);
  }

  @override
  Future<void> stop() async => listening = false;
}

ReportRun run(RunStatus status, List<(StepKey, StepStatus)> steps, {String? error}) => ReportRun(
      id: 'run-1',
      reportId: 'r-1',
      version: 1,
      status: status,
      error: error,
      steps: [for (final (k, s) in steps) RunStep(key: k, status: s, durationMs: s == StepStatus.done ? 1200 : null)],
    );
