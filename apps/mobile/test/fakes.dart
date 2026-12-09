import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:neko_insight/app.dart';
import 'package:neko_insight/data/auth_repository.dart';
import 'package:neko_insight/data/models.dart';
import 'package:neko_insight/data/session_repository.dart';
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

Widget testApp(FakeAuthRepository auth, FakeSessionRepository sessions) => ProviderScope(
      overrides: [
        authRepositoryProvider.overrideWithValue(auth),
        sessionRepositoryProvider.overrideWithValue(sessions),
      ],
      child: const NekoApp(),
    );
