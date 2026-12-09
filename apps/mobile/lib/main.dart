import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app.dart';
import 'config.dart';
import 'data/auth_repository.dart';
import 'data/report_repository.dart';
import 'data/session_repository.dart';
import 'data/speech.dart';
import 'l10n/app_localizations.dart';
import 'state/providers.dart';
import 'theme/app_theme.dart';
import 'widgets/states.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('tr_TR');
  final AppConfig config;
  try {
    config = AppConfig.fromEnvironment();
  } on ConfigException catch (e) {
    runApp(ConfigErrorApp(detail: e.message));
    return;
  }
  await Supabase.initialize(url: config.supabaseUrl, publishableKey: config.publishableKey);
  final client = Supabase.instance.client;
  runApp(
    ProviderScope(
      overrides: [
        authRepositoryProvider.overrideWithValue(SupabaseAuthRepository(client.auth)),
        sessionRepositoryProvider.overrideWithValue(SupabaseSessionRepository(client)),
        reportRepositoryProvider.overrideWithValue(SupabaseReportRepository(client)),
        speechInputProvider.overrideWithValue(DeviceSpeechInput()),
      ],
      child: const NekoApp(),
    ),
  );
}

/// Shown instead of the app when the build has no valid client config.
class ConfigErrorApp extends StatelessWidget {
  const ConfigErrorApp({required this.detail, super.key});

  final String detail;

  @override
  Widget build(BuildContext context) {
    final l = lookupAppLocalizations(const Locale('tr'));
    return MaterialApp(
      theme: buildTheme(Brightness.light),
      home: Scaffold(
        body: MessageState(icon: Icons.settings_outlined, title: l.configErrorTitle, body: '${l.configErrorBody}\n\n$detail', danger: true),
      ),
    );
  }
}
