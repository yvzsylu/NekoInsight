import 'package:flutter/material.dart';

import '../../data/format.dart';
import '../../data/report.dart';
import '../../l10n/app_localizations.dart';
import '../../theme/app_theme.dart';

const maxTableRows = 50;

class TableView extends StatelessWidget {
  const TableView({required this.block, required this.result, super.key});

  final TableBlock block;
  final BlockResult result;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final names = result.columns.map((c) => c.name).toList();
    // Planned columns only (when the planner named them), in planned order.
    final columns = block.columns?.where(names.contains).toList() ?? names;
    final shown = result.rows.take(maxTableRows).toList();
    final total = result.truncated ? '${result.rowCount}+' : '${result.rowCount}';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: DataTable(
            headingRowHeight: 36,
            dataRowMinHeight: 32,
            dataRowMaxHeight: 40,
            horizontalMargin: 8,
            columnSpacing: 20,
            columns: [
              for (final c in columns) DataColumn(label: Text(c), numeric: isNumericType(result.typeOf(c))),
            ],
            rows: [
              for (final row in shown)
                DataRow(cells: [for (final c in columns) DataCell(Text(formatCell(row[c], result.typeOf(c))))]),
            ],
          ),
        ),
        if (result.truncated || result.rowCount > shown.length)
          Text(
            l.tableTruncated(shown.length, total),
            style: Theme.of(context).textTheme.bodySmall?.copyWith(color: context.neko.textMuted),
          ),
      ],
    );
  }
}
