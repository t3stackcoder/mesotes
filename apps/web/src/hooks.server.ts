import type { Handle } from '@sveltejs/kit/hooks';
import { isTheme, THEME_COOKIE } from '#lib/theme.ts';

// The theme is written into the server-rendered HTML, so the page never
// flashes the wrong one while scripts load. The Latin font is preloaded as
// well as the scripts and styles, so the first paint already uses it and no
// text shifts when it arrives.
export const handle: Handle = async ({ event, resolve }) => {
	const cookie = event.cookies.get(THEME_COOKIE);
	const theme = isTheme(cookie) ? cookie : 'dark';
	event.locals.theme = theme;
	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%theme%', theme),
		preload: ({ type, path }) =>
			type === 'js' || type === 'css' || (type === 'font' && path.includes('inter-latin-opsz'))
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
