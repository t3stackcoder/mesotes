/**
 * What a visitor can choose about the look of the site: a theme, and the hue its accent is drawn
 * in. Each choice is kept in a cookie, so the server writes it into the page and the page never
 * shows another one first (src/hooks.server.ts).
 */

/** In the order the switch shows them. `system` follows the visitor's device. */
export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

/**
 * Every colour family in Tailwind's palette, in its own order: round the colour wheel, then the
 * greys. Each has a `data-hue` rule in src/routes/layout.css.
 */
export const HUES = [
	'red',
	'orange',
	'amber',
	'yellow',
	'lime',
	'green',
	'emerald',
	'teal',
	'cyan',
	'sky',
	'blue',
	'indigo',
	'violet',
	'purple',
	'fuchsia',
	'pink',
	'rose',
	'slate',
	'gray',
	'zinc',
	'neutral',
	'stone',
	'mauve',
	'olive',
	'mist',
	'taupe'
] as const;
export type Hue = (typeof HUES)[number];

/** What the page is drawn in until the visitor chooses. */
export const DEFAULT_THEME: Theme = 'dark';
export const DEFAULT_HUE: Hue = 'sky';

export const THEME_COOKIE = 'theme';
export const HUE_COOKIE = 'hue';

export function isTheme(value: unknown): value is Theme {
	return THEMES.some((theme) => theme === value);
}

export function isHue(value: unknown): value is Hue {
	return HUES.some((hue) => hue === value);
}
