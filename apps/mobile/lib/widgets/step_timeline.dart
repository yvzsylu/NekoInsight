import 'package:flutter/material.dart';

import '../data/run.dart';
import '../l10n/app_localizations.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.g.dart';
import 'messages.dart';

/// Live progress of a report run: one row per step with its state and duration.
class StepTimeline extends StatelessWidget {
  const StepTimeline({required this.run, super.key});

  final ReportRun run;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final text = Theme.of(context).textTheme;
    final colors = context.neko;
    final items = buildTimeline(run.steps, run.status);
    final progress = timelineProgress(items);
    final title = switch (run.status) {
      RunStatus.succeeded => l.stepsTitleDone,
      RunStatus.failed => l.stepsTitleFailed,
      RunStatus.needsClarification => l.stepsTitleClarify,
      _ => l.stepsTitle,
    };
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(NekoTokens.spaceLg),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Expanded(child: Text(title, style: text.titleMedium)),
                Text(l.stepsProgress(progress.done, progress.total), style: text.bodySmall?.copyWith(color: colors.textMuted)),
              ],
            ),
            const SizedBox(height: NekoTokens.spaceSm),
            LinearProgressIndicator(
              value: progress.total == 0 ? null : progress.done / progress.total,
              borderRadius: BorderRadius.circular(NekoTokens.radiusChip),
              backgroundColor: colors.surfaceMuted,
            ),
            const SizedBox(height: NekoTokens.spaceMd),
            for (final item in items) _StepRow(item: item),
          ],
        ),
      ),
    );
  }
}

class _StepRow extends StatelessWidget {
  const _StepRow({required this.item});

  final TimelineItem item;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final colors = context.neko;
    final text = Theme.of(context).textTheme;
    final icon = switch (item.status) {
      StepStatus.running => SizedBox.square(
          dimension: 18,
          child: CircularProgressIndicator(strokeWidth: 2, color: colors.accent),
        ),
      StepStatus.done => Icon(Icons.check_circle, size: 20, color: colors.success),
      StepStatus.failed => Icon(Icons.cancel, size: 20, color: colors.danger),
      StepStatus.skipped => Icon(Icons.remove_circle_outline, size: 20, color: colors.textMuted),
      StepStatus.pending => Icon(Icons.radio_button_unchecked, size: 20, color: colors.border),
    };
    final trailing = switch (item.status) {
      StepStatus.done when item.durationMs != null => l.durationSeconds((item.durationMs! / 1000).toStringAsFixed(1)),
      StepStatus.pending => l.stepPending,
      StepStatus.skipped => l.stepSkipped,
      StepStatus.failed => l.stepFailed,
      _ => null,
    };
    final muted = item.status == StepStatus.pending || item.status == StepStatus.skipped;
    return Semantics(
      key: Key('step-${item.key.name}-${item.status.name}'),
      container: true,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: NekoTokens.spaceXs + 2),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(width: 24, child: Center(child: icon)),
            const SizedBox(width: NekoTokens.spaceMd),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    stepLabel(l, item.key),
                    style: text.bodyMedium?.copyWith(
                      color: muted ? colors.textMuted : colors.text,
                      fontWeight: item.status == StepStatus.running ? FontWeight.w600 : null,
                    ),
                  ),
                  if (item.detail != null && item.detail!.isNotEmpty)
                    Text(item.detail!, style: text.bodySmall?.copyWith(color: colors.textMuted)),
                ],
              ),
            ),
            if (trailing != null) Text(trailing, style: text.bodySmall?.copyWith(color: colors.textMuted)),
          ],
        ),
      ),
    );
  }
}
