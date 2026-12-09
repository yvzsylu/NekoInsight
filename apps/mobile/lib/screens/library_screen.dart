import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../data/library.dart';
import '../data/models.dart';
import '../data/run.dart';
import '../l10n/app_localizations.dart';
import '../router.dart';
import '../state/providers.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.g.dart';
import '../widgets/states.dart';

final _time = DateFormat.yMMMd('tr_TR').add_Hm();
String _local(DateTime t) => _time.format(t.toUtc().add(const Duration(hours: 3)));

/// Reports tab: the project's reports (search, filters) and the runs I triggered.
class LibraryScreen extends ConsumerStatefulWidget {
  const LibraryScreen({required this.project, super.key});

  final Project project;

  @override
  ConsumerState<LibraryScreen> createState() => _LibraryScreenState();
}

class _LibraryScreenState extends ConsumerState<LibraryScreen> {
  bool _history = false;
  String _query = '';
  LibraryFilter _filter = LibraryFilter.all;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final userId = ref.watch(userIdProvider).value ?? '';
    final analyst = widget.project.role.atLeast(ProjectRole.analyst);
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(NekoTokens.spaceLg, NekoTokens.spaceMd, NekoTokens.spaceLg, 0),
          child: SegmentedButton<bool>(
            segments: [
              ButtonSegment(value: false, label: Text(l.libraryTab), icon: const Icon(Icons.folder_outlined)),
              ButtonSegment(value: true, label: Text(l.historyTab), icon: const Icon(Icons.history)),
            ],
            selected: {_history},
            onSelectionChanged: (s) => setState(() => _history = s.first),
          ),
        ),
        Expanded(child: _history ? _historyList(l, userId) : _library(l, userId, analyst)),
      ],
    );
  }

  Widget _library(AppLocalizations l, String userId, bool analyst) {
    final reports = ref.watch(libraryProvider(widget.project.id));
    final filters = [LibraryFilter.all, LibraryFilter.saved, if (analyst) LibraryFilter.mine];
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(NekoTokens.spaceLg, NekoTokens.spaceMd, NekoTokens.spaceLg, NekoTokens.spaceSm),
          child: TextField(
            key: const Key('library-search'),
            decoration: InputDecoration(hintText: l.librarySearch, prefixIcon: const Icon(Icons.search), isDense: true),
            onChanged: (v) => setState(() => _query = v),
          ),
        ),
        SizedBox(
          height: 40,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: NekoTokens.spaceLg),
            children: [
              for (final f in filters)
                Padding(
                  padding: const EdgeInsets.only(right: NekoTokens.spaceSm),
                  child: ChoiceChip(
                    label: Text(switch (f) {
                      LibraryFilter.all => l.filterAll,
                      LibraryFilter.saved => l.filterSaved,
                      LibraryFilter.mine => l.filterMine,
                    }),
                    selected: _filter == f,
                    onSelected: (_) => setState(() => _filter = f),
                  ),
                ),
            ],
          ),
        ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: () => ref.refresh(libraryProvider(widget.project.id).future),
            child: switch (reports) {
              AsyncValue(value: final all?) when all.isEmpty => _scrollable(
                  MessageState(icon: Icons.insert_chart_outlined, title: l.libraryEmpty, body: analyst ? l.libraryEmptyAnalyst : l.libraryEmptyViewer),
                ),
              AsyncValue(value: final all?) => switch (filterLibrary(all, _query, _filter, userId)) {
                  final shown when shown.isEmpty => _scrollable(MessageState(icon: Icons.search_off, title: l.libraryNoMatch)),
                  final shown => ListView.separated(
                      padding: const EdgeInsets.all(NekoTokens.spaceLg),
                      itemCount: shown.length,
                      separatorBuilder: (_, _) => const SizedBox(height: NekoTokens.spaceSm),
                      itemBuilder: (context, i) => _ReportTile(report: shown[i], onReturn: () => ref.invalidate(libraryProvider(widget.project.id))),
                    ),
                },
              AsyncValue(hasError: true) => _scrollable(
                  ErrorState(message: l.reportLoadError, onRetry: () => ref.invalidate(libraryProvider(widget.project.id))),
                ),
              _ => const LoadingState(),
            },
          ),
        ),
      ],
    );
  }

  Widget _historyList(AppLocalizations l, String userId) {
    final key = (widget.project.id, userId);
    final runs = ref.watch(historyProvider(key));
    return RefreshIndicator(
      onRefresh: () => ref.refresh(historyProvider(key).future),
      child: switch (runs) {
        AsyncValue(value: final list?) when list.isEmpty => _scrollable(MessageState(icon: Icons.history, title: l.historyEmpty)),
        AsyncValue(value: final list?) => ListView.separated(
            padding: const EdgeInsets.all(NekoTokens.spaceLg),
            itemCount: list.length,
            separatorBuilder: (_, _) => const SizedBox(height: NekoTokens.spaceSm),
            itemBuilder: (context, i) {
              final run = list[i];
              return Card(
                child: ListTile(
                  key: Key('history-${run.runId}'),
                  leading: RunStatusIcon(status: run.status),
                  title: Text(run.reportTitle),
                  subtitle: Text([l.versionLabel(run.version), _local(run.at), if (run.scheduled) l.runScheduled].join(' · ')),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () async {
                    await context.push(Routes.report(run.reportId));
                    ref.invalidate(historyProvider(key));
                  },
                ),
              );
            },
          ),
        AsyncValue(hasError: true) => _scrollable(ErrorState(message: l.reportLoadError, onRetry: () => ref.invalidate(historyProvider(key)))),
        _ => const LoadingState(),
      },
    );
  }

  /// Keeps pull-to-refresh working on empty and error states.
  Widget _scrollable(Widget child) => LayoutBuilder(
        builder: (context, box) => ListView(
          children: [SizedBox(height: box.maxHeight, child: child)],
        ),
      );
}

class _ReportTile extends StatelessWidget {
  const _ReportTile({required this.report, required this.onReturn});

  final LibraryReport report;

  /// Called after the report page closes (it may have been refined or rerun).
  final VoidCallback onReturn;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final colors = context.neko;
    return Card(
      child: ListTile(
        key: Key('library-${report.id}'),
        leading: RunStatusIcon(status: report.lastRunStatus),
        title: Text(report.title),
        subtitle: Text(
          l.ownerAndTime(report.ownerName, report.lastRunAt == null ? l.neverRun : _local(report.lastRunAt!)),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (report.isSaved) Icon(Icons.bookmark, size: 18, color: colors.accent, semanticLabel: l.savedBadge),
            Text(l.versionLabel(report.currentVersion), style: Theme.of(context).textTheme.labelSmall?.copyWith(color: colors.textMuted)),
          ],
        ),
        onTap: () async {
          await context.push(Routes.report(report.id));
          onReturn();
        },
      ),
    );
  }
}

class RunStatusIcon extends StatelessWidget {
  const RunStatusIcon({required this.status, super.key});

  final RunStatus? status;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final c = context.neko;
    final (icon, color, label) = switch (status) {
      RunStatus.succeeded => (Icons.check_circle_outline, c.success, l.runSucceeded),
      RunStatus.failed => (Icons.error_outline, c.danger, l.runFailedShort),
      RunStatus.needsClarification => (Icons.help_outline, c.warning, l.runClarify),
      RunStatus.queued || RunStatus.running => (Icons.timelapse, c.accent, l.runRunning),
      null => (Icons.radio_button_unchecked, c.textMuted, l.neverRun),
    };
    return Icon(icon, color: color, semanticLabel: label);
  }
}
