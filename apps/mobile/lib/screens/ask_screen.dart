import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../data/models.dart';
import '../data/report_repository.dart';
import '../data/run.dart';
import '../l10n/app_localizations.dart';
import '../router.dart';
import '../state/providers.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.g.dart';
import '../widgets/messages.dart';
import '../widgets/states.dart';
import '../widgets/step_timeline.dart';
import '../widgets/voice_button.dart';

class AskScreen extends ConsumerStatefulWidget {
  const AskScreen({required this.project, super.key});

  final Project project;

  @override
  ConsumerState<AskScreen> createState() => _AskScreenState();
}

class _AskScreenState extends ConsumerState<AskScreen> {
  final _question = TextEditingController();
  bool _submitting = false;
  bool _listening = false;
  String? _error;
  AgentResponse? _started;

  @override
  void dispose() {
    if (_listening) ref.read(speechInputProvider).stop();
    _question.dispose();
    super.dispose();
  }

  Future<void> _submit([String? text]) async {
    final question = (text ?? _question.text).trim();
    if (question.isEmpty || _submitting) return;
    if (_listening) {
      await ref.read(speechInputProvider).stop();
      _listening = false;
    }
    _question.text = question;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final started = await ref.read(reportRepositoryProvider).ask(projectId: widget.project.id, question: question);
      if (mounted) setState(() => _started = started);
    } on AgentException catch (e) {
      if (mounted) setState(() => _error = agentErrorMessage(AppLocalizations.of(context), e.code));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _reset() => setState(() {
        _started = null;
        _question.clear();
      });

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    if (!widget.project.role.atLeast(ProjectRole.analyst)) {
      return MessageState(icon: Icons.lock_outline, title: l.askViewerOnly, body: l.askViewerHint);
    }
    final started = _started;
    return ListView(
      padding: const EdgeInsets.all(NekoTokens.spaceLg),
      children: [
        Text(l.askTitle, style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: NekoTokens.spaceMd),
        if (started == null) ..._form(l) else _Progress(started: started, question: _question.text, onReset: _reset),
      ],
    );
  }

  List<Widget> _form(AppLocalizations l) {
    final colors = context.neko;
    final text = Theme.of(context).textTheme;
    final starters = ref.watch(starterQuestionsProvider(widget.project.id));
    return [
      TextField(
        key: const Key('ask-input'),
        controller: _question,
        enabled: !_submitting,
        minLines: 2,
        maxLines: 5,
        maxLength: 1000,
        textInputAction: TextInputAction.send,
        onSubmitted: (_) => _submit(),
        decoration: InputDecoration(
          hintText: _listening ? l.listening : l.askPlaceholder,
          counterText: '',
          suffixIcon: VoiceButton(
            key: const Key('ask-voice'),
            controller: _question,
            enabled: !_submitting,
            onListeningChanged: (v) => setState(() => _listening = v),
          ),
        ),
      ),
      if (_error != null) ...[
        const SizedBox(height: NekoTokens.spaceSm),
        Text(_error!, key: const Key('ask-error'), style: text.bodyMedium?.copyWith(color: colors.danger)),
      ],
      const SizedBox(height: NekoTokens.spaceMd),
      ListenableBuilder(
        listenable: _question,
        builder: (context, _) => FilledButton.icon(
          key: const Key('ask-submit'),
          onPressed: _submitting || _question.text.trim().isEmpty ? null : _submit,
          icon: _submitting
              ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2))
              : const Icon(Icons.auto_awesome),
          label: Text(l.askSubmit),
        ),
      ),
      const SizedBox(height: NekoTokens.spaceXl),
      Text(l.starterTitle, style: text.titleSmall),
      const SizedBox(height: NekoTokens.spaceSm),
      switch (starters) {
        AsyncValue(value: final list?) when list.isEmpty =>
          Text(l.starterEmpty, style: text.bodyMedium?.copyWith(color: colors.textMuted)),
        AsyncValue(value: final list?) => Wrap(
            spacing: NekoTokens.spaceSm,
            runSpacing: NekoTokens.spaceSm,
            children: [
              for (final q in list) ActionChip(label: Text(q), onPressed: _submitting ? null : () => _submit(q)),
            ],
          ),
        AsyncValue(hasError: true) => ErrorState(
            message: l.errorGeneric,
            onRetry: () => ref.invalidate(starterQuestionsProvider(widget.project.id)),
          ),
        _ => const Padding(padding: EdgeInsets.all(NekoTokens.spaceLg), child: LoadingState()),
      },
    ];
  }
}

class _Progress extends ConsumerWidget {
  const _Progress({required this.started, required this.question, required this.onReset});

  final AgentResponse started;
  final String question;
  final VoidCallback onReset;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final text = Theme.of(context).textTheme;
    final run = ref.watch(runProvider(started.runId));
    final latest = run.value;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('“$question”', style: text.bodyLarge?.copyWith(fontStyle: FontStyle.italic)),
        const SizedBox(height: NekoTokens.spaceMd),
        if (latest != null) StepTimeline(run: latest) else if (run.hasError) ErrorState(message: l.errorNetwork) else const LoadingState(),
        // The server's error text is English and technical; users get the Turkish message.
        if (latest?.status == RunStatus.failed) ...[
          const SizedBox(height: NekoTokens.spaceSm),
          Text('${l.runFailed} ${l.runFailedHint}', style: text.bodySmall?.copyWith(color: context.neko.danger)),
        ],
        const SizedBox(height: NekoTokens.spaceLg),
        if (latest?.status == RunStatus.succeeded || latest?.status == RunStatus.needsClarification)
          FilledButton(
            key: const Key('ask-open-report'),
            onPressed: () => context.push(Routes.report(started.reportId)),
            child: Text(latest?.status == RunStatus.succeeded ? l.openReport : l.answerClarification),
          ),
        const SizedBox(height: NekoTokens.spaceSm),
        OutlinedButton(key: const Key('ask-new'), onPressed: onReset, child: Text(l.newQuestion)),
      ],
    );
  }
}
