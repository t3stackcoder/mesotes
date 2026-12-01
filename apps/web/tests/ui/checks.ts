// The checks the component tests make (ui.test.ts), each a WCAG success criterion read off the
// page as it is drawn.
import axe from 'axe-core';

/** Every WCAG A, AA and AAA rule axe-core has, plus its best practices, as e2e/axe.ts runs them. */
const ALL_RULES = ['wcag2a', 'wcag2aa', 'wcag2aaa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

/** The rules that read colour: what a hover, or another hue, can change. */
const COLOUR_RULES = ['color-contrast', 'color-contrast-enhanced', 'link-in-text-block'];

/** axe's findings, one line each, with the colours it measured where it measured any. */
export async function violations(
	context: axe.ElementContext = document,
	only: 'all' | 'colour' = 'all',
	skip: string[] = []
) {
	const { violations } = await axe.run(context, {
		runOnly: only === 'all' ? ALL_RULES : { type: 'rule', values: COLOUR_RULES },
		rules: Object.fromEntries(skip.map((rule) => [rule, { enabled: false }]))
	});
	return violations.flatMap(({ id, nodes }) =>
		nodes.map(({ target, any }) => {
			const data = any[0]?.data as { contrastRatio?: number; fgColor?: string; bgColor?: string } | undefined;
			const measured = data?.contrastRatio ? ` (${data.fgColor} on ${data.bgColor}: ${data.contrastRatio}:1)` : '';
			return `${id}: ${target.join(' ')}${measured}`;
		})
	);
}

/** What is pressed: native controls, and elements in the roles of one. */
const CONTROL = [
	'a[href]',
	'button',
	'input:not([type="hidden"])',
	'select',
	'textarea',
	'summary',
	...['button', 'checkbox', 'radio', 'switch', 'slider', 'tab', 'link', 'combobox', 'option'].map(
		(role) => `[role="${role}"]`
	),
	...['menuitem', 'menuitemcheckbox', 'menuitemradio'].map((role) => `[role="${role}"]`),
	// A separator is pressed only when it moves, as a resize handle does, and then it is focusable.
	'[role="separator"][tabindex]'
].join(',');

const disabled = (element: Element) =>
	element.matches(':disabled, [aria-disabled="true"], [data-disabled]') ||
	element.closest('[inert], [aria-disabled="true"], fieldset:disabled') !== null;

const shown = (element: Element) => {
	const box = element.getBoundingClientRect();
	return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility === 'visible';
};

/** Whether a visitor can use `element`: it is shown, and not disabled. */
export const usable = (element: Element) => shown(element) && !disabled(element);

/** The controls in `root` a visitor can use. */
export const controls = (root: ParentNode) => [...root.querySelectorAll(CONTROL)].filter(usable);

/** A link in the run of a sentence, which SC 2.5.5 exempts from its size. */
function inline(element: Element) {
	if (element.tagName !== 'A' || !element.parentElement) return false;
	const parent = element.parentElement;
	if (/flex|grid/.test(getComputedStyle(parent).display)) return false;
	return [...parent.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
}

/**
 * SC 2.5.5 Target Size (Enhanced): a circle 44px across, centred on the control, in which every
 * press reaches it. A circle, as WCAG measures target spacing (SC 2.5.8), so a 44px button with
 * rounded corners counts. A press on the label tied to the control counts, as the browser passes
 * it on.
 *
 * The circle is read a pixel in from its edge: the browser finds what a press hits to the whole
 * pixel, so a point half a pixel inside a 44px control is read as its neighbour's.
 */
export function targetTooSmall(element: Element) {
	if (inline(element)) return undefined;
	element.scrollIntoView({ block: 'center', inline: 'center' });
	const box = element.getBoundingClientRect();
	const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
	const points = [[x, y]];
	for (let angle = 0; angle < 360; angle += 45) {
		const radians = (angle * Math.PI) / 180;
		points.push([x + 21 * Math.cos(radians), y + 21 * Math.sin(radians)]);
	}
	const missed = points.filter(([px, py]) => {
		const hit = document.elementFromPoint(px, py);
		if (!hit) return true;
		if (element.contains(hit)) return false;
		const label = hit.closest('label');
		return !(label && (label.control === element || label.contains(element)));
	});
	return missed.length > 0 ? `${Math.round(box.width)}×${Math.round(box.height)}px` : undefined;
}

/** The ring colour as the page draws it at `element`. */
function ringColour(element: Element) {
	const probe = document.createElement('span');
	probe.style.color = 'var(--ring)';
	element.parentElement!.append(probe);
	const colour = getComputedStyle(probe).color;
	probe.remove();
	return colour;
}

/** How far a focus indicator reaches past its element's box, or 0 for none. */
function indicator(element: Element, ring: string) {
	const style = getComputedStyle(element);
	const outline = parseFloat(style.outlineWidth);
	if (style.outlineStyle !== 'none' && outline >= 2 && style.outlineColor === ring) {
		const reach = outline + parseFloat(style.outlineOffset);
		// Drawn wholly inside the box when its offset takes it in as far as it is wide.
		return reach <= 0 ? 0.001 : reach;
	}
	// A ring is a box-shadow with no offset and no blur, spread at least 2px, in the ring colour.
	const rings = [...style.boxShadow.matchAll(/(\S+\([^)]*\)|#\w+) 0px 0px 0px (\d+(?:\.\d+)?)px( inset)?/g)];
	const own = rings.find(([, colour, spread]) => colour === ring && Number(spread) >= 2);
	if (own) return own[3] ? 0.001 : Number(own[2]);
	return 0;
}

type Box = { left: number; top: number; right: number; bottom: number };

const area = (box: Box) => Math.max(0, box.right - box.left) * Math.max(0, box.bottom - box.top);

const overlap = (a: Box, b: Box): Box => ({
	left: Math.max(a.left, b.left),
	top: Math.max(a.top, b.top),
	right: Math.min(a.right, b.right),
	bottom: Math.min(a.bottom, b.bottom)
});

/** What of `node` the elements around it, with their overflow cut off, let be seen. */
function clip(node: Element): Box {
	let seen: Box = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
	for (let outer = node.parentElement; outer && outer !== document.body; outer = outer.parentElement) {
		const style = getComputedStyle(outer);
		if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
		const edge = outer.getBoundingClientRect();
		seen = overlap(seen, {
			left: edge.left + parseFloat(style.borderLeftWidth),
			top: edge.top + parseFloat(style.borderTopWidth),
			right: edge.right - parseFloat(style.borderRightWidth),
			bottom: edge.bottom - parseFloat(style.borderBottomWidth)
		});
	}
	return seen;
}

/**
 * SC 2.4.7, 2.4.11 and 2.4.13: the focused control, or a part of the page around it that shows
 * it is focused, draws at least 2px in the ring colour, which pairs in scripts/check-contrast.ts
 * prove stands out 3:1. Whatever of it the elements around it cut off, what is left is at least
 * as large as a 2px line round the control: the measure SC 2.4.13 sets.
 */
export function focusProblem(element: Element, root: Element) {
	const ring = ringColour(element);
	const around: Element[] = [];
	for (let node: Element | null = element; node && node !== root.parentElement; node = node.parentElement) {
		around.push(node);
	}
	// A field that draws nothing itself, its text transparent, is shown by stand-ins (the slots
	// of a one-time code): the stand-in for where the typing goes shows the focus.
	if (getComputedStyle(element).color === 'rgba(0, 0, 0, 0)') around.push(...root.querySelectorAll('*'));
	for (const node of around) {
		const reach = indicator(node, ring);
		if (reach === 0) continue;
		// An inset ring is drawn inside the box, where nothing around it can cut it off.
		if (reach < 0.01) return undefined;
		const box = node.getBoundingClientRect();
		const grown = { left: box.left - reach, top: box.top - reach, right: box.right + reach, bottom: box.bottom + reach };
		const seen = clip(node);
		const shown = area(overlap(grown, seen)) - area(overlap(box, seen));
		const needed = 2 * 2 * (box.width + box.height);
		return shown >= needed ? undefined : 'most of its focus indicator is cut off by an element around it';
	}
	return 'it shows no focus indicator of 2px in the ring colour';
}

/** A control's accessible name, near enough to tell two controls apart. */
export function accessibleName(element: Element) {
	const labelledby = element.getAttribute('aria-labelledby');
	const name = labelledby
		? labelledby
				.split(/\s+/)
				.map((id) => document.getElementById(id)?.textContent ?? '')
				.join(' ')
		: (element.getAttribute('aria-label') ??
			(element as HTMLInputElement).labels?.[0]?.textContent ??
			element.textContent ??
			'');
	return name.trim().replace(/\s+/g, ' ');
}

/** How a control is named in a report: its role or tag, and its accessible name. */
export function describe(element: Element) {
	const role = element.getAttribute('role') ?? element.tagName.toLowerCase();
	return `${role} "${accessibleName(element).slice(0, 40)}"`;
}
