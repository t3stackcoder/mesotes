export type Theme = 'dark' | 'light';

/** Holds the visitor's choice. Without it, the theme is dark. */
export const THEME_COOKIE = 'theme';

export function isTheme(value: unknown): value is Theme {
	return value === 'dark' || value === 'light';
}
