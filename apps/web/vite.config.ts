import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// Every stylesheet is written into the page itself, so the first paint
			// needs the document and nothing else.
			inlineStyleThreshold: Infinity
		})
	],
	// The components in src/lib/components/ui, each mounted on its own in Chromium (tests/ui).
	// With reduced motion, so what is tested is each one at rest.
	test: {
		include: ['tests/ui/**/*.test.ts'],
		browser: {
			enabled: true,
			headless: true,
			provider: playwright({ contextOptions: { reducedMotion: 'reduce' } }),
			instances: [{ browser: 'chromium' }]
		}
	}
});
