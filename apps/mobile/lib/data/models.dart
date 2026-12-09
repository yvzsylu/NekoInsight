enum ProjectRole {
  viewer,
  analyst,
  projectAdmin;

  static ProjectRole? parse(String? value) => switch (value) {
        'viewer' => viewer,
        'analyst' => analyst,
        'project_admin' => projectAdmin,
        _ => null,
      };

  bool atLeast(ProjectRole other) => index >= other.index;
}

enum OrgRole {
  member,
  admin,
  owner;

  static OrgRole parse(String? value) => switch (value) {
        'owner' => owner,
        'admin' => admin,
        _ => member,
      };

  bool get isAdmin => this != member;
}

class Project {
  const Project({required this.id, required this.name, required this.role});

  final String id;
  final String name;
  final ProjectRole role;

  @override
  bool operator ==(Object other) => other is Project && other.id == id && other.role == role && other.name == name;

  @override
  int get hashCode => Object.hash(id, name, role);
}

class UserSession {
  const UserSession({
    required this.userId,
    required this.email,
    required this.fullName,
    required this.orgRole,
    required this.projects,
  });

  final String userId;
  final String email;
  final String? fullName;
  final OrgRole orgRole;
  final List<Project> projects;

  String get displayName => (fullName?.trim().isNotEmpty ?? false) ? fullName!.trim() : email;
}

/// Same rule as the console and RLS: org admins act as project admins everywhere.
ProjectRole? effectiveRole(OrgRole orgRole, ProjectRole? membership) => orgRole.isAdmin ? ProjectRole.projectAdmin : membership;

/// Projects the user can open, in name order, with the effective role.
List<Project> visibleProjects(
  OrgRole orgRole,
  List<({String id, String name})> projects,
  Map<String, ProjectRole> memberships,
) {
  final result = <Project>[];
  for (final p in projects) {
    final role = effectiveRole(orgRole, memberships[p.id]);
    if (role != null) result.add(Project(id: p.id, name: p.name, role: role));
  }
  return result;
}
