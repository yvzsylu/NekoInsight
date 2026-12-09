import 'package:flutter/material.dart';

import '../../data/format.dart';
import '../../theme/tokens.g.dart';

/// The model's analysis as plain text (paragraphs, bullets, bold); no markup is interpreted.
class NarrativeView extends StatelessWidget {
  const NarrativeView({required this.text, super.key});

  final String text;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme.bodyLarge?.copyWith(height: 1.5);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final part in parseNarrative(text))
          Padding(
            padding: const EdgeInsets.only(bottom: NekoTokens.spaceMd),
            child: switch (part) {
              NarrativeParagraph(:final spans) => Text.rich(_rich(spans, style)),
              NarrativeBullets(:final items) => Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    for (final item in items)
                      Padding(
                        padding: const EdgeInsets.only(bottom: NekoTokens.spaceXs),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [Text('•  ', style: style), Expanded(child: Text.rich(_rich(item, style)))],
                        ),
                      ),
                  ],
                ),
            },
          ),
      ],
    );
  }

  TextSpan _rich(List<(String, bool)> parts, TextStyle? style) => TextSpan(
        style: style,
        children: [for (final (t, bold) in parts) TextSpan(text: t, style: bold ? const TextStyle(fontWeight: FontWeight.w600) : null)],
      );
}
