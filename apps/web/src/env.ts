import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	API_URL: {
		description: 'Base URL of the Go API.',
		schema: (value = 'http://localhost:8080') => new URL(value)
	}
});
