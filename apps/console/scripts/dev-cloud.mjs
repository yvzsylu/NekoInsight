/**
 * Runs `next dev` against the shared Supabase Cloud demo project (.env.cloud: URL + publishable key).
 * Process env wins over Next's .env.local, so a local-stack .env.local does not interfere.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

process.loadEnvFile(new URL('../.env.cloud', import.meta.url));
const next = createRequire(import.meta.url).resolve('next/dist/bin/next');
const child = spawn(process.execPath, [next, 'dev', ...process.argv.slice(2)], { stdio: 'inherit', env: process.env });
child.on('exit', (code, signal) => (signal ? process.kill(process.pid, signal) : process.exit(code ?? 0)));
