import { fail } from '@sveltejs/kit';
import { API_URL } from '$app/env/private';
import type { Actions } from './$types';

type Factorization = {
	factors: number[];
	source: 'compute' | 'database' | 'cache';
};

const UNAVAILABLE = 'The service is unavailable. Try again shortly.';

// The landing page's own proof: it asks the stack for the prime factors of a
// number, and reports where the answer came from and how long the stack took.
export const actions = {
	default: async ({ request, fetch }) => {
		const n = String((await request.formData()).get('n') ?? '').trim();
		if (!/^\d+$/.test(n)) {
			return fail(400, { n, error: 'Enter a whole number using digits only.' });
		}

		const asked = performance.now();
		let response: Response;
		try {
			response = await fetch(new URL(`/v1/factors/${n}`, API_URL));
		} catch (cause) {
			console.error('API request failed:', cause);
			return fail(502, { n, error: UNAVAILABLE });
		}
		if (response.status === 400) {
			const { error }: { error: string } = await response.json();
			return fail(400, { n, error });
		}
		if (!response.ok) {
			console.error(`API responded with ${response.status}`);
			return fail(502, { n, error: UNAVAILABLE });
		}

		const { factors, source }: Factorization = await response.json();
		return { n, factors, source, took: performance.now() - asked };
	}
} satisfies Actions;
