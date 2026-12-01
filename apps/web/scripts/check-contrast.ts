// Checks every colour the site and its components draw against WCAG 2.2, in both themes and in
// every hue a visitor can pick. Text pairs must reach 7:1 (AAA, SC 1.4.6), which also meets AA
// (4.5:1, SC 1.4.3). Non-text pairs (the edge of a control, a focus ring, a mark in a chart) must
// reach 3:1 (SC 1.4.11).
//
// It asks Tailwind what each class in src/ draws, and fails if a class names a colour that does
// not exist (Tailwind drops such a class without a word), or draws a colour that no pair below
// checks. A colour drawn see-through is checked as it is seen: blended over what lies beneath.
//
// Tailwind's palette reaches past sRGB into Display P3, and a colour mixed from it can reach past
// P3 too. A screen clips what it cannot show, so every pair has to pass as a P3 screen shows it
// and as an sRGB screen does.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { findPackageJSON } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import Color from 'colorjs.io';
import { __unstable__loadDesignSystem } from 'tailwindcss';
import palette from 'tailwindcss/colors';
import { HUES, type Hue } from '../src/lib/theme.ts';

const TEXT = 7;
const NON_TEXT = 3;

type Theme = 'light' | 'dark';

/**
 * `fg` drawn on `bg`, which is drawn on `over` when it is see-through. Each is a colour as the
 * classes name it: a role (`primary`), a shade (`red-800`), either at an opacity (`primary/80`),
 * or the colour a class writes out in full (`color-mix(…)`). `themes` limits a pair to the theme
 * whose classes draw it (`dark:`).
 */
type Pair = { fg: string; bg: string; over?: string; minimum: number; themes?: Theme[] };

/** Every one of `fgs` on every one of `bgs`. */
const each = (fgs: string[], bgs: string[], minimum: number, extra: Partial<Pair> = {}): Pair[] =>
	fgs.flatMap((fg) => bgs.map((bg) => ({ fg, bg, minimum, ...extra })));

const SURFACES = ['background', 'card', 'popover'];

