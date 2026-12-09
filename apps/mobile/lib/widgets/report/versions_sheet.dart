import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../l10n/app_localizations.dart';
import '../../state/providers.dart';
import '../../theme/app_theme.dart';
import '../../theme/tokens.g.dart';
import '../states.dart';

/// Version switcher with change summaries; returns the picked version.
Future<int?> showVersions(BuildContext context, {required String reportId, required int current, required int viewing}) =>
    showModalBottomSheet<int>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.6,
        maxChildSize: 0.95,
        builder: (context, scroll) => _Versions(reportId: reportId, current: current, viewing: viewing, scroll: scroll),
      ),
    );

class _Versions extends ConsumerWidget {
  const _Versions({required this.reportId, required this.current, required this.viewing, required this.scroll});

  final String reportId;
  final int current;
  final int viewing;
  final ScrollController scroll;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final text = Theme.of(context).textTheme;
    final colors = context.neko;
    final dates = DateFormat.yMMMd('tr_TR').add_Hm();
    final versions = ref.watch(versionsProvider(reportId));
    return switch (versions) {
      AsyncValue(value: final list?) => ListView(
          controller: scroll,
          padding: const EdgeInsets.fromLTRB(NekoTokens.spaceLg, 0, NekoTokens.spaceLg, NekoTokens.space2xl),
          children: [
            Text(l.versionsTitle, style: text.titleLarge),
            const SizedBox(height: NekoTokens.spaceSm),
            for (final v in list)
              ListTile(
                key: Key('version-${v.version}'),
                contentPadding: EdgeInsets.zero,
                selected: v.version == viewing,
                leading: CircleAvatar(
                  radius: 18,
                  backgroundColor: v.version == viewing ? colors.accent : colors.accentSubtle,
                  foregroundColor: v.version == viewing ? colors.accentForeground : colors.accent,
                  child: Text(l.versionLabel(v.version), style: text.labelMedium?.copyWith(color: v.version == viewing ? colors.accentForeground : colors.accent)),
                ),
                title: Text(v.changeSummary ?? v.instruction),
                subtitle: Text(
                  [
                    if (v.changeSummary != null && v.instruction.isNotEmpty) '“${v.instruction}”',
                    l.versionBy(v.createdBy ?? '–', dates.format(v.createdAt.toUtc().add(const Duration(hours: 3)))),
                  ].join('\n'),
                ),
                trailing: v.version == current ? Chip(label: Text(l.versionCurrent), visualDensity: VisualDensity.compact) : null,
                onTap: () => Navigator.of(context).pop(v.version),
              ),
          ],
        ),
      AsyncValue(hasError: true) => ErrorState(message: l.reportLoadError, onRetry: () => ref.invalidate(versionsProvider(reportId))),
      _ => const LoadingState(),
    };
  }
}
