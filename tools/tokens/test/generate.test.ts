import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { toCss, toDart, type Tokens, validate } from '../src/generate.ts';

const tokens = JSON.parse(readFileSync(new URL('../../../design/tokens.json', import.meta.url), 'utf8')) as Tokens;

test('design/tokens.json is valid and has the PROJECT.md palette', () => {
  validate(tokens);
  assert.equal(tokens.color.accent?.light, '#6D4AFF');
  assert.equal(tokens.color.background?.dark, '#0E0F12');
});

test('css has light and dark variables', () => {
  const css = toCss(tokens);
  assert.match(css, /:root \{[^}]*--ni-accent: #6D4AFF;/);
  assert.match(css, /\.dark \{[^}]*--ni-accent: #8B72FF;/);
  assert.match(css, /--ni-radius-chip: 9999px;/);
});

test('print always uses the light palette', () => {
  const css = toCss(tokens);
  assert.match(css, /@media print \{\s*\.dark \{[^}]*--ni-accent: #6D4AFF;/);
});

test('dart theme extension has every colour in both themes', () => {
  const dart = toDart(tokens);
  assert.match(dart, /class NekoColors extends ThemeExtension<NekoColors>/);
  assert.match(dart, /textMuted: Color\(0xFF78716C\)/);
  assert.match(dart, /static const double radiusCard = 12\.0;/);
  assert.equal((dart.match(/accentSubtle:/g) ?? []).length, 2 + 2); // light, dark, copyWith, lerp
});

test('invalid colours are rejected', () => {
  assert.throws(() => validate({ ...tokens, color: { x: { light: 'red', dark: '#000000' } } }), /color x/);
});