const pairs: Pair[] = [
	// Text on the page, on cards and popups, and on the quiet fills behind tabs, menus, badges
	// and the sidebar. Each surface's own text role, then the shared ones.
	...each(['foreground', 'muted-foreground', 'primary', 'destructive'], SURFACES, TEXT),
	...each(['foreground', 'muted-foreground'], ['muted', 'secondary', 'accent', 'sidebar'], TEXT),
	{ fg: 'card-foreground', bg: 'card', minimum: TEXT },
	{ fg: 'popover-foreground', bg: 'popover', minimum: TEXT },
	{ fg: 'secondary-foreground', bg: 'secondary', minimum: TEXT },
	{ fg: 'accent-foreground', bg: 'accent', minimum: TEXT },
	{ fg: 'sidebar-foreground', bg: 'sidebar', minimum: TEXT },
	{ fg: 'sidebar-accent-foreground', bg: 'sidebar-accent', minimum: TEXT },

	// Fills that thin a role over the surface beneath: table rows and footers (muted/50), a
	// chosen option card (primary/5, and primary/10 in dark), a hovered calendar day
	// (accent/50), a hovered secondary badge (secondary/80).
	...each(['foreground', 'muted-foreground'], ['muted/50', 'primary/5', 'accent/50'], TEXT, {
		over: 'card'
	}),
	...each(['foreground', 'muted-foreground'], ['muted/50'], TEXT, { over: 'background' }),
	{ fg: 'foreground', bg: 'accent/50', over: 'popover', minimum: TEXT },
	{ fg: 'foreground', bg: 'primary/10', over: 'card', minimum: TEXT, themes: ['dark'] },
	...each(['secondary-foreground'], ['secondary/80'], TEXT, { over: 'card' }),
	...each(['secondary-foreground'], ['secondary/80'], TEXT, { over: 'background' }),

	// Hovered fills that lean towards the text colour: a secondary button and a muted or
	// secondary chat bubble.
	{
		fg: 'secondary-foreground',
		bg: 'color-mix(in oklch,var(--secondary),var(--foreground) 5%)',
		minimum: TEXT
	},
	{ fg: 'foreground', bg: 'color-mix(in oklch,var(--muted),var(--foreground) 5%)', minimum: TEXT },

	// The dark page's input fills, thinned over the surface: fields, checkboxes, radios, the
	// active tab (input/30), a hovered outline button or select (input/50), a questionnaire
	// choice (input/20).
	...each(['foreground', 'muted-foreground'], ['input/30', 'input/50'], TEXT, {
		over: 'background',
		themes: ['dark']
	}),
	...each(['foreground', 'muted-foreground'], ['input/30', 'input/20'], TEXT, {
		over: 'card',
		themes: ['dark']
	}),

	// Primary: buttons, badges, a checked checkbox or radio, a selected day, and their hover.
	{ fg: 'primary-foreground', bg: 'primary', minimum: TEXT },
	{ fg: 'primary-foreground', bg: 'primary-hover', minimum: TEXT },

	// A tinted chat bubble, and the same hovered: a pale shade of primary on the light page and a
	// deep one on the dark.
	...each(
		['foreground'],
		[
			'oklch(from var(--primary) 0.93 calc(c * 0.4) h)',
			'oklch(from var(--primary) 0.88 calc(c * 0.5) h)'
		],
		TEXT,
		{ themes: ['light'] }
	),
	...each(
		['foreground'],
		[
			'oklch(from var(--primary) 0.3 calc(c * 0.4) h)',
			'oklch(from var(--primary) 0.35 calc(c * 0.5) h)'
		],
		TEXT,
		{ themes: ['dark'] }
	),

	// Destructive: a destructive button, badge, bubble or menu item is its text on a tint of
	// itself, deeper when hovered or on the dark page. An alert's description is drawn thinned.
	...each(['destructive'], ['destructive/10'], TEXT, { over: 'background' }),
	...each(['destructive'], ['destructive/10', 'destructive/20'], TEXT, { over: 'popover' }),
	...each(['destructive'], ['destructive/10', 'destructive/20'], TEXT, { over: 'card' }),
	{ fg: 'destructive', bg: 'destructive/20', over: 'background', minimum: TEXT },
	{ fg: 'destructive', bg: 'destructive/30', over: 'background', minimum: TEXT, themes: ['dark'] },
	{ fg: 'destructive/90', bg: 'card', minimum: TEXT },

	// A tooltip is the page turned over, and a key shown in it sits on a thin wash of the page.
	{ fg: 'background', bg: 'foreground', minimum: TEXT },
	{ fg: 'background', bg: 'background/20', over: 'foreground', minimum: TEXT },
	{ fg: 'background', bg: 'background/10', over: 'foreground', minimum: TEXT, themes: ['dark'] },

	// The command palette's search field, a thin wash of the input colour in its popup.
	...each(['foreground', 'muted-foreground'], ['input/30'], TEXT, { over: 'popover' }),

	// The sidebar's own primary: an icon tile beside a team or app name.
	{ fg: 'sidebar-primary-foreground', bg: 'sidebar-primary', minimum: TEXT },
	{ fg: 'sidebar-primary', bg: 'sidebar', minimum: TEXT },

	// The edges of controls (SC 1.4.11): fields, checkboxes, radios, outline buttons, the
	// unchecked switch's track, separators.
	...each(['border', 'input'], SURFACES, NON_TEXT),
	{ fg: 'sidebar-border', bg: 'sidebar', minimum: NON_TEXT },

	// The focus ring, on everything a focusable control can sit on or be filled with.
	...each(['ring'], [...SURFACES, 'muted', 'secondary', 'accent'], NON_TEXT),
	{ fg: 'sidebar-ring', bg: 'sidebar', minimum: NON_TEXT },

	// The switch's thumb on its track. On the light page the thumb is the background colour;
	// on the dark page it is the text colour when off, and primary's text colour when on.
	...each(['background'], ['input', 'primary'], NON_TEXT, { themes: ['light'] }),
	{ fg: 'foreground', bg: 'input', minimum: NON_TEXT, themes: ['dark'] },

	// A slider's or progress bar's track is muted, edged in the input colour; the filled part is
	// primary. The active tab is edged in the input colour, in a muted tab list.
	...each(['primary', 'input'], ['muted'], NON_TEXT),

	// The slider's thumb is white. On the light page its edge, in the ring colour, sets it apart
	// from the page; on the dark page the white does.
	{ fg: 'ring', bg: 'white', minimum: NON_TEXT, themes: ['light'] },
	...each(['white'], SURFACES, NON_TEXT, { themes: ['dark'] }),

	// An invalid field's edge on the dark page.
	...each(['destructive/50'], ['background', 'card'], NON_TEXT, { themes: ['dark'] }),

	// Marks in a chart (SC 1.4.11), on the page or a card.
	...each(['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5'], ['background', 'card'], NON_TEXT)
];

