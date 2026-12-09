import 'package:flutter/material.dart';

import '../l10n/app_localizations.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.g.dart';

class LoadingState extends StatelessWidget {
  const LoadingState({super.key});

  @override
  Widget build(BuildContext context) => Center(
        child: Semantics(
          label: AppLocalizations.of(context).loading,
          child: const CircularProgressIndicator(),
        ),
      );
}

class MessageState extends StatelessWidget {
  const MessageState({required this.icon, required this.title, this.body, this.action, this.danger = false, super.key});

  final IconData icon;
  final String title;
  final String? body;
  final Widget? action;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final colors = context.neko;
    final text = Theme.of(context).textTheme;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(NekoTokens.spaceXl),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 40, color: danger ? colors.danger : colors.textMuted),
            const SizedBox(height: NekoTokens.spaceMd),
            Text(title, style: text.titleMedium, textAlign: TextAlign.center),
            if (body != null) ...[
              const SizedBox(height: NekoTokens.spaceSm),
              Text(body!, style: text.bodyMedium?.copyWith(color: colors.textMuted), textAlign: TextAlign.center),
            ],
            if (action != null) ...[const SizedBox(height: NekoTokens.spaceLg), action!],
          ],
        ),
      ),
    );
  }
}

class ErrorState extends StatelessWidget {
  const ErrorState({required this.message, this.onRetry, super.key});

  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => MessageState(
        icon: Icons.error_outline,
        title: message,
        danger: true,
        action: onRetry == null
            ? null
            : OutlinedButton(onPressed: onRetry, child: Text(AppLocalizations.of(context).retry)),
      );
}
