import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';

import '../../data/format.dart';
import '../../data/report.dart';
import '../../data/run.dart';
import '../../l10n/app_localizations.dart';
import '../../theme/app_theme.dart';
import '../../theme/tokens.g.dart';

/// "What the AI did": per block the SQL, rows, duration and repairs, plus run totals.
Future<void> showAiDetails(BuildContext context, ReportSpec spec, ReportRun run) => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.75,
        maxChildSize: 0.95,
        builder: (context, scroll) => _AiDetails(spec: spec, run: run, scroll: scroll),
      ),
    );

class _AiDetails extends StatelessWidget {
  const _AiDetails({required this.spec, required this.run, required this.scroll});

  final ReportSpec spec;
  final ReportRun run;
  final ScrollController scroll;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final text = Theme.of(context).textTheme;
    final colors = context.neko;
    final numbers = NumberFormat.decimalPattern('tr_TR');
    return ListView(
      controller: scroll,
      padding: const EdgeInsets.fromLTRB(NekoTokens.spaceLg, 0, NekoTokens.spaceLg, NekoTokens.space2xl),
      children: [
        Text(l.aiDetails, style: text.titleLarge),
        const SizedBox(height: NekoTokens.spaceXs),
        Text(
          l.aiDetailsRun(
            formatDuration(run.durationMs ?? 0),
            numbers.format(run.rowsRead ?? 0),
            numbers.format(run.llmTokens ?? 0),
          ),
          style: text.bodySmall?.copyWith(color: colors.textMuted),
        ),
        for (final block in spec.blocks) ...[
          const Divider(height: NekoTokens.space2xl),
          Text(block.title, style: text.titleSmall),
          if (run.result?.resultFor(block.id) case final r?) ...[
            Text(
              l.aiDetailsBlock(numbers.format(r.rowCount), formatDuration(r.durationMs)),
              style: text.bodySmall?.copyWith(color: colors.textMuted),
            ),
            const SizedBox(height: NekoTokens.spaceSm),
            SqlBox(sql: r.sql.isEmpty ? block.sql : r.sql),
            if (r.error != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(r.error!, style: text.bodySmall?.copyWith(color: colors.danger))),
            if (r.repairs.isNotEmpty) ...[
              const SizedBox(height: NekoTokens.spaceSm),
              Text(l.repairsTitle, style: text.labelLarge),
              for (final repair in r.repairs) ...[
                Text(repair.error, style: text.bodySmall?.copyWith(color: colors.danger)),
                SqlBox(sql: repair.sql),
              ],
            ],
          ] else
            SqlBox(sql: block.sql),
        ],
      ],
    );
  }
}

class SqlBox extends StatelessWidget {
  const SqlBox({required this.sql, super.key});

  final String sql;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final colors = context.neko;
    return Container(
      decoration: BoxDecoration(
        color: colors.surfaceMuted,
        borderRadius: BorderRadius.circular(NekoTokens.radiusInput),
        border: Border.all(color: colors.border),
      ),
      padding: const EdgeInsets.fromLTRB(NekoTokens.spaceMd, NekoTokens.spaceXs, 0, NekoTokens.spaceMd),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Padding(
              padding: const EdgeInsets.only(top: NekoTokens.spaceSm),
              child: SelectableText(sql, style: TextStyle(fontFamily: NekoTokens.fontMono, fontFamilyFallback: const ['Menlo', 'monospace'], fontSize: 12, color: colors.text)),
            ),
          ),
          IconButton(
            tooltip: l.copySql,
            icon: const Icon(Icons.copy, size: 16),
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: sql));
              if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.copied)));
            },
          ),
        ],
      ),
    );
  }
}
