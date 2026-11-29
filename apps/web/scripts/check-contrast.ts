// Checks the colour tokens in src/routes/layout.css against WCAG 2.2.
// Text pairs must reach 7:1 (AAA, SC 1.4.6), which also meets AA (4.5:1, SC 1.4.3).
// Non-text pairs (component boundaries and focus indicators) must reach 3:1
// (SC 1.4.11 and 2.4.13). Every token has to appear in at least one pair.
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
	['danger', 'canvas', TEXT],
	['danger', 'surface', TEXT],
	['border', 'canvas', NON_TEXT],
	['border', 'surface', NON_TEXT],
	['focus', 'canvas', NON_TEXT],
	['focus', 'surface', NON_TEXT]
];

const css = readFileSync(new URL('../src/routes/layout.css', import.meta.url), 'utf8');
const tokens = new Map(
	[...css.matchAll(/--color-([a-z-]+):\s*([^;]+);/g)].map(([, name, value]) => [
		name,
		new Color(value)
	])
);

const failures: string[] = [];
const paired = new Set(pairs.flatMap(([foreground, background]) => [foreground, background]));
for (const [name, color] of tokens) {
	if (!color.inGamut('srgb')) failures.push(`${name} is outside the sRGB gamut`);
	if (!paired.has(name)) failures.push(`${name} is not in any contrast pair`);
}

for (const [foreground, background, minimum] of pairs) {
	const fg = tokens.get(foreground);
	const bg = tokens.get(background);
	if (!fg || !bg) {
		failures.push(`${foreground} on ${background} uses a token that does not exist`);
		continue;
	}
	const ratio = fg.contrast(bg, 'WCAG21');
	const result = `${foreground} on ${background}: ${ratio.toFixed(2)}:1 (needs ${minimum}:1)`;
	if (ratio < minimum) failures.push(result);
	else console.log(`pass  ${result}`);
}

for (const failure of failures) console.error(`FAIL  ${failure}`);
if (failures.length > 0) process.exitCode = 1;
