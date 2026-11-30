// Checks the colour tokens in src/routes/layout.css against WCAG 2.2, in both themes.
// Text pairs must reach 7:1 (AAA, SC 1.4.6), which also meets AA (4.5:1, SC 1.4.3).
// Non-text pairs (component boundaries) must reach 3:1 (SC 1.4.11). Every token
// has to appear in at least one pair.
//
// Tailwind's palette reaches past sRGB into Display P3. A P3 screen shows such
// a colour as written and an sRGB screen clips it, so every token has to be
// inside P3, and every pair has to pass both as written and as clipped.
import { readFileSync } from 'node:fs';
import Color from 'colorjs.io';
import { HUES } from '../src/lib/theme.ts';

const TEXT = 7;
const NON_TEXT = 3;

const pairs: [foreground: string, background: string, minimum: number][] = [
	['ink', 'canvas', TEXT],
	['ink', 'surface', TEXT],
	['ink-muted', 'canvas', TEXT],
	['ink-muted', 'surface', TEXT],
	['border', 'canvas', NON_TEXT],
	['border', 'surface', NON_TEXT],
	// A visitor can choose any hue as the accent. It is then text on the page,
	// a fill under text, and the focus ring, which needs 3:1 (SC 2.4.13) and
	// so is covered by the first two.
	...HUES.flatMap((hue): typeof pairs => [
		[hue, 'canvas', TEXT],
		[hue, 'surface', TEXT],
		['on-accent', hue, TEXT],
		['on-accent', `${hue}-strong`, TEXT]
	])
];

const css = readFileSync(new URL('../src/routes/layout.css', import.meta.url), 'utf8');
const tokens = css.match(/@theme\s*\{([^}]*)\}/)?.[1];
if (tokens === undefined) throw new Error('layout.css has no @theme block');

// A token is one colour, or `light-dark(light, dark)`. One that only points at
// another (`var(--color-sky)`) has no colour of its own to check.
const themes = { light: new Map<string, Color>(), dark: new Map<string, Color>() };
for (const [, name, value] of tokens.matchAll(/--color-([a-z-]+):\s*([^;]+);/g)) {
	if (value.startsWith('var(')) continue;
	const [, light, dark] = value.match(/^light-dark\(\s*(.+?\))\s*,\s*(.+?\))\s*\)$/s) ?? [];
	themes.light.set(name, new Color(light ?? value));
	themes.dark.set(name, new Color(dark ?? value));
}

/** The colour as an sRGB screen shows it. */
const clipped = (color: Color) => color.to('srgb').toGamut({ method: 'clip' });

const failures: string[] = [];
const paired = new Set(pairs.flatMap(([foreground, background]) => [foreground, background]));

for (const name of themes.dark.keys()) {
	if (!paired.has(name)) failures.push(`${name} is not in any contrast pair`);
}

for (const [theme, colours] of Object.entries(themes)) {
	for (const [name, colour] of colours) {
		if (!colour.inGamut('p3')) failures.push(`${theme}: ${name} is outside the Display P3 gamut`);
	}

	for (const [foreground, background, minimum] of pairs) {
		const fg = colours.get(foreground);
		const bg = colours.get(background);
		if (!fg || !bg) {
			failures.push(`${theme}: ${foreground} on ${background} uses a token that does not exist`);
			continue;
		}
		const ratio = Math.min(
			fg.contrast(bg, 'WCAG21'),
			clipped(fg).contrast(clipped(bg), 'WCAG21')
		);
		const result = `${theme}: ${foreground} on ${background}: ${ratio.toFixed(2)}:1 (needs ${minimum}:1)`;
		if (ratio < minimum) failures.push(result);
		else console.log(`pass  ${result}`);
	}
}

for (const failure of failures) console.error(`FAIL  ${failure}`);
if (failures.length > 0) process.exitCode = 1;
