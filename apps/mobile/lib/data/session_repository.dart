import 'package:supabase_flutter/supabase_flutter.dart';

import 'models.dart';

class InactiveAccountException implements Exception {
  const InactiveAccountException();
}

abstract interface class SessionRepository {
  /// Profile and visible projects of the signed-in user (RLS-scoped reads).
  Future<UserSession> load(String userId);
}

class SupabaseSessionRepository implements SessionRepository {
  SupabaseSessionRepository(this._client);

  final SupabaseClient _client;

  @override
  Future<UserSession> load(String userId) async {
    final (profile, projects, memberships) = await (
      _client.from('profiles').select('email, full_name, org_role, is_active').eq('id', userId).maybeSingle(),
      _client.from('projects').select('id, name').order('name'),
      _client.from('project_members').select('project_id, role').eq('user_id', userId),
    ).wait;
    if (profile == null || profile['is_active'] != true) throw const InactiveAccountException();
    final orgRole = OrgRole.parse(profile['org_role'] as String?);
    final roles = <String, ProjectRole>{
      for (final m in memberships) m['project_id'] as String: ?ProjectRole.parse(m['role'] as String?),
    };
    return UserSession(
      userId: userId,
      email: profile['email'] as String,
      fullName: profile['full_name'] as String?,
      orgRole: orgRole,
      projects: visibleProjects(
        orgRole,
        [for (final p in projects) (id: p['id'] as String, name: p['name'] as String)],
        roles,
      ),
    );
  }
}
