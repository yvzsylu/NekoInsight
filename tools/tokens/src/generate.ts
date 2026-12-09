/** Pure generators: design tokens → CSS custom properties and a Dart ThemeExtension. */

export interface Tokens {
  color: Record<string, { light: string; dark: string }>;
  radius: Record<string, number>;
  spacing: Record<string, number>;
  font: { sans: string; mono: string; size: Record<string, number> };
}

const HEX = /^#[0-9A-F]{6}$/i;

export function validate(tokens: Tokens): void {
  for (const [name, value] of Object.entries(tokens.color)) {
    if (!HEX.test(value.light) || !HEX.test(value.dark)) throw new Error(`color ${name}: expected #RRGGBB for light and dark`);
  }
  for (const group of ['radius', 'spacing'] as const) {
    for (const [name, value] of Object.entries(tokens[group])) {
      if (!Number.isFinite(value) || value < 0) throw new Error(`${group} ${name}: expected a non-negative number`);
    }
  }
}

const HEADER = 'Generated from design/tokens.json by tools/tokens. Do not edit by hand.';
// CSS names use the `--ni-` prefix so they never collide with Tailwind's or shadcn/ui's own variables.

export function toCss(tokens: Tokens): string {
  const colors = (mode: 'light' | 'dark') =>
    Object.entries(tokens.color).map(([name, v]) => `  --ni-${name}: ${v[mode].toUpperCase()};`).join('\n');
  const sizes = [
    ...Object.entries(tokens.radius).map(([n, v]) => `  --ni-radius-${n}: ${v === 999 ? '9999px' : `${v}px`};`),
    ...Object.entries(tokens.spacing).map(([n, v]) => `  --ni-space-${n}: ${v}px;`),
    ...Object.entries(tokens.font.size).map(([n, v]) => `  --ni-font-size-${n}: ${v / 16}rem;`),
    `  --ni-font-sans: '${tokens.font.sans}', ui-sans-serif, system-ui, sans-serif;`,
    `  --ni-font-mono: '${tokens.font.mono}', ui-monospace, monospace;`,
  ].join('\n');
  // Printing always uses the light palette, also when the screen is in dark mode.
  const print = `@media print {\n  .dark {\n${colors('light').replace(/^/gm, '  ')}\n  }\n}\n`;
  return `/* ${HEADER} */\n:root {\n${colors('light')}\n${sizes}\n}\n\n.dark {\n${colors('dark')}\n}\n\n${print}`;
}

const camel = (name: string) => name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const dartColor = (hex: string) => `Color(0xFF${hex.slice(1).toUpperCase()})`;

export function toDart(tokens: Tokens): string {
  const names = Object.keys(tokens.color).map(camel);
  const fields = names.map((n) => `  final Color ${n};`).join('\n');
  const ctorArgs = names.map((n) => `    required this.${n},`).join('\n');
  const instance = (mode: 'light' | 'dark') =>
    Object.entries(tokens.color).map(([n, v]) => `    ${camel(n)}: ${dartColor(v[mode])},`).join('\n');
  const copyParams = names.map((n) => `Color? ${n}`).join(', ');
  const copyBody = names.map((n) => `      ${n}: ${n} ?? this.${n},`).join('\n');
  const lerpBody = names.map((n) => `      ${n}: Color.lerp(${n}, other.${n}, t)!,`).join('\n');
  const doubles = (prefix: string, values: Record<string, number>) =>
    Object.entries(values).map(([n, v]) => `  static const double ${prefix}${n[0]!.toUpperCase()}${camel(n.slice(1))} = ${v.toFixed(1)};`).join('\n');
  return `// ${HEADER}
import 'package:flutter/material.dart';

/// Colours from the design tokens, for light and dark themes.
@immutable
class NekoColors extends ThemeExtension<NekoColors> {
  const NekoColors({
${ctorArgs}
  });

${fields}

  static const light = NekoColors(
${instance('light')}
  );

  static const dark = NekoColors(
${instance('dark')}
  );

  @override
  NekoColors copyWith({${copyParams}}) {
    return NekoColors(
${copyBody}
    );
  }

  @override
  NekoColors lerp(ThemeExtension<NekoColors>? other, double t) {
    if (other is! NekoColors) return this;
    return NekoColors(
${lerpBody}
    );
  }
}

/// Radius, spacing and type scale from the design tokens.
abstract final class NekoTokens {
${doubles('radius', tokens.radius)}
${doubles('space', tokens.spacing)}
${doubles('fontSize', tokens.font.size)}
  static const String fontSans = '${tokens.font.sans}';
  static const String fontMono = '${tokens.font.mono}';
}
`;
}
