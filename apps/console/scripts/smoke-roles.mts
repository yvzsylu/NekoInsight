/**
 * Signs in each demo user with real Supabase auth cookies and checks what the running
 * console (CONSOLE_URL, default http://localhost:3000) shows them: home redirect, sidebar
 * entries and the role guard. Usage: DEMO_PASSWORD=… node scripts/smoke-roles.mts
 */
import { createServerClient } from '@supabase/ssr';

const base = process.env.CONSOLE_URL ?? 'http://localhost:3000';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const password = process.env.DEMO_PASSWORD;
if (!url || !key || !password) throw new Error('NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and DEMO_PASSWORD are required');

const NAV_LABELS = { ask: 'Sor', reports: 'Raporlar', data: 'Veri', members: 'Üyeler', audit: 'Denetim' } as const;
type Area = keyof typeof NAV_LABELS;

const cases: Array<{ email: string; home: string; nav: Area[] }> = [
  { email: 'admin@demo.local', home: '/ask', nav: ['ask', 'reports', 'data', 'members', 'audit'] },
  { email: 'analyst@demo.local', home: '/ask', nav: ['ask', 'reports'] },
  { email: 'viewer@demo.local', home: '/reports', nav: ['reports'] },
  { email: 'foods@demo.local', home: '/ask', nav: ['ask', 'reports'] },
];

async function cookiesFor(email: string): Promise<string> {
  const jar = new Map<string, string>();
  const supabase = createServerClient(url!, key!, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  // A shared cloud demo can give the org owner its own password (DEMO_OWNER_PASSWORD).
  const ownerPassword = email === 'admin@demo.local' ? process.env.DEMO_OWNER_PASSWORD : undefined;
  const { error } = await supabase.auth.signInWithPassword({ email, password: ownerPassword || password! });
  if (error) throw new Error(`${email}: sign-in failed (${error.code})`);
  return [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
}

const get = (path: string, cookie = '') => fetch(base + path, { headers: { cookie }, redirect: 'manual' });
const failures: string[] = [];
const check = (ok: boolean, message: string) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures.push(message);
};

const anonymous = await get('/reports');
check(anonymous.status === 307 && anonymous.headers.get('location')?.endsWith('/login?next=%2Freports') === true,
  'signed-out visitor is sent to /login with next');
const login = await get('/login');
const csp = login.headers.get('content-security-policy') ?? '';
check(login.status === 200 && /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/.test(csp), 'login page has a nonce CSP');
check(login.headers.get('x-frame-options') === 'DENY' && !login.headers.has('x-powered-by'), 'security headers are set');

for (const c of cases) {
  const cookie = await cookiesFor(c.email);
  const home = await get('/', cookie);
  check(home.headers.get('location')?.endsWith(c.home) === true, `${c.email}: / leads to ${c.home}`);
  const page = await get(c.home, cookie);
  const html = await page.text();
  for (const area of Object.keys(NAV_LABELS) as Area[]) {
    const shown = html.includes(`href="/${area}"`);
    check(shown === c.nav.includes(area), `${c.email}: sidebar ${shown ? 'shows' : 'hides'} ${area}`);
  }
  for (const area of (Object.keys(NAV_LABELS) as Area[]).filter((a) => !c.nav.includes(a))) {
    const denied = await (await get(`/${area}`, cookie)).text();
    // Rendered text, not the serialized messages: the forbidden state is a <p> with this title.
    check(denied.includes('>Bu sayfayı görme yetkiniz yok.</p>'), `${c.email}: /${area} shows the forbidden state`);
  }
  const loginAgain = await get('/login', cookie);
  check(loginAgain.status === 307, `${c.email}: /login redirects a signed-in user`);
}

if (failures.length > 0) {
  console.error(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log('\nall role checks passed');
