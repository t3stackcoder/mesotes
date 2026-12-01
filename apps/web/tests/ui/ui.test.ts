// The components in src/lib/components/ui, each mounted in Chromium from a fixture in
// ./fixtures that shows every variant, and every state it can be put in without a press. Each is
// held to the bar the site holds itself to: every WCAG A, AA and AAA rule axe-core has, and its
// best practices, in both themes and in every hue, and, where axe cannot look, to the criteria
// in ./checks.ts.
import '../../src/routes/layout.css';
import type { Component } from 'svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { HUES } from '#lib/theme.ts';
import {
	accessibleName,
	controls,
	describe as named,
	focusProblem,
	targetTooSmall,
	usable,
	violations
} from './checks.ts';
import Harness from './Harness.svelte';

type Theme = 'light' | 'dark';
const THEMES: Theme[] = ['light', 'dark'];

const fixtures = Object.entries(
	import.meta.glob<Component>('./fixtures/*.svelte', { eager: true, import: 'default' })
).map(([path, Fixture]) => [path.split('/').at(-1)!.replace('.svelte', ''), Fixture] as [string, Component]);

/** Every component's folder. */
const components = Object.keys(import.meta.glob('../../src/lib/components/ui/*/index.ts')).map(
	(path) => path.split('/').at(-2)!
);

document.documentElement.lang = 'en';
document.title = 'Components';

// The stylesheet is added to the page after this module starts. Nothing is drawn as it will be
// until it is there: the page's own background is the sign.
beforeAll(async () => {
	await vi.waitFor(() => {
		if (getComputedStyle(document.documentElement).backgroundColor === 'rgba(0, 0, 0, 0)') {
			throw new Error('The stylesheet has not arrived');
		}
	});
});

// A desktop window, unless a test asks for another.
beforeEach(() => page.viewport(1280, 800));

// A test that leaves a popup open would leave it over the next one.
afterEach(async () => {
	await userEvent.keyboard('{Escape}');
});

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

async function setTheme(theme: Theme, hue = 'sky') {
	document.documentElement.dataset.theme = theme;
	document.documentElement.dataset.hue = hue;
	await nextFrame();
}

/**
 * Fixtures laid out in two dimensions, which SC 1.4.10 Reflow exempts: a month is a grid of
 * days, seven 44px targets to a row, which no window 320px wide can hold.
 */
const TWO_DIMENSIONAL = ['calendar', 'range-calendar'];

/** The attributes that put a part in a state its classes style. */
const STATES = [
	'data-state',
	'data-selected',
	'data-highlighted',
	'data-today',
	'data-outside-month',
	'data-range-start',
	'data-range-middle',
	'data-range-end',
	'data-active',
	'data-variant',
	'data-size',
	'aria-selected',
	'aria-pressed',
	'aria-checked',
	'aria-expanded',
	'aria-current',
	'aria-invalid'
];

/** Fixtures that lay out a whole page, with their own main landmark and heading. */
const PAGES = ['sidebar'];

/** Mounts fixtures, each in a section of the harness, or a page fixture as the page itself. */
async function mount(...names: string[]) {
	const { container } = await render(Harness, {
		fixtures: fixtures.filter(([name]) => names.includes(name)),
		page: names.length === 1 && PAGES.includes(names[0])
	});
	await nextFrame();
	return container;
}

/**
 * In a combobox the focus stays in its field, and the arrow keys move a highlight through its
 * options (aria-activedescendant). Each option the highlight reaches shows it as focus is shown.
 */
async function walkOptions(root: Element) {
	const found: string[] = [];
	for (const combobox of root.querySelectorAll<HTMLElement>('[role="combobox"][aria-controls]')) {
		const list = document.getElementById(combobox.getAttribute('aria-controls')!);
		if (!list) continue;
		combobox.focus();
		const seen = new Set<Element>();
		for (let step = 0; step < list.querySelectorAll('[role="option"]').length; step++) {
			await userEvent.keyboard('{ArrowDown}');
			await nextFrame();
			const option = document.getElementById(combobox.getAttribute('aria-activedescendant') ?? '');
			if (!option || seen.has(option)) continue;
			seen.add(option);
			const problem = focusProblem(option, list);
			if (problem) found.push(`${named(option)}: ${problem}`);
		}
	}
	return found;
}

