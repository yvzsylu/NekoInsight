// Generated from design/tokens.json by tools/tokens. Do not edit by hand.
import 'package:flutter/material.dart';

/// Colours from the design tokens, for light and dark themes.
@immutable
class NekoColors extends ThemeExtension<NekoColors> {
  const NekoColors({
    required this.background,
    required this.surface,
    required this.surfaceMuted,
    required this.border,
    required this.text,
    required this.textMuted,
    required this.accent,
    required this.accentForeground,
    required this.accentSubtle,
    required this.success,
    required this.warning,
    required this.danger,
    required this.dangerForeground,
    required this.chart1,
    required this.chart2,
    required this.chart3,
    required this.chart4,
    required this.chart5,
    required this.chart6,
  });

  final Color background;
  final Color surface;
  final Color surfaceMuted;
  final Color border;
  final Color text;
  final Color textMuted;
  final Color accent;
  final Color accentForeground;
  final Color accentSubtle;
  final Color success;
  final Color warning;
  final Color danger;
  final Color dangerForeground;
  final Color chart1;
  final Color chart2;
  final Color chart3;
  final Color chart4;
  final Color chart5;
  final Color chart6;

  static const light = NekoColors(
    background: Color(0xFFFAFAF9),
    surface: Color(0xFFFFFFFF),
    surfaceMuted: Color(0xFFF5F5F4),
    border: Color(0xFFE7E5E4),
    text: Color(0xFF1C1917),
    textMuted: Color(0xFF78716C),
    accent: Color(0xFF6D4AFF),
    accentForeground: Color(0xFFFFFFFF),
    accentSubtle: Color(0xFFEFEBFF),
    success: Color(0xFF16A34A),
    warning: Color(0xFFD97706),
    danger: Color(0xFFDC2626),
    dangerForeground: Color(0xFFFFFFFF),
    chart1: Color(0xFF6D4AFF),
    chart2: Color(0xFF0EA5A4),
    chart3: Color(0xFFD97706),
    chart4: Color(0xFFDB2777),
    chart5: Color(0xFF2563EB),
    chart6: Color(0xFF65A30D),
  );

  static const dark = NekoColors(
    background: Color(0xFF0E0F12),
    surface: Color(0xFF16181D),
    surfaceMuted: Color(0xFF1C1F26),
    border: Color(0xFF262A33),
    text: Color(0xFFF2F3F5),
    textMuted: Color(0xFF9AA1AD),
    accent: Color(0xFF8B72FF),
    accentForeground: Color(0xFFFFFFFF),
    accentSubtle: Color(0xFF231D40),
    success: Color(0xFF22C55E),
    warning: Color(0xFFF59E0B),
    danger: Color(0xFFEF4444),
    dangerForeground: Color(0xFFFFFFFF),
    chart1: Color(0xFF8B72FF),
    chart2: Color(0xFF2DD4BF),
    chart3: Color(0xFFF59E0B),
    chart4: Color(0xFFF472B6),
    chart5: Color(0xFF60A5FA),
    chart6: Color(0xFFA3E635),
  );

  @override
  NekoColors copyWith({Color? background, Color? surface, Color? surfaceMuted, Color? border, Color? text, Color? textMuted, Color? accent, Color? accentForeground, Color? accentSubtle, Color? success, Color? warning, Color? danger, Color? dangerForeground, Color? chart1, Color? chart2, Color? chart3, Color? chart4, Color? chart5, Color? chart6}) {
    return NekoColors(
      background: background ?? this.background,
      surface: surface ?? this.surface,
      surfaceMuted: surfaceMuted ?? this.surfaceMuted,
      border: border ?? this.border,
      text: text ?? this.text,
      textMuted: textMuted ?? this.textMuted,
      accent: accent ?? this.accent,
      accentForeground: accentForeground ?? this.accentForeground,
      accentSubtle: accentSubtle ?? this.accentSubtle,
      success: success ?? this.success,
      warning: warning ?? this.warning,
      danger: danger ?? this.danger,
      dangerForeground: dangerForeground ?? this.dangerForeground,
      chart1: chart1 ?? this.chart1,
      chart2: chart2 ?? this.chart2,
      chart3: chart3 ?? this.chart3,
      chart4: chart4 ?? this.chart4,
      chart5: chart5 ?? this.chart5,
      chart6: chart6 ?? this.chart6,
    );
  }

  @override
  NekoColors lerp(ThemeExtension<NekoColors>? other, double t) {
    if (other is! NekoColors) return this;
    return NekoColors(
      background: Color.lerp(background, other.background, t)!,
      surface: Color.lerp(surface, other.surface, t)!,
      surfaceMuted: Color.lerp(surfaceMuted, other.surfaceMuted, t)!,
      border: Color.lerp(border, other.border, t)!,
      text: Color.lerp(text, other.text, t)!,
      textMuted: Color.lerp(textMuted, other.textMuted, t)!,
      accent: Color.lerp(accent, other.accent, t)!,
      accentForeground: Color.lerp(accentForeground, other.accentForeground, t)!,
      accentSubtle: Color.lerp(accentSubtle, other.accentSubtle, t)!,
      success: Color.lerp(success, other.success, t)!,
      warning: Color.lerp(warning, other.warning, t)!,
      danger: Color.lerp(danger, other.danger, t)!,
      dangerForeground: Color.lerp(dangerForeground, other.dangerForeground, t)!,
      chart1: Color.lerp(chart1, other.chart1, t)!,
      chart2: Color.lerp(chart2, other.chart2, t)!,
      chart3: Color.lerp(chart3, other.chart3, t)!,
      chart4: Color.lerp(chart4, other.chart4, t)!,
      chart5: Color.lerp(chart5, other.chart5, t)!,
      chart6: Color.lerp(chart6, other.chart6, t)!,
    );
  }
}

/// Radius, spacing and type scale from the design tokens.
abstract final class NekoTokens {
  static const double radiusCard = 12.0;
  static const double radiusInput = 10.0;
  static const double radiusChip = 999.0;
  static const double spaceXs = 4.0;
  static const double spaceSm = 8.0;
  static const double spaceMd = 12.0;
  static const double spaceLg = 16.0;
  static const double spaceXl = 24.0;
  static const double space2xl = 32.0;
  static const double space3xl = 48.0;
  static const double fontSizeXs = 12.0;
  static const double fontSizeSm = 14.0;
  static const double fontSizeMd = 16.0;
  static const double fontSizeLg = 18.0;
  static const double fontSizeXl = 22.0;
  static const double fontSize2xl = 28.0;
  static const double fontSize3xl = 36.0;
  static const String fontSans = 'Inter';
  static const String fontMono = 'JetBrains Mono';
}