/** Colours drawn that no pair checks, each with the reason. */
const exempt: Record<string, string> = {
	'black/10': 'the backdrop of an open dialog, sheet or drawer, which dims a page that cannot be used meanwhile',
	'foreground/10': 'the faint edge of a card, dialog or popup; what is in it is found by its text and controls',
	'border/30': "the faint line under the site's header, which content scrolls beneath",
	'border/50': "a chart's grid lines and its tooltip's edge; values are read from the marks and the text",
	'primary/20': 'the tinted edge of a chosen option card; the checkbox or radio inside it shows the choice',
	'primary/30': 'the tinted edge of a chosen option card; the checkbox or radio inside it shows the choice',
	'primary/40': 'the tinted edge of a chosen option card; the checkbox or radio inside it shows the choice',
	'destructive/40': "the glow round an invalid field and an error's tinted edge; the border and message carry it",
	'accent/0': 'fully transparent: it draws nothing',
	bg: "a chart series' own colour, from the chart's config; the site's chart colours are chart-1 to chart-5",
	Canvas: "the browser's own colour for a native select's list, which the browser keeps legible",
	CanvasText: "the browser's own colour for a native select's list, which the browser keeps legible",
	'shiki-light': "a code token's colour from the highlighting theme; tests/ui checks it as drawn",
	'shiki-dark': "a code token's colour from the highlighting theme; tests/ui checks it as drawn"
};

const root = fileURLToPath(new URL('..', import.meta.url));
const css = readFileSync(join(root, 'src/routes/layout.css'), 'utf8');

// The roles: each `--name: value;` in the `:root` block of the base layer, and the `--primary`
// each `data-hue` rule gives its family.
const rootBlock = css.match(/:root \{([^}]*)\}/)?.[1];
if (rootBlock === undefined) throw new Error('layout.css has no :root block');
const roles = new Map<string, string>();
for (const [, name, value] of rootBlock.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
	if (name !== 'radius') roles.set(name, value.trim());
}
const huePrimary = new Map<string, string>();
for (const [, hue, value] of css.matchAll(/\[data-hue='([a-z]+)'\] \{\s*--primary:\s*([^;]+);/g)) {
	huePrimary.set(hue, value.trim());
}
for (const hue of HUES) {
	if (!huePrimary.has(hue)) throw new Error(`layout.css has no data-hue rule for ${hue}`);
}

// The names `@theme inline` gives to colours, so a class's colour can be told by its name.
const inlineBlock = css.match(/@theme inline \{([^}]*)\}/)?.[1];
if (inlineBlock === undefined) throw new Error('layout.css has no @theme inline block');
const named = new Map<string, string>();
for (const [, name, value] of inlineBlock.matchAll(/--color-([a-z0-9-]+):\s*([^;]+);/g)) {
	named.set(canonical(value), name);
}