test('every component has a fixture', () => {
	expect(components.filter((name) => !fixtures.some(([fixture]) => fixture === name))).toEqual([]);
});

describe.each(fixtures.map(([name]) => name))('%s', (name) => {
	test.each(THEMES)('meets WCAG in the %s theme', async (theme) => {
		await setTheme(theme);
		await mount(name);
		expect(await violations()).toEqual([]);
	});

	// axe reads colours as they are at rest. Each control, and each part with a hover style, is
	// hovered in turn and read again: one of each look, its classes and the state it is in, as
	// thirty days of a month that look alike are hovered alike.
	test.each(THEMES)('meets WCAG contrast when hovered, in the %s theme', async (theme) => {
		await setTheme(theme);
		const root = await mount(name);
		// Not what the pointer passes through (pointer-events: none), which no hover reaches.
		const hoverable = [
			...new Set([...controls(root), ...root.querySelectorAll('[class*="hover:"]')])
		].filter((element) => usable(element) && getComputedStyle(element).pointerEvents !== 'none');
		const looks = new Set<string>();
		const found: string[] = [];
		for (const element of hoverable) {
			const look = [element.tagName, element.className, ...STATES.map((state) => element.getAttribute(state))].join('|');
			if (looks.has(look)) continue;
			looks.add(look);
			// Only what a pointer can reach is ever hovered: not a part that another covers, such as
			// an option scrolled out of its list.
			element.scrollIntoView({ block: 'center', inline: 'center' });
			const box = element.getBoundingClientRect();
			const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
			if (!hit || !element.contains(hit)) continue;
			await userEvent.hover(element);
			// Its colours change over a transition, cut to a moment by reduced motion.
			await nextFrame();
			for (const problem of await violations(element, 'colour')) found.push(`${named(element)}: ${problem}`);
		}
		expect(found).toEqual([]);
	}, 60_000);

	test('shows where the focus is at every stop of the keyboard', async () => {
		await setTheme('light');
		const root = await mount(name);
		const found: string[] = [];
		const seen = new Set<Element>();
		(document.activeElement as HTMLElement | null)?.blur();
		for (let step = 0; step < 200; step++) {
			await userEvent.tab();
			await nextFrame();
			const focused = document.activeElement;
			if (!focused || !root.contains(focused) || seen.has(focused)) break;
			seen.add(focused);
			const problem = focusProblem(focused, root);
			if (problem) found.push(`${named(focused)}: ${problem}`);
		}
		found.push(...(await walkOptions(root)));
		expect(found).toEqual([]);
	});

	test('gives every control a target 44px square', async () => {
		await setTheme('light');
		const root = await mount(name);
		const sizes = controls(root).map((element) => ({ element, size: targetTooSmall(element) }));
		// SC 2.5.5 lets a smaller target be when one of the same name, which does the same, is
		// large enough: the sidebar's rail beside its trigger, both "Toggle Sidebar".
		const large = new Set(sizes.filter(({ size }) => !size).map(({ element }) => accessibleName(element)));
		large.delete('');
		const found = sizes
			.filter(({ element, size }) => size && !large.has(accessibleName(element)))
			.map(({ element, size }) => `${named(element)}: ${size}`);
		expect(found).toEqual([]);
	});

	test.skipIf(TWO_DIMENSIONAL.includes(name))('fits a window 320px wide', async () => {
		await page.viewport(320, 640);
		await setTheme('light');
		await mount(name);
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
	});
});

