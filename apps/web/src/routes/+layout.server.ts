import type { LayoutServerLoad } from './$types';

export const load = (({ locals }) => ({ theme: locals.theme })) satisfies LayoutServerLoad;
