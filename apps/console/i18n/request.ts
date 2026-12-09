import { getRequestConfig } from 'next-intl/server';

/** One locale for now (Turkish); messages live in messages/<locale>.json so more can be added. */
export const LOCALE = 'tr';

export default getRequestConfig(async () => ({
  locale: LOCALE,
  timeZone: 'Europe/Istanbul',
  messages: (await import(`../messages/${LOCALE}.json`)).default,
}));
