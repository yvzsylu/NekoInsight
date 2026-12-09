import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../l10n/app_localizations.dart';
import '../state/providers.dart';
import '../theme/app_theme.dart';

/// Microphone toggle that dictates Turkish into [controller].
class VoiceButton extends ConsumerStatefulWidget {
  const VoiceButton({required this.controller, this.enabled = true, this.onListeningChanged, super.key});

  final TextEditingController controller;
  final bool enabled;
  final ValueChanged<bool>? onListeningChanged;

  @override
  ConsumerState<VoiceButton> createState() => _VoiceButtonState();
}

class _VoiceButtonState extends ConsumerState<VoiceButton> {
  bool _listening = false;
  bool? _ready;

  void _set(bool listening) {
    if (!mounted || listening == _listening) return;
    setState(() => _listening = listening);
    widget.onListeningChanged?.call(listening);
  }

  void _unavailable() => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(AppLocalizations.of(context).voiceError)));

  Future<void> _toggle() async {
    final speech = ref.read(speechInputProvider);
    if (_listening) {
      await speech.stop();
      _set(false);
      return;
    }
    // Permission prompts appear on first use, not at app start.
    final ready = _ready ??= await speech.initialize();
    if (!mounted) return;
    if (!ready) return _unavailable();
    _set(true);
    try {
      await speech.start(
        onText: (text, _) {
          if (mounted) widget.controller.value = TextEditingValue(text: text, selection: TextSelection.collapsed(offset: text.length));
        },
        onDone: () => _set(false),
      );
    } catch (_) {
      _set(false);
      if (mounted) _unavailable();
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final colors = context.neko;
    return IconButton(
      tooltip: _listening ? l.voiceStop : l.voiceStart,
      onPressed: widget.enabled ? _toggle : null,
      icon: Icon(_listening ? Icons.stop_circle : Icons.mic_none, color: _listening ? colors.danger : colors.accent),
    );
  }
}
