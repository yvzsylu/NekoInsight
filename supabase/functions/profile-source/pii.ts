/** Local (non-AI) detection of personal or confidential columns, and format-preserving masking. */

const NAME_PATTERNS = [
  /phone|tel(efon)?|gsm|mobile|cep/,
  /e_?mail|e_?posta/,
  /tax|vergi|vkn|tckn|tc_?kimlik|national_?id|identity|ssn|passport|pasaport/,
  /iban|account_?no|hesap_?no|card|kart/,
  /(first|last|full|contact|customer|person|manager|owner)_?name|ad_?soyad|yetkili|isim/,
  /address|adres/,
  /birth|dogum/,
  /salary|maas|wage|unit_?cost|maliyet|margin|marj/,
  /password|sifre|secret|token/,
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IBAN_TR = /^TR\d{2}\s?(\d{4}\s?){5}\d{2}$/i;
const PHONE_CHARS = /^\+?[\d\s().-]+$/;

/** Phone numbers and national/tax ids have 10–13 digits; ISO dates (8 digits) do not qualify. */
function looksLikeNumberId(value: string): boolean {
  if (!PHONE_CHARS.test(value)) return false;
  const digits = value.replace(/\D/g, '').length;
  return digits >= 10 && digits <= 13;
}

function looksPersonal(value: string): boolean {
  return EMAIL.test(value) || IBAN_TR.test(value) || looksLikeNumberId(value);
}

export function looksSensitiveName(column: string): boolean {
  const name = column.toLowerCase();
  return NAME_PATTERNS.some((pattern) => pattern.test(name));
}

export function looksSensitiveValues(samples: string[]): boolean {
  const present = samples.filter((s) => s.trim() !== '');
  if (present.length === 0) return false;
  const hits = present.filter((s) => looksPersonal(s.trim())).length;
  return hits / present.length >= 0.6;
}

/** Keeps the shape of a value but none of its content: digits → 9, letters → x / X. */
export function maskValue(value: string): string {
  return value.replace(/\p{Nd}/gu, '9').replace(/\p{Lu}/gu, 'X').replace(/\p{Ll}/gu, 'x');
}
