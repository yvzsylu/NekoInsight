export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set (run through scripts/with-local-env.sh or make seed)`);
  }
  return value;
}

/** DEMO_PASSWORD for everyone, DEMO_OWNER_PASSWORD (optional) for the org owner. */
export function demoPasswords(): { demo: string; owner?: string } {
  const owner = process.env.DEMO_OWNER_PASSWORD;
  return owner ? { demo: requireEnv('DEMO_PASSWORD'), owner } : { demo: requireEnv('DEMO_PASSWORD') };
}
