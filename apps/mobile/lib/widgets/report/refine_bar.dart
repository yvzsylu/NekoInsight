import 'package:flutter/material.dart';

import '../../l10n/app_localizations.dart';
import '../../theme/tokens.g.dart';
import '../voice_button.dart';

/// Sticky input to change the whole report by text or voice.
class RefineBar extends StatelessWidget {
  const RefineBar({required this.controller, required this.focusNode, required this.busy, required this.onSubmit, super.key});

  final TextEditingController controller;
  final FocusNode focusNode;
  final bool busy;
  final ValueChanged<String> onSubmit;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Material(
      color: Theme.of(context).colorScheme.surface,
      elevation: 3,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(NekoTokens.spaceMd, NekoTokens.spaceSm, NekoTokens.spaceSm, NekoTokens.spaceSm),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  key: const Key('refine-input'),
                  controller: controller,
                  focusNode: focusNode,
                  enabled: !busy,
                  minLines: 1,
                  maxLines: 3,
                  maxLength: 1000,
                  textInputAction: TextInputAction.send,
                  onSubmitted: onSubmit,
                  decoration: InputDecoration(
                    hintText: l.refineHint,
                    counterText: '',
                    isDense: true,
                    suffixIcon: VoiceButton(controller: controller, enabled: !busy),
                  ),
                ),
              ),
              const SizedBox(width: NekoTokens.spaceXs),
              ListenableBuilder(
                listenable: controller,
                builder: (context, _) => IconButton.filled(
                  key: const Key('refine-send'),
                  tooltip: l.refineSend,
                  onPressed: busy || controller.text.trim().isEmpty ? null : () => onSubmit(controller.text),
                  icon: busy
                      ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2))
                      : const Icon(Icons.arrow_upward),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
