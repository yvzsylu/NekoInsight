/// Build-time client configuration (`--dart-define` / `--dart-define-from-file`).
///
/// Only the API URL and the publishable key belong in the app. A secret key is
/// rejected so it can never ship in a build by accident.
class AppConfig {
  const AppConfig._(this.supabaseUrl, this.publishableKey);

  final String supabaseUrl;
  final String publishableKey;

  static AppConfig fromEnvironment() => parse(
        url: const String.fromEnvironment('SUPABASE_URL'),
        key: const String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY'),
      );

  static AppConfig parse({required String url, required String key}) {
    final uri = Uri.tryParse(url.trim());
    if (uri == null || !(uri.isScheme('http') || uri.isScheme('https')) || uri.host.isEmpty) {
      throw const ConfigException('SUPABASE_URL must be an http(s) URL');
    }
    final trimmed = key.trim();
    if (trimmed.startsWith('sb_secret_')) {
      throw const ConfigException('A secret key must never be given to the app');
    }
    if (!trimmed.startsWith('sb_publishable_')) {
      throw const ConfigException('SUPABASE_PUBLISHABLE_KEY must be a publishable key (sb_publishable_…)');
    }
    return AppConfig._(uri.toString().replaceFirst(RegExp(r'/+$'), ''), trimmed);
  }
}

class ConfigException implements Exception {
  const ConfigException(this.message);

  final String message;

  @override
  String toString() => 'ConfigException: $message';
}
