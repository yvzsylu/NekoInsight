import 'package:flutter/material.dart';

import '../../data/report.dart';
import '../../l10n/app_localizations.dart';
import '../../theme/app_theme.dart';
import '../../theme/tokens.g.dart';
import 'chart_view.dart';
import 'kpi_card.dart';
import 'table_view.dart';

/// One report block with its loading, error and empty states.
class BlockCard extends StatelessWidget {
  const BlockCard({required this.block, required this.result, required this.loading, this.onRefine, super.key});

  final ReportBlock block;
  final BlockResult? result;

  /// True while a run that will produce this block is still going.
  final bool loading;
  final VoidCallback? onRefine;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final colors = context.neko;
    final text = Theme.of(context).textTheme;
    final r = result;
    final Widget body;
    if (r == null) {
      body = loading
          ? Row(children: [const SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2)), const SizedBox(width: 8), Text(l.blockLoading)])
          : Text(l.blockEmpty, style: text.bodyMedium?.copyWith(color: colors.textMuted));
    } else if (r.error != null) {
      body = Text(l.blockError, key: Key('block-error-${block.id}'), style: text.bodyMedium?.copyWith(color: colors.danger));
    } else if (r.rows.isEmpty) {
      body = Text(l.blockEmpty, key: Key('block-empty-${block.id}'), style: text.bodyMedium?.copyWith(color: colors.textMuted));
    } else {
      body = switch (block) {
        final KpiBlock b => KpiValue(block: b, result: r),
        final ChartBlock b => ChartView(block: b, result: r),
        final TableBlock b => TableView(block: b, result: r),
      };
    }
    return Card(
      key: Key('block-${block.id}'),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(NekoTokens.spaceLg, NekoTokens.spaceSm, NekoTokens.spaceXs, NekoTokens.spaceLg),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    block.title,
                    style: block is KpiBlock ? text.bodyMedium?.copyWith(color: colors.textMuted) : text.titleSmall,
                  ),
                ),
                if (onRefine != null)
                  IconButton(
                    key: Key('block-refine-${block.id}'),
                    tooltip: l.blockRefine,
                    visualDensity: VisualDensity.compact,
                    icon: const Icon(Icons.tune, size: 18),
                    onPressed: onRefine,
                  )
                else
                  const SizedBox(height: 40),
              ],
            ),
            Padding(padding: const EdgeInsets.only(right: NekoTokens.spaceMd), child: body),
          ],
        ),
      ),
    );
  }
}
