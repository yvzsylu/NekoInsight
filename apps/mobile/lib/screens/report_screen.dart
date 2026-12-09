import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/models.dart';
import '../data/pdf_share.dart';
import '../data/report.dart';
import '../data/report_pdf.dart';
import '../data/report_repository.dart';
import '../data/run.dart';
import '../l10n/app_localizations.dart';
import '../state/providers.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.g.dart';
import '../widgets/messages.dart';
import '../widgets/report/ai_details_sheet.dart';
import '../widgets/report/block_card.dart';
import '../widgets/report/clarification_view.dart';
import '../widgets/report/narrative_view.dart';
import '../widgets/report/refine_bar.dart';
import '../widgets/report/versions_sheet.dart';
import '../widgets/states.dart';
import '../widgets/step_timeline.dart';

class ReportScreen extends ConsumerStatefulWidget {
  const ReportScreen({required this.reportId, super.key});

  final String reportId;

  @override
  ConsumerState<ReportScreen> createState() => _ReportScreenState();
}

class _ReportScreenState extends ConsumerState<ReportScreen> {
  final _refine = TextEditingController();
  final _refineFocus = FocusNode();

  /// The version shown; null means the current one.
  int? _viewing;

  /// A run started from this screen (refine, revert, clarification) that is still going.
  String? _startedRunId;
  bool _busy = false;

  @override
  void dispose() {
    _refine.dispose();
    _refineFocus.dispose();
    super.dispose();
  }

  (String, int?) get _key => (widget.reportId, _viewing);

