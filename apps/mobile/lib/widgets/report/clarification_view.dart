import 'package:flutter/material.dart';

import '../../data/report.dart';
import '../../l10n/app_localizations.dart';
import '../../theme/app_theme.dart';
import '../../theme/tokens.g.dart';

/// The agent's clarifying question with its options and a free answer.
class ClarificationView extends StatefulWidget {
  const ClarificationView({required this.clarification, required this.canAnswer, required this.busy, required this.onAnswer, super.key});

  final Clarification clarification;
  final bool canAnswer;
  final bool busy;
  final ValueChanged<String> onAnswer;

  @override
  State<ClarificationView> createState() => _ClarificationViewState();
}

class _ClarificationViewState extends State<ClarificationView> {
  final _answer = TextEditingController();

  @override
  void dispose() {
    _answer.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final colors = context.neko;
    final text = Theme.of(context).textTheme;
    return Card(
      color: colors.accentSubtle,
      child: Padding(
        padding: const EdgeInsets.all(NekoTokens.spaceLg),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Icon(Icons.help_outline, color: colors.accent),
                const SizedBox(width: NekoTokens.spaceSm),
                Expanded(child: Text(widget.clarification.question, style: text.titleSmall)),
              ],
            ),
            const SizedBox(height: NekoTokens.spaceMd),
            if (!widget.canAnswer)
              Text(l.clarifyViewerOnly, style: text.bodyMedium?.copyWith(color: colors.textMuted))
            else ...[
              Wrap(
                spacing: NekoTokens.spaceSm,
                runSpacing: NekoTokens.spaceSm,
                children: [
                  for (final option in widget.clarification.options)
                    ActionChip(label: Text(option), onPressed: widget.busy ? null : () => widget.onAnswer(option)),
                ],
              ),
              const SizedBox(height: NekoTokens.spaceMd),
              TextField(
                key: const Key('clarify-input'),
                controller: _answer,
                enabled: !widget.busy,
                decoration: InputDecoration(hintText: l.clarifyAnswerHint, isDense: true),
                onSubmitted: (v) => v.trim().isEmpty ? null : widget.onAnswer(v),
              ),
              const SizedBox(height: NekoTokens.spaceSm),
              ListenableBuilder(
                listenable: _answer,
                builder: (context, _) => FilledButton(
                  key: const Key('clarify-send'),
                  onPressed: widget.busy || _answer.text.trim().isEmpty ? null : () => widget.onAnswer(_answer.text),
                  child: Text(l.clarifySend),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
