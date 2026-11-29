import { error, redirect } from '@sveltejs/kit';
import { isTheme, THEME_COOKIE } from '#lib/theme.ts';
import type { RequestHandler } from './$types';

const ONE_YEAR = 60 * 60 * 24 * 365;

// Saves the theme chosen with the toggle in +layout.svelte. Without JavaScript
// the toggle's form posts here, so the visitor is sent back to where they were.
export const POST = (async ({ request, cookies, url }) => {
	const theme = (await request.formData()).get('theme');
	if (!isTheme(theme)) error(400, 'Unknown theme.');

	cookies.set(THEME_COOKIE, theme, { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' });

	const referer = request.headers.get('referer');
	const back = referer ? URL.parse(referer) : null;
	redirect(303, back?.origin === url.origin ? back.pathname + back.search : '/');
}) satisfies RequestHandler;
