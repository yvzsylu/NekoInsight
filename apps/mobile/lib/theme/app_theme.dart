import 'package:flutter/material.dart';

import 'tokens.g.dart';

/// Material theme built only from the generated design tokens.
ThemeData buildTheme(Brightness brightness) {
  final c = brightness == Brightness.dark ? NekoColors.dark : NekoColors.light;
  final scheme = ColorScheme(
    brightness: brightness,
    primary: c.accent,
    onPrimary: c.accentForeground,
    primaryContainer: c.accentSubtle,
    onPrimaryContainer: c.accent,
    secondary: c.accent,
    onSecondary: c.accentForeground,
    secondaryContainer: c.accentSubtle,
    onSecondaryContainer: c.text,
    error: c.danger,
    onError: c.dangerForeground,
    surface: c.surface,
    onSurface: c.text,
    onSurfaceVariant: c.textMuted,
    surfaceContainerLowest: c.background,
    surfaceContainerLow: c.surface,
    surfaceContainer: c.surface,
    surfaceContainerHigh: c.surfaceMuted,
    surfaceContainerHighest: c.surfaceMuted,
    outline: c.border,
    outlineVariant: c.border,
  );
  final inputRadius = BorderRadius.circular(NekoTokens.radiusInput);
  final buttonShape = RoundedRectangleBorder(borderRadius: inputRadius);
  return ThemeData(
    fontFamily: NekoTokens.fontSans,
    colorScheme: scheme,
    scaffoldBackgroundColor: c.background,
    extensions: [c],
    appBarTheme: AppBarTheme(backgroundColor: c.background, foregroundColor: c.text, elevation: 0, scrolledUnderElevation: 0),
    cardTheme: CardThemeData(
      color: c.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(NekoTokens.radiusCard),
        side: BorderSide(color: c.border),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: c.surface,
      border: OutlineInputBorder(borderRadius: inputRadius, borderSide: BorderSide(color: c.border)),
      enabledBorder: OutlineInputBorder(borderRadius: inputRadius, borderSide: BorderSide(color: c.border)),
      focusedBorder: OutlineInputBorder(borderRadius: inputRadius, borderSide: BorderSide(color: c.accent, width: 2)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48), shape: buttonShape),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48), shape: buttonShape),
    ),
    chipTheme: ChipThemeData(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(NekoTokens.radiusChip)),
      side: BorderSide(color: c.border),
    ),
    dividerTheme: DividerThemeData(color: c.border),
  );
}

extension NekoThemeContext on BuildContext {
  NekoColors get neko => Theme.of(this).extension<NekoColors>()!;
}
