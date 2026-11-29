import type { Handle } from '@sveltejs/kit/hooks';
import { isTheme, THEME_COOKIE } from '#lib/theme.ts';

// The theme is written into the server-rendered HTML, so the page never
// flashes the wrong one while scripts load. The Latin font is preloaded as
// well as the scripts and styles, so the first paint already uses it and no
// text shifts when it arrives.
export const handle: Handle = ({ event, resolve }) => {
	const cookie = event.cookies.get(THEME_COOKIE);
	const theme = isTheme(cookie) ? cookie : 'dark';
	event.locals.theme = theme;
	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%theme%', theme),
		preload: ({ type, path }) =>
			type === 'js' || type === 'css' || (type === 'font' && path.includes('inter-latin-opsz'))
	});
};
