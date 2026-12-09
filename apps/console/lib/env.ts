/** Public configuration. Only the API URL and the publishable key ever reach the browser. */
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} is not set (run scripts/console-env.sh or make up)`);
  return value;
}

export const publicEnv = {
  supabaseUrl: required('NEXT_PUBLIC_SUPABASE_URL', process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseKey: required('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
};

if (!publicEnv.supabaseKey.startsWith('sb_publishable_')) {
  throw new Error('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be a publishable key (sb_publishable_…)');
}
