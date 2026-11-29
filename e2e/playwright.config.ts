import { defineConfig } from '@playwright/test';

// Runs against the Docker stack, which `pnpm test:e2e` at the repo root starts first.
// One worker, because stack.spec.ts stops Redis and restarts the API, which
// every other test is using.
export default defineConfig({
	workers: 1,
	use: { baseURL: 'http://localhost:3000' }
});
