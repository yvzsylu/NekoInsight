import 'package:flutter/material.dart';

import '../l10n/app_localizations.dart';
import '../widgets/states.dart';

/// Report view (filled in by T34).
class ReportScreen extends StatelessWidget {
  const ReportScreen({required this.reportId, super.key});

  final String reportId;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l.reportTitle)),
      body: MessageState(icon: Icons.insert_chart_outlined, title: l.reportsComingSoon),
    );
  }
}