/** A colour's CSS, written one way only, so two spellings of one colour compare equal. */
function canonical(value: string) {
	return value
		.replace(/\s+/g, ' ')
		.replace(/\(\s/g, '(')
		.replace(/\s\)/g, ')')
		.replace(/\s?,\s?/g, ',')
		.trim();
}

/** `inner` split at each `separator` of its own, and not at those nested in brackets. */
function args(inner: string, separator = ',') {
	const parts: string[] = [];
	let depth = 0;
	let start = 0;
	for (let i = 0; i < inner.length; i++) {
		if (inner[i] === '(') depth++;
		else if (inner[i] === ')') depth--;
		else if (inner[i] === separator && depth === 0) {
			parts.push(inner.slice(start, i).trim());
			start = i + 1;
		}
	}
	parts.push(inner.slice(start).trim());
	return parts;
}

/** The name a class's colour goes by in the pairs: `primary`, `red-800`, `primary/80`, or its CSS. */
function keyOf(value: string): string {
	const text = canonical(value.replace(/\s*!important$/, ''));
	const thinned = text.match(/^color-mix\(in oklab,(.+) (\d+(?:\.\d+)?)%,transparent\)$/);
	if (thinned) return `${keyOf(thinned[1])}/${thinned[2]}`;
	if (named.has(text) && !text.startsWith('var(')) return named.get(text)!;
	const variable = text.match(/^var\(--(?:color-)?([a-z0-9-]+)\)$/);
	if (variable) return variable[1];
	return text;
}

/** A colour as one theme draws it in one hue. See-through colours keep their alpha. */
function resolve(key: string, theme: Theme, hue: Hue): Color {
	const thinned = key.match(/^(.+)\/(\d+(?:\.\d+)?)$/);
	if (thinned) {
		const colour = resolve(thinned[1], theme, hue).clone();
		colour.alpha = Number(colour.alpha) * (Number(thinned[2]) / 100);
		return colour;
	}
	for (const [value, name] of named) {
		if (name === key && !value.startsWith('var(')) return evaluate(value, theme, hue);
	}
	if (key === 'primary') return evaluate(huePrimary.get(hue)!, theme, hue);
	if (roles.has(key)) return evaluate(roles.get(key)!, theme, hue);
	const [family, shade] = key.split(/-(?=\d+$)/);
	const shades = (palette as Record<string, string | Record<string, string>>)[family];
	if (typeof shades === 'string' && shade === undefined) return new Color(shades);
	if (typeof shades === 'object' && shade !== undefined && shades[shade]) {
		return new Color(shades[shade]);
	}
	return evaluate(key, theme, hue);
}

/** Works out a CSS colour value: `light-dark()`, `var()`, `color-mix()`, relative `oklch(from …)`. */
function evaluate(value: string, theme: Theme, hue: Hue): Color {
	const text = canonical(value);
	const call = text.match(/^([a-z-]+)\((.*)\)$/);
	if (call?.[1] === 'light-dark') {
		const [light, dark] = args(call[2]);
		return evaluate(theme === 'light' ? light : dark, theme, hue);
	}
	if (call?.[1] === 'var') return resolve(keyOf(text), theme, hue);
	if (call?.[1] === 'color-mix') {
		const [method, ...colours] = args(call[2]);
		const space = method.replace(/^in /, '');
		const [a, b] = colours.map((part) => {
			const percentage = part.match(/^(.*) (\d+(?:\.\d+)?)%$/);
			return { colour: percentage ? percentage[1] : part, share: percentage ? Number(percentage[2]) : undefined };
		});
		const shareA = a.share ?? (b.share === undefined ? 50 : 100 - b.share);
		if (b.colour === 'transparent') {
			const colour = evaluate(a.colour, theme, hue).clone();
			colour.alpha = Number(colour.alpha) * (shareA / 100);
			return colour;
		}
		return Color.mix(evaluate(a.colour, theme, hue), evaluate(b.colour, theme, hue), 1 - shareA / 100, {
			space,
			outputSpace: 'oklch'
		}) as Color;
	}
	if (call?.[1] === 'oklch' && call[2].startsWith('from ')) {
		const [, from, ...channels] = args(call[2], ' ');
		const [l, c, h] = evaluate(from, theme, hue).to('oklch').coords.map(Number);
		const own = { l, c, h };
		const channel = (expression: string) => {
			const scaled = expression.match(/^calc\(([lch]) \* ([\d.]+)\)$/);
			if (scaled) return own[scaled[1] as keyof typeof own] * Number(scaled[2]);
			if (expression in own) return own[expression as keyof typeof own];
			return Number(expression);
		};
		return new Color('oklch', channels.map(channel) as [number, number, number]);
	}
	return new Color(text);
}

