import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';

import '../../data/format.dart';
import '../../data/report.dart';
import '../../theme/app_theme.dart';
import '../../theme/tokens.g.dart';

/// Series colours come from the design tokens (chart-1 … chart-6).
List<Color> chartPalette(NekoColors c) => [c.chart1, c.chart2, c.chart3, c.chart4, c.chart5, c.chart6];

class ChartView extends StatelessWidget {
  const ChartView({required this.block, required this.result, super.key});

  final ChartBlock block;
  final BlockResult result;

  @override
  Widget build(BuildContext context) {
    final data = toChartData(block, result);
    final palette = chartPalette(context.neko);
    Color color(int i) => palette[i % palette.length];
    Widget chart(double width) => switch (block.chart) {
          ChartKind.pie => _pie(context, data, color),
          ChartKind.bar || ChartKind.stackedBar => _bars(context, data, color, width),
          ChartKind.line || ChartKind.area => _lines(context, data, color, width),
        };
    final legend = block.chart == ChartKind.pie ? data.labels : data.series;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(height: 220, child: LayoutBuilder(builder: (context, box) => chart(box.maxWidth))),
        if (legend.length > 1) ...[
          const SizedBox(height: NekoTokens.spaceSm),
          Wrap(
            spacing: NekoTokens.spaceMd,
            runSpacing: NekoTokens.spaceXs,
            children: [
              for (final (i, name) in legend.indexed)
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(width: 10, height: 10, decoration: BoxDecoration(color: color(i), shape: BoxShape.circle)),
                    const SizedBox(width: NekoTokens.spaceXs),
                    Text(name, style: Theme.of(context).textTheme.bodySmall),
                  ],
                ),
            ],
          ),
        ],
      ],
    );
  }

  FlTitlesData _titles(BuildContext context, ChartData data, double width) {
    final style = Theme.of(context).textTheme.labelSmall?.copyWith(color: context.neko.textMuted);
    // About 64 px per x label keeps them from overlapping.
    final fit = math.max(1, (width - 44) ~/ 64);
    final step = math.max(1, (data.labels.length / fit).ceil());
    return FlTitlesData(
      topTitles: const AxisTitles(),
      rightTitles: const AxisTitles(),
      leftTitles: AxisTitles(
        sideTitles: SideTitles(
          showTitles: true,
          reservedSize: 44,
          getTitlesWidget: (value, meta) => SideTitleWidget(meta: meta, child: Text(formatCompact(value), style: style)),
        ),
      ),
      bottomTitles: AxisTitles(
        sideTitles: SideTitles(
          showTitles: true,
          reservedSize: 28,
          interval: 1,
          getTitlesWidget: (value, meta) {
            final i = value.round();
            if (i < 0 || i >= data.labels.length || i % step != 0 || (value - i).abs() > 0.01) return const SizedBox.shrink();
            final label = data.labels[i];
            return SideTitleWidget(meta: meta, child: Text(label.length > 8 ? '${label.substring(0, 7)}…' : label, style: style));
          },
        ),
      ),
    );
  }

  FlGridData _grid(BuildContext context) => FlGridData(
        drawVerticalLine: false,
        getDrawingHorizontalLine: (_) => FlLine(color: context.neko.border, strokeWidth: 1),
      );

  Widget _lines(BuildContext context, ChartData data, Color Function(int) color, double width) => LineChart(
        LineChartData(
          gridData: _grid(context),
          borderData: FlBorderData(show: false),
          titlesData: _titles(context, data, width),
          lineBarsData: [
            for (final (s, values) in data.values.indexed)
              LineChartBarData(
                spots: [for (final (i, v) in values.indexed) v == null ? FlSpot.nullSpot : FlSpot(i.toDouble(), v)],
                color: color(s),
                barWidth: 2.5,
                dotData: FlDotData(show: data.labels.length <= 12),
                belowBarData: BarAreaData(show: block.chart == ChartKind.area, color: color(s).withValues(alpha: 0.18)),
              ),
          ],
        ),
      );

  Widget _bars(BuildContext context, ChartData data, Color Function(int) color, double width) {
    final stacked = block.chart == ChartKind.stackedBar;
    final groups = <BarChartGroupData>[];
    for (var i = 0; i < data.labels.length; i++) {
      if (stacked) {
        var from = 0.0;
        final items = <BarChartRodStackItem>[];
        for (var s = 0; s < data.series.length; s++) {
          final v = data.values[s][i] ?? 0;
          items.add(BarChartRodStackItem(from, from + v, color(s)));
          from += v;
        }
        groups.add(BarChartGroupData(x: i, barRods: [BarChartRodData(toY: from, rodStackItems: items, width: 16, borderRadius: BorderRadius.zero)]));
      } else {
        groups.add(BarChartGroupData(
          x: i,
          barsSpace: 2,
          barRods: [
            for (var s = 0; s < data.series.length; s++)
              BarChartRodData(
                toY: data.values[s][i] ?? 0,
                color: color(s),
                width: math.max(4, 18 / data.series.length),
                borderRadius: const BorderRadius.vertical(top: Radius.circular(3)),
              ),
          ],
        ));
      }
    }
    return BarChart(
      BarChartData(
        gridData: _grid(context),
        borderData: FlBorderData(show: false),
        titlesData: _titles(context, data, width),
        barGroups: groups,
      ),
    );
  }

  Widget _pie(BuildContext context, ChartData data, Color Function(int) color) {
    final values = data.values.first;
    final total = values.fold<double>(0, (sum, v) => sum + (v ?? 0));
    return PieChart(
      PieChartData(
        sectionsSpace: 2,
        centerSpaceRadius: 42,
        sections: [
          for (final (i, v) in values.indexed)
            if ((v ?? 0) > 0)
              PieChartSectionData(
                value: v,
                color: color(i),
                radius: 54,
                title: total == 0 ? '' : formatValue(v! / total * 100, ValueFormat.percent),
                titleStyle: Theme.of(context).textTheme.labelSmall?.copyWith(color: context.neko.accentForeground),
              ),
        ],
      ),
    );
  }
}