/** A popup, found by its trigger in a fixture, and how a keyboard opens it. */
type Popup = {
	fixture: string;
	trigger: { role: 'button' | 'link' | 'menuitem' | 'combobox'; name: string };
	/** Enter on the trigger, or only focus on it (tooltips and hover cards). */
	opens: 'Enter' | 'focus';
	/** The role of what opens. */
	role: 'dialog' | 'alertdialog' | 'menu' | 'listbox' | 'tooltip' | 'region';
	/** Whether Escape puts the focus back on the trigger, as a popup that took it must. */
	returnsFocus: boolean;
};

const popup = (fixture: string, name: string, role: Popup['role'], extra: Partial<Popup> = {}): Popup => ({
	fixture,
	trigger: { role: 'button', name },
	opens: 'Enter',
	role,
	returnsFocus: true,
	...extra
});

const POPUPS: Popup[] = [
	popup('alert-dialog', 'Open alert dialog', 'alertdialog'),
	popup('dialog', 'Open dialog', 'dialog'),
	...['top', 'right', 'bottom', 'left'].map((side) => popup('sheet', `Open ${side} sheet`, 'dialog')),
	popup('drawer', 'Open drawer', 'dialog'),
	popup('popover', 'Open popover', 'dialog'),
	popup('popover', 'Pick a date', 'dialog'),
	popup('popover', 'Select a framework', 'dialog'),
	popup('dropdown-menu', 'Open dropdown menu', 'menu'),
	popup('menubar', 'File', 'menu', { trigger: { role: 'menuitem', name: 'File' } }),
	popup('select', 'Fruit', 'listbox', { trigger: { role: 'combobox', name: 'Fruit' } }),
	popup('command', 'Open command palette', 'dialog'),
	popup('tooltip', 'Open tooltip', 'tooltip', { opens: 'focus', returnsFocus: false }),
	// bits-ui draws the hover card's trigger as a link in the role of a button.
	popup('hover-card', 'Open hover card', 'dialog', { opens: 'focus', returnsFocus: false })
];

/** The open popup of `role`, once it is there. */
async function opened(role: Popup['role']) {
	const found = page.getByRole(role).last();
	await expect.element(found).toBeVisible();
	await nextFrame();
	return found.element();
}

describe.each(POPUPS)('$trigger.name ($fixture)', ({ fixture, trigger, opens, role, returnsFocus }) => {
	test.each(THEMES)('opens from the keyboard and meets WCAG in the %s theme', async (theme) => {
		await setTheme(theme);
		await mount(fixture);
		const button = page.getByRole(trigger.role, { name: trigger.name, exact: true }).element() as HTMLElement;
		button.focus();
		if (opens === 'Enter') await userEvent.keyboard('{Enter}');
		const content = await opened(role);
		// While open, the popup is drawn at the end of the page, outside its landmarks, which axe's
		// best practice "region" counts against it. It belongs to the trigger that opened it, which
		// is inside one, and the keyboard is taken into it, not left to find it by landmark.
		expect(await violations(document, 'all', ['region'])).toEqual([]);

		// Every control in it is a target 44px square, and shows the focus as the keyboard moves
		// through it: by focus itself, or, in a combobox, by its highlight.
		const found: string[] = [];
		for (const element of controls(content)) {
			const size = targetTooSmall(element);
			if (size) found.push(`${named(element)}: ${size}`);
			(element as HTMLElement).focus({ focusVisible: true } as FocusOptions);
			await nextFrame();
			if (document.activeElement !== element) continue;
			const problem = focusProblem(element, content);
			if (problem) found.push(`${named(element)}: ${problem}`);
		}
		found.push(...(await walkOptions(content)));
		expect(found).toEqual([]);

		await userEvent.keyboard('{Escape}');
		await expect.element(page.getByRole(role)).not.toBeInTheDocument();
		if (returnsFocus) expect(document.activeElement).toBe(button);
	});
});

