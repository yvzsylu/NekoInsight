import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../l10n/app_localizations.dart';
import '../router.dart';
import '../state/providers.dart';
import '../widgets/states.dart';
import 'projects_screen.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final project = ref.watch(currentProjectProvider);
    if (project == null) return const Scaffold(body: LoadingState());
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(project.name),
            Text(roleLabel(l, project.role), style: Theme.of(context).textTheme.bodySmall),
          ],
        ),
        actions: [
          PopupMenuButton<String>(
            key: const Key('home-menu'),
            onSelected: (value) => switch (value) {
              'project' => context.go(Routes.projects),
              _ => ref.read(authRepositoryProvider).signOut(),
            },
            itemBuilder: (_) => [
              PopupMenuItem(value: 'project', child: Text(l.switchProject)),
              PopupMenuItem(value: 'signout', child: Text(l.signOut)),
            ],
          ),
        ],
      ),
      body: IndexedStack(
        index: _tab,
        children: [
          MessageState(icon: Icons.chat_bubble_outline, title: l.askComingSoon),
          MessageState(icon: Icons.insert_chart_outlined, title: l.reportsComingSoon),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.chat_bubble_outline), label: l.tabAsk),
          NavigationDestination(icon: const Icon(Icons.insert_chart_outlined), label: l.tabReports),
        ],
      ),
    );
  }
}