/** `fg` laid over `bg`, as a screen blends a see-through colour, in the space it is measured in. */
function composite(fg: Color, bg: Color, space: string): Color {
	const alpha = Number(fg.alpha);
	if (alpha >= 1) return fg.to(space);
	const top = fg.to(space).coords.map(Number);
	const bottom = bg.to(space).coords.map(Number);
	const blended = top.map((channel, i) => channel * alpha + bottom[i] * (1 - alpha));
	return new Color(space, blended as [number, number, number]);
}

// What the classes draw. Every class-like word in src/ is put to Tailwind, comments aside.
const sheets: Record<string, string> = {
	tailwindcss: join(dirname(findPackageJSON('tailwindcss', import.meta.url)!), 'index.css'),
	'tw-animate-css': join(dirname(findPackageJSON('tw-animate-css', import.meta.url)!), 'dist/tw-animate.css')
};
const design = await __unstable__loadDesignSystem(css, {
	base: join(root, 'src/routes'),
	loadStylesheet: async (id, base) => {
		const path = sheets[id] ?? join(base, id);
		return { path, base: dirname(path), content: readFileSync(path, 'utf8') };
	}
});

const sources: string[] = [];
const walk = (directory: string) => {
	for (const entry of readdirSync(directory)) {
		const path = join(directory, entry);
		if (statSync(path).isDirectory()) walk(path);
		else if (/\.(svelte|ts)$/.test(entry)) sources.push(path);
	}
};
walk(join(root, 'src'));

const COLOUR_UTILITY =
	/^-?(bg|text|border(-[xytrblse])?|ring|inset-ring|ring-offset|outline|fill|stroke|divide|placeholder|caret|decoration|shadow|inset-shadow|from|via|to)-/;
const COLOUR_PROPERTY =
	/(?:^|[{;\s])(color|background-color|border(?:-[a-z]+)*-color|outline-color|fill|stroke|text-decoration-color|caret-color|accent-color|--tw-(?:ring|inset-ring|ring-offset|shadow|inset-shadow)-color|--tw-gradient-(?:from|via|to))\s*:\s*([^;}]+)/g;
const NOT_A_COLOUR = /^(currentcolor|transparent|inherit|initial|none|var\(--tw-[^)]*\))$/i;

/** Every colour drawn, by key: the themes it is drawn in, and the classes that draw it. */
const drawn = new Map<string, { themes: Set<Theme>; by: Set<string> }>();
const failures: string[] = [];