// A menu's submenu, opened from its trigger with the arrow key.
describe.each(['dropdown-menu', 'menubar'])('the submenu in %s', (fixture) => {
	test.each(THEMES)('opens from the keyboard and meets WCAG in the %s theme', async (theme) => {
		await setTheme(theme);
		await mount(fixture);
		const trigger = POPUPS.find((popup) => popup.fixture === fixture)!.trigger;
		(page.getByRole(trigger.role, { name: trigger.name, exact: true }).element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		const menu = await opened('menu');
		const parent = menu.querySelector<HTMLElement>('[aria-haspopup="menu"]');
		expect(parent, 'the menu has a submenu').not.toBeNull();
		parent!.focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(() => document.querySelectorAll('[role="menu"]').length).toBe(2);
		await nextFrame();
		// Both menus are drawn outside the landmarks while open, as every popup is (see above).
		expect(await violations(document, 'all', ['region'])).toEqual([]);
	});
});

// SC 1.4.13 Content on Hover or Focus: what a hover brings up stays while the pointer moves onto
// it, and Escape puts it away without moving the pointer or the focus.
describe.each([
	['tooltip', 'Open tooltip', 'button', 'tooltip'],
	['hover-card', 'Open hover card', 'button', 'dialog']
] as const)('%s', (fixture, name, triggerRole, role) => {
	test('stays while the pointer moves onto it, and Escape dismisses it', async () => {
		await setTheme('light');
		await mount(fixture);
		await userEvent.hover(page.getByRole(triggerRole, { name, exact: true }));
		const content = await opened(role);
		await userEvent.hover(content);
		await expect.element(page.getByRole(role)).toBeVisible();
		await userEvent.keyboard('{Escape}');
		await expect.element(page.getByRole(role)).not.toBeInTheDocument();
	});
});

test.each(THEMES)('each kind of toast meets WCAG in the %s theme', async (theme) => {
	await setTheme(theme);
	await mount('sonner');
	for (const kind of ['default', 'success', 'info', 'warning', 'error', 'loading']) {
		await userEvent.click(page.getByRole('button', { name: `Show ${kind} toast`, exact: true }));
	}
	await userEvent.click(page.getByRole('button', { name: 'Show toast with action', exact: true }));
	// At least the seven just shown: a toast from an earlier test may still be on its way out.
	await expect.poll(() => document.querySelectorAll('[data-sonner-toast]').length).toBeGreaterThanOrEqual(7);
	await nextFrame();
	expect(await violations()).toEqual([]);
});

test.each(THEMES)('the sidebar opens as a sheet on a phone and meets WCAG in the %s theme', async (theme) => {
	await page.viewport(375, 700);
	await setTheme(theme);
	await mount('sidebar');
	const trigger = page.getByRole('button', { name: 'Toggle Sidebar' }).element() as HTMLElement;
	trigger.focus();
	await userEvent.keyboard('{Enter}');
	await opened('dialog');
	expect(await violations(document, 'all', ['region'])).toEqual([]);
	await userEvent.keyboard('{Escape}');
	await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
	expect(document.activeElement).toBe(trigger);
});

// The hue changes only what is drawn in primary, which the static check (scripts/check-contrast.ts)
// proves pair by pair. This reads it as drawn, in every hue the picker offers: the fixtures are
// mounted once, and each part whose classes draw in primary is read in one hue after another.
test.each(THEMES)(
	'every component meets WCAG contrast in every hue, in the %s theme',
	async (theme) => {
		const others = fixtures.map(([name]) => name).filter((name) => !PAGES.includes(name));
		const found: string[] = [];
		for (const names of [others, ...PAGES.map((name) => [name])]) {
			cleanup();
			await setTheme(theme);
			const root = await mount(...names);
			const hued = [...root.querySelectorAll('[class*="primary"]')].filter(usable);
			for (const hue of HUES) {
				await setTheme(theme, hue);
				for (const problem of await violations({ include: hued }, 'colour')) found.push(`${hue}: ${problem}`);
			}
		}
		expect(found).toEqual([]);
	},
	300_000
);
