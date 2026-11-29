import { defineConfig } from '@playwright/test';

// Runs against the Docker stack, which `pnpm test:e2e` at the repo root starts first.
export default defineConfig({
	use: { baseURL: 'http://localhost:3000' }
});