for (const path of sources) {
	const file = relative(root, path).replaceAll('\\', '/');
	const text = readFileSync(path, 'utf8')
		.replace(/<!--[\s\S]*?-->/g, ' ')
		.replace(/\/\*[\s\S]*?\*\//g, ' ')
		.replace(/(^|\s)\/\/.*$/gm, '$1');
	const candidates = [...new Set(text.split(/[\s"'`]+/).filter((word) => /^[!a-z*\-[@]/.test(word)))];
	const output = design.candidatesToCss(candidates);

	/** A class's variants and utility, and what it sets: `hover:bg-red-800` sets `hover:bg`. */
	const parse = (candidate: string) => {
		const variants = candidate.split(/:(?![^[]*\])/);
		const utility = variants.pop()!.replace(/^!/, '');
		const sets = [...variants.filter((variant) => variant !== 'dark'), utility.match(/^-?[a-z]+/)?.[0] ?? utility].join(':');
		return { variants, utility, sets, dark: variants.includes('dark') };
	};
	// A class in a file that also has its `dark:` twin is drawn on the light page only.
	const darkTwins = new Set(candidates.map(parse).filter(({ dark }) => dark).map(({ sets }) => sets));

	candidates.forEach((candidate, i) => {
		const { variants, utility, sets, dark } = parse(candidate);
		// A disabled control needs no contrast (SC 1.4.3 and 1.4.11 exempt it).
		if (variants.some((variant) => variant.includes('disabled') && !variant.startsWith('not-'))) {
			return;
		}
		const rules = output[i];
		if (rules === null) {
			if (COLOUR_UTILITY.test(utility) && /^[a-z0-9-[\]/().,%_*]+$/i.test(utility)) {
				failures.push(`${file}: ${candidate} draws nothing: no such colour`);
			}
			return;
		}
		const themes: Theme[] = dark ? ['dark'] : darkTwins.has(sets) ? ['light'] : ['light', 'dark'];
		for (const [, , value] of rules.matchAll(COLOUR_PROPERTY)) {
			if (NOT_A_COLOUR.test(value.trim())) continue;
			const key = keyOf(value);
			const entry = drawn.get(key) ?? { themes: new Set(), by: new Set() };
			for (const theme of themes) entry.themes.add(theme);
			entry.by.add(`${file}: ${candidate}`);
			drawn.set(key, entry);
		}
	});
}

// Every colour drawn is in a pair, in every theme it is drawn in, unless it is exempt.
for (const [key, { themes, by }] of drawn) {
	if (key in exempt) continue;
	for (const theme of themes) {
		const checked = pairs.some(
			(pair) =>
				(pair.themes ?? ['light', 'dark']).includes(theme) &&
				[pair.fg, pair.bg, pair.over].includes(key)
		);
		if (!checked) {
			failures.push(`${key} (${theme}) is drawn but in no pair, by:\n      ${[...by].join('\n      ')}`);
		}
	}
}

// Every role is in a pair, even one no class draws yet.
for (const name of [...roles.keys(), 'primary']) {
	if (!pairs.some((pair) => [pair.fg, pair.bg, pair.over].some((key) => key?.split('/')[0] === name))) {
		failures.push(`the role ${name} is in no pair`);
	}
}

for (const pair of pairs) {
	let worst = Infinity;
	const short: string[] = [];
	for (const theme of pair.themes ?? (['light', 'dark'] as const)) {
		for (const hue of HUES) {
			const fg = resolve(pair.fg, theme, hue);
			const bg = resolve(pair.bg, theme, hue);
			const over = pair.over === undefined ? undefined : resolve(pair.over, theme, hue);
			if (Number(bg.alpha) < 1 && over === undefined) {
				throw new Error(`${pair.bg} is see-through: say what it is drawn over`);
			}
			// As a P3 screen shows it and as an sRGB screen does: each clips what it cannot show.
			let ratio = Infinity;
			for (const space of ['p3', 'srgb']) {
				const show = (colour: Color) => colour.to(space).toGamut({ method: 'clip' });
				const base = over ? composite(show(bg), show(over), space) : show(bg);
				const top = composite(show(fg), base, space);
				ratio = Math.min(ratio, top.contrast(base, 'WCAG21'));
			}
			worst = Math.min(worst, ratio);
			if (ratio < pair.minimum) short.push(`${theme} ${hue} ${ratio.toFixed(2)}`);
		}
	}
	const result = `${pair.fg} on ${pair.bg}${pair.over ? ` over ${pair.over}` : ''}`;
	if (short.length > 0) failures.push(`${result} needs ${pair.minimum}:1: ${short.join(', ')}`);
	else console.log(`pass  ${result}: ${worst.toFixed(2)}:1 at worst (needs ${pair.minimum}:1)`);
}

for (const failure of failures) console.error(`FAIL  ${failure}`);
if (failures.length > 0) process.exitCode = 1;
