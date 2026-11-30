import { execFileSync } from 'node:child_process';

/** Runs `docker compose` against the stack the tests are using. */
export const compose = (...args: string[]) =>
	execFileSync('docker', ['compose', ...args], {
		cwd: new URL('..', import.meta.url),
		encoding: 'utf8'
	});