  Future<void> _act(Future<AgentResponse> Function(ReportRepository repo) action) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      final started = await action(ref.read(reportRepositoryProvider));
      if (!mounted) return;
      _refine.clear();
      FocusScope.of(context).unfocus();
      setState(() {
        _viewing = null;
        _startedRunId = started.runId;
      });
      // The new version is current now: show it (its run is followed live).
      ref
        ..invalidate(reportDetailProvider((widget.reportId, null)))
        ..invalidate(versionsProvider(widget.reportId));
    } on AgentException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(agentErrorMessage(AppLocalizations.of(context), e.code))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _rerun() async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    messenger.showSnackBar(SnackBar(content: Text(l.rerunning)));
    try {
      final status = await ref.read(reportRepositoryProvider).rerun(widget.reportId);
      ref.invalidate(reportDetailProvider((widget.reportId, null)));
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(status == RunStatus.succeeded ? l.rerunDone : l.runFailed)));
    } on AgentException catch (e) {
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(agentErrorMessage(l, e.code))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _sharePdf(ReportDetail detail) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      final fonts = await loadPdfFonts();
      final bytes = await buildReportPdf(detail, regular: fonts.regular, bold: fonts.bold);
      await ref.read(pdfShareProvider).share(bytes, pdfFileName(detail.spec!.title));
    } catch (_) {
      messenger.showSnackBar(SnackBar(content: Text(l.pdfError)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _submitRefine(String instruction) {
    if (instruction.trim().isEmpty) return;
    _act((repo) => repo.refine(widget.reportId, instruction));
  }

  Future<void> _refineBlock(ReportBlock block) async {
    final instruction = await showDialog<String>(context: context, builder: (_) => _BlockRefineDialog(title: block.title));
    if (instruction != null && instruction.trim().isNotEmpty) await _act((repo) => repo.refineBlock(widget.reportId, block.id, instruction));
  }

  Future<void> _revert(int version) async {
    final l = AppLocalizations.of(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(l.revertTitle(version)),
        content: Text(l.revertBody),
        actions: [
          TextButton(onPressed: () => Navigator.of(context).pop(false), child: Text(l.cancel)),
          FilledButton(key: const Key('revert-confirm'), onPressed: () => Navigator.of(context).pop(true), child: Text(l.confirm)),
        ],
      ),
    );
    if (ok ?? false) await _act((repo) => repo.revert(widget.reportId, version));
  }

  Future<void> _pickVersion(ReportDetail detail) async {
    final picked = await showVersions(context, reportId: widget.reportId, current: detail.report.currentVersion, viewing: detail.version);
    if (picked != null && mounted) setState(() => _viewing = picked == detail.report.currentVersion ? null : picked);
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final detail = ref.watch(reportDetailProvider(_key));
    return switch (detail) {
      AsyncValue(value: final d?) => _report(context, l, d),
      AsyncValue(hasValue: true) => Scaffold(appBar: AppBar(), body: MessageState(icon: Icons.search_off, title: l.reportNotFound)),
      AsyncValue(hasError: true) => Scaffold(
          appBar: AppBar(),
          body: ErrorState(message: l.reportLoadError, onRetry: () => ref.invalidate(reportDetailProvider(_key))),
        ),
      _ => Scaffold(appBar: AppBar(), body: const LoadingState()),
    };
  }

  Widget _report(BuildContext context, AppLocalizations l, ReportDetail d) {
    final colors = context.neko;
    final text = Theme.of(context).textTheme;
    final userId = ref.watch(userIdProvider).value ?? '';
    final project = ref.watch(currentProjectProvider);
    final canChange = canChangeReport(
      userId: userId,
      ownerId: d.report.ownerId,
      isProjectAdmin: project?.id == d.report.projectId && project?.role == ProjectRole.projectAdmin,
    );

    // Follow the active run of the current version live; reload when it ends.
    final activeId = d.isCurrent ? (_startedRunId ?? ((d.run?.status.isActive ?? false) ? d.run!.id : null)) : null;
    final live = activeId == null ? null : ref.watch(runProvider(activeId));
    if (activeId != null) {
      ref.listen(runProvider(activeId), (_, next) {
        if (next.value case final run? when !run.status.isActive) {
          ref
            ..invalidate(reportDetailProvider((widget.reportId, null)))
            ..invalidate(versionsProvider(widget.reportId));
          setState(() => _startedRunId = null);
        }
      });
    }
    final liveRun = live?.value;
    final run = liveRun ?? d.run;
    final running = run?.status.isActive ?? (activeId != null);
    final spec = d.spec;
    final status = run?.status;

    return Scaffold(
      appBar: AppBar(
        title: Text(spec?.title ?? d.report.title, maxLines: 2, overflow: TextOverflow.ellipsis),
        actions: [
          TextButton.icon(
            key: const Key('report-versions'),
            onPressed: () => _pickVersion(d),
            icon: const Icon(Icons.history, size: 18),
            label: Text(l.versionLabel(d.version)),
          ),
          if (spec != null && d.run != null && !running)
            IconButton(
              key: const Key('report-ai-details'),
              tooltip: l.aiDetails,
              icon: const Icon(Icons.auto_awesome_outlined),
              onPressed: () => showAiDetails(context, spec, d.run!),
            ),
          if (spec != null && !running)
            PopupMenuButton<String>(
              key: const Key('report-menu'),
              tooltip: l.moreActions,
              enabled: !_busy,
              onSelected: (value) => switch (value) {
                'rerun' => _rerun(),
                _ => _sharePdf(d),
              },
              itemBuilder: (_) => [
                if (d.isCurrent && status != RunStatus.needsClarification)
                  PopupMenuItem(value: 'rerun', child: ListTile(leading: const Icon(Icons.refresh), title: Text(l.rerun))),
                if (status == RunStatus.succeeded)
                  PopupMenuItem(value: 'pdf', child: ListTile(leading: const Icon(Icons.picture_as_pdf_outlined), title: Text(l.sharePdf))),
              ],
            ),
        ],
      ),
      bottomNavigationBar: canChange && d.isCurrent && !running && status != RunStatus.needsClarification
          ? RefineBar(controller: _refine, focusNode: _refineFocus, busy: _busy, onSubmit: _submitRefine)
          : null,
      body: RefreshIndicator(
        onRefresh: () => ref.refresh(reportDetailProvider(_key).future),
        child: ListView(
          padding: const EdgeInsets.all(NekoTokens.spaceLg),
          children: [
            if (!d.isCurrent)
              Card(
                key: const Key('old-version-banner'),
                color: colors.accentSubtle,
                child: Padding(
                  padding: const EdgeInsets.all(NekoTokens.spaceMd),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(l.viewingOldVersion(d.version, d.report.currentVersion), style: text.bodyMedium),
                      const SizedBox(height: NekoTokens.spaceSm),
                      Wrap(
                        spacing: NekoTokens.spaceSm,
                        children: [
                          OutlinedButton(onPressed: () => setState(() => _viewing = null), child: Text(l.backToCurrent)),
                          if (canChange)
                            FilledButton(key: const Key('revert'), onPressed: _busy ? null : () => _revert(d.version), child: Text(l.revertToThis)),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            if (spec != null) ...[
              Text(spec.question, style: text.bodyMedium?.copyWith(color: colors.textMuted)),
              const SizedBox(height: NekoTokens.spaceMd),
            ],
            if (running && run != null) ...[StepTimeline(run: run), const SizedBox(height: NekoTokens.spaceLg)],
            if (status == RunStatus.failed) ...[
              ErrorState(message: '${l.runFailed} ${l.runFailedHint}'),
              const SizedBox(height: NekoTokens.spaceLg),
            ],
            if (status == RunStatus.needsClarification && spec?.clarification != null) ...[
              ClarificationView(
                clarification: spec!.clarification!,
                canAnswer: canChange && d.isCurrent,
                busy: _busy,
                onAnswer: (answer) => _act((repo) => repo.answerClarification(widget.reportId, answer)),
              ),
              const SizedBox(height: NekoTokens.spaceLg),
            ],
            if (spec != null) ..._blocks(spec, run, running, canChange && d.isCurrent),
            if (spec != null && spec.assumptions.isNotEmpty) ...[
              const SizedBox(height: NekoTokens.spaceLg),
              Text(l.assumptionsTitle, style: text.titleSmall),
              for (final a in spec.assumptions)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                  leading: Icon(Icons.info_outline, size: 18, color: colors.textMuted),
                  title: Text(a),
                  trailing: canChange && d.isCurrent && !running
                      ? TextButton(
                          onPressed: () {
                            _refine.text = l.notRightPrefix(a);
                            _refine.selection = TextSelection.collapsed(offset: _refine.text.length);
                            _refineFocus.requestFocus();
                          },
                          child: Text(l.notRight),
                        )
                      : null,
                ),
            ],
            if (status == RunStatus.succeeded) ...[
              const SizedBox(height: NekoTokens.spaceLg),
              Text(l.analysisTitle, style: text.titleSmall),
              const SizedBox(height: NekoTokens.spaceSm),
              if (liveRun?.result?.narrative ?? d.narrative case final n?)
                NarrativeView(text: n)
              else
                Text(l.narrativeMissing, style: text.bodyMedium?.copyWith(color: colors.textMuted)),
            ],
            if (status == RunStatus.succeeded && canChange && d.isCurrent && d.suggestions.isNotEmpty) ...[
              const SizedBox(height: NekoTokens.spaceSm),
              Text(l.suggestionsTitle, style: text.titleSmall),
              const SizedBox(height: NekoTokens.spaceSm),
              Wrap(
                spacing: NekoTokens.spaceSm,
                runSpacing: NekoTokens.spaceSm,
                children: [
                  for (final s in d.suggestions) ActionChip(avatar: const Icon(Icons.auto_awesome, size: 16), label: Text(s), onPressed: _busy ? null : () => _submitRefine(s)),
                ],
              ),
            ],
            const SizedBox(height: NekoTokens.space2xl),
          ],
        ),
      ),
    );
  }

  List<Widget> _blocks(ReportSpec spec, ReportRun? run, bool running, bool canRefine) => [
        for (final block in spec.blocks)
          Padding(
            padding: const EdgeInsets.only(bottom: NekoTokens.spaceMd),
            child: BlockCard(
              block: block,
              result: run?.result?.resultFor(block.id),
              loading: running,
              onRefine: canRefine && !running ? () => _refineBlock(block) : null,
            ),
          ),
      ];
}

/// Asks for a block instruction; owns its controller so it outlives the closing animation.
class _BlockRefineDialog extends StatefulWidget {
  const _BlockRefineDialog({required this.title});

  final String title;

  @override
  State<_BlockRefineDialog> createState() => _BlockRefineDialogState();
}

class _BlockRefineDialogState extends State<_BlockRefineDialog> {
  final _controller = TextEditingController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return AlertDialog(
      title: Text(l.blockRefineTitle(widget.title)),
      content: TextField(
        key: const Key('block-refine-input'),
        controller: _controller,
        autofocus: true,
        maxLength: 1000,
        decoration: InputDecoration(hintText: l.blockRefineHint, counterText: ''),
        onSubmitted: (v) => Navigator.of(context).pop(v),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(), child: Text(l.cancel)),
        FilledButton(key: const Key('block-refine-send'), onPressed: () => Navigator.of(context).pop(_controller.text), child: Text(l.refineSend)),
      ],
    );
  }
}
