import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../data/models.dart';
import '../data/session_repository.dart';
import '../l10n/app_localizations.dart';
import '../router.dart';
import '../state/providers.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.g.dart';
import '../widgets/states.dart';

String roleLabel(AppLocalizations l, ProjectRole role) => switch (role) {
      ProjectRole.viewer => l.roleViewer,
      ProjectRole.analyst => l.roleAnalyst,
      ProjectRole.projectAdmin => l.roleProjectAdmin,
    };

class ProjectsScreen extends ConsumerWidget {
  const ProjectsScreen({super.key});

  void _open(BuildContext context, WidgetRef ref, Project project) {
    ref.read(selectedProjectIdProvider.notifier).select(project.id);
    context.go(Routes.home);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final session = ref.watch(sessionProvider);
    final signOut = TextButton(
      onPressed: () => ref.read(authRepositoryProvider).signOut(),
      child: Text(l.signOut),
    );
    return Scaffold(
      appBar: AppBar(title: Text(l.projectsTitle), actions: [signOut]),
      body: switch (session) {
        AsyncValue(:final error?) => ErrorState(
            message: error is InactiveAccountException ? l.errorInactive : l.errorGeneric,
            onRetry: error is InactiveAccountException ? null : () => ref.invalidate(sessionProvider),
          ),
        AsyncValue(value: final s?) when s.projects.isEmpty => MessageState(
            icon: Icons.folder_off_outlined,
            title: l.noProjects,
            body: l.noProjectsHint,
          ),
        AsyncValue(value: final s?) => ListView.separated(
            padding: const EdgeInsets.all(NekoTokens.spaceLg),
            itemCount: s.projects.length,
            separatorBuilder: (_, _) => const SizedBox(height: NekoTokens.spaceSm),
            itemBuilder: (context, i) {
              final p = s.projects[i];
              final selected = ref.watch(currentProjectProvider)?.id == p.id;
              return Card(
                child: ListTile(
                  leading: Icon(Icons.folder_outlined, color: context.neko.accent),
                  title: Text(p.name),
                  subtitle: Text(roleLabel(l, p.role)),
                  trailing: Icon(selected ? Icons.check_circle : Icons.chevron_right),
                  onTap: () => _open(context, ref, p),
                ),
              );
            },
          ),
        _ => const LoadingState(),
      },
    );
  }
}
