export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set (run through scripts/with-local-env.sh or make seed)`);
  }
  return value;
}
