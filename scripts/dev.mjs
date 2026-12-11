// Runs the API and the web app together without extra dependencies.
import { spawn } from 'node:child_process';

const processes = ['server', 'client'].map((workspace) =>
  spawn(`npm run dev -w ${workspace}`, {
    stdio: 'inherit',
    shell: true,
    // Rate limits only get in the way of local development.
    env: { ...process.env, RATE_LIMIT_DISABLED: process.env.RATE_LIMIT_DISABLED ?? 'true' },
  }),
);

const stop = (code = 0) => {
  for (const child of processes) child.kill();
  process.exit(code);
};

for (const child of processes) child.on('exit', (code) => stop(code ?? 0));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
