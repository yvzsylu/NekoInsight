import 'package:flutter/material.dart';

import '../../data/format.dart';
import '../../data/report.dart';
import '../../l10n/app_localizations.dart';
import '../../theme/app_theme.dart';

class KpiValue extends StatelessWidget {
  const KpiValue({required this.block, required this.result, super.key});

  final KpiBlock block;
  final BlockResult result;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final colors = context.neko;
    final text = Theme.of(context).textTheme;
    final row = result.rows.isEmpty ? const <String, Object?>{} : result.rows.first;
    final value = toNumber(row[block.valueColumn]);
    final compare = block.compareColumn == null ? null : toNumber(row[block.compareColumn]);
    final change = value != null && compare != null ? percentChange(value, compare) : null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          value == null ? '–' : formatValue(value, block.format),
          key: Key('kpi-${block.id}'),
          style: text.headlineSmall?.copyWith(fontWeight: FontWeight.w600, fontFeatures: const [FontFeature.tabularFigures()]),
        ),
        if (change != null)
          Row(
            children: [
              Icon(change >= 0 ? Icons.arrow_upward : Icons.arrow_downward, size: 14, color: change >= 0 ? colors.success : colors.danger),
              const SizedBox(width: 2),
              Flexible(
                child: Text(
                  l.kpiChange(formatValue(change.abs(), ValueFormat.percent)),
                  style: text.bodySmall?.copyWith(color: change >= 0 ? colors.success : colors.danger),
                ),
              ),
            ],
          ),
      ],
    );
  }
}
