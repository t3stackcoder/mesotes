// Checks the colour tokens in src/routes/layout.css against WCAG 2.2, in both themes.
// Text pairs must reach 7:1 (AAA, SC 1.4.6), which also meets AA (4.5:1, SC 1.4.3).
// Non-text pairs (component boundaries and focus indicators) must reach 3:1
// (SC 1.4.11 and 2.4.13), and so must the scene colours, which only ever draw
// graphics. Every token has to appear in at least one pair, and the light theme
// has to override every token of the dark one.
//
// Tailwind's palette reaches past sRGB into Display P3. A P3 screen shows such
// a colour as written and an sRGB screen clips it, so every token has to be
// inside P3, and every pair has to pass both as written and as clipped.
import { readFileSync } from 'node:fs';
import Color from 'colorjs.io';

const TEXT = 7;
const NON_TEXT = 3;

const pairs: [foreground: string, background: string, minimum: number][] = [
	['ink', 'canvas', TEXT],
	['ink', 'surface', TEXT],
	['ink-muted', 'canvas', TEXT],
	['ink-muted', 'surface', TEXT],
	['accent', 'canvas', TEXT],
	['accent', 'surface', TEXT],
	['on-accent', 'accent', TEXT],
	['on-accent', 'accent-strong', TEXT],
	['border', 'canvas', NON_TEXT],
	['border', 'surface', NON_TEXT],
	['focus', 'canvas', NON_TEXT],
	['focus', 'surface', NON_TEXT],
	['emerald', 'canvas', NON_TEXT],
	['emerald', 'surface', NON_TEXT],
	['teal', 'canvas', NON_TEXT],
	['teal', 'surface', NON_TEXT],
	['violet', 'canvas', NON_TEXT],
	['violet', 'surface', NON_TEXT],
	['rose', 'canvas', NON_TEXT],
	['rose', 'surface', NON_TEXT],
	['fuchsia', 'canvas', NON_TEXT],
	['fuchsia', 'surface', NON_TEXT]
];

const css = readFileSync(new URL('../src/routes/layout.css', import.meta.url), 'utf8');

function tokensIn(block: RegExp): Map<string, Color> {
	const body = css.match(block)?.[1];
	if (body === undefined) throw new Error(`layout.css has no block matching ${block}`);
	return new Map(
		[...body.matchAll(/--color-([a-z-]+):\s*([^;]+);/g)].map(([, name, value]) => [
			name,
			new Color(value)
		])
	);
}

const themes = {
	dark: tokensIn(/@theme\s*\{([^}]*)\}/),
	light: tokensIn(/html\[data-theme='light'\]\s*\{([^}]*)\}/)
};

/** The colour as an sRGB screen shows it. */
const clipped = (color: Color) => color.to('srgb').toGamut({ method: 'clip' });

const failures: string[] = [];
const paired = new Set(pairs.flatMap(([foreground, background]) => [foreground, background]));

for (const name of themes.dark.keys()) {
	if (!themes.light.has(name)) failures.push(`light theme does not override ${name}`);
}
for (const name of themes.light.keys()) {
	if (!themes.dark.has(name)) failures.push(`light theme sets ${name}, which dark does not have`);
}

for (const [theme, tokens] of Object.entries(themes)) {
	for (const [name, color] of tokens) {
		if (!color.inGamut('p3')) failures.push(`${theme}: ${name} is outside the Display P3 gamut`);
		if (theme === 'dark' && !paired.has(name)) failures.push(`${name} is not in any contrast pair`);
	}

	for (const [foreground, background, minimum] of pairs) {
		const fg = tokens.get(foreground);
		const bg = tokens.get(background);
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
