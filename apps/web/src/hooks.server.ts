import type { Handle } from '@sveltejs/kit/hooks';
import {
	DEFAULT_HUE,
	DEFAULT_THEME,
	HUE_COOKIE,
	isHue,
	isTheme,
	THEME_COOKIE
} from '#lib/theme.ts';

// The theme and the hue are written into the server-rendered HTML, so the page
// never flashes the wrong ones while scripts load. The font is preloaded as
// well as the scripts: it is used only if it arrives in time for the first
// paint (see layout.css), and this is its head start.
export const handle: Handle = async ({ event, resolve }) => {
	const themeCookie = event.cookies.get(THEME_COOKIE);
	const hueCookie = event.cookies.get(HUE_COOKIE);
	const theme = isTheme(themeCookie) ? themeCookie : DEFAULT_THEME;
	const hue = isHue(hueCookie) ? hueCookie : DEFAULT_HUE;
	event.locals.theme = theme;
	event.locals.hue = hue;
	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%theme%', theme).replace('%hue%', hue),
		preload: ({ type }) => type === 'js' || type === 'css' || type === 'font'
	});

	// adapter-node compresses the files it builds but not the pages it renders,
	// and a page is the first thing every visitor waits for.
	if (!response.body || !response.headers.get('content-type')?.startsWith('text/html')) {
		return response;
	}
	const headers = new Headers(response.headers);
	headers.append('vary', 'Accept-Encoding');
	if (!/\bgzip\b/.test(event.request.headers.get('accept-encoding') ?? '')) {
		return new Response(response.body, { status: response.status, headers });
	}
	headers.set('content-encoding', 'gzip');
	headers.delete('content-length');
	return new Response(response.body.pipeThrough(new CompressionStream('gzip')), {
		status: response.status,
		headers
	});
};
