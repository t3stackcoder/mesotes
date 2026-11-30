import type { LayoutServerLoad } from './$types';

export const load = (({ locals }) => ({
	theme: locals.theme,
	hue: locals.hue
})) satisfies LayoutServerLoad;
