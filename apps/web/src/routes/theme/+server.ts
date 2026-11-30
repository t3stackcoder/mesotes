import { error, redirect } from '@sveltejs/kit';
import { HUE_COOKIE, isHue, isTheme, THEME_COOKIE } from '#lib/theme.ts';
import type { RequestHandler } from './$types';

const ONE_YEAR = 60 * 60 * 24 * 365;

// Keeps a choice made with the theme switch or the accent picker in the header.
// Without JavaScript their forms post here, so the visitor is sent back to
// where they were.
export const POST = (async ({ request, cookies, url }) => {
	const fields = await request.formData();
	const theme = fields.get('theme');
	const hue = fields.get('hue');

	const kept = { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' } as const;
	if (isTheme(theme)) cookies.set(THEME_COOKIE, theme, kept);
	else if (isHue(hue)) cookies.set(HUE_COOKIE, hue, kept);
	else error(400, 'Unknown choice.');

	const referer = request.headers.get('referer');
	const back = referer ? URL.parse(referer) : null;
	redirect(303, back?.origin === url.origin ? back.pathname + back.search : '/');
}) satisfies RequestHandler;
