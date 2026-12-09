# NekoInsight mobile

Flutter app (iOS and Android) for analysts and viewers: sign in, pick a project, ask, read and refine reports.

```bash
make up              # local stack; also writes config/local*.json (URL + publishable key only)
make mobile          # iOS Simulator
make mobile-android  # Android emulator (host 10.0.2.2)
make test-mobile     # flutter analyze + flutter test
```

Configuration comes only from `--dart-define-from-file` (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`). The app refuses to start with a secret key. UI text lives in `lib/l10n/app_tr.arb`; the theme is generated from `design/tokens.json` (`lib/theme/tokens.g.dart`).
