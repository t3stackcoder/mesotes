import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from './axe.ts';
import { DEFAULT_HUE, HUES } from '../apps/web/src/lib/theme.ts';
import { nextFrame, recordedShifts, recordShifts } from './frames.ts';

/**
 * The most compressed JavaScript the landing page may load, in bytes. The
 * framework is about 40 KB of it and the page about 4 KB.
 */
const SCRIPT_BUDGET = 45 * 1024;

async function scrollThroughSections(page: Page) {
	for (const section of await page.locator('main section').all()) {
		await section.scrollIntoViewIfNeeded();
		await nextFrame(page);
		await nextFrame(page);
	}
}

/** The page's background, which is the theme's canvas. */
const canvas = (page: Page) =>
	page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

/** Resolves once the page has saved a choice of theme or hue. Call it before the choice is made. */
const saved = (page: Page) =>
	page.waitForResponse((response) => response.url().endsWith('/theme'));

/** Holds the font back, as a slow connection would, until the returned function is called. */
async function holdFont(page: Page) {
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/*.woff2', async (route) => {
		await held;
		await route.continue();
	});
	return release;
}

/** How many scene animations are running, across the whole page. */
const runningScenes = (page: Page) =>
	page.evaluate(
		() =>
			document
				.getAnimations()
				.filter(
					(animation) =>
						animation.playState === 'running' &&
						animation.effect instanceof KeyframeEffect &&
						animation.effect.target?.closest('[data-scene] svg')
				).length
	);

test('the scenes run without errors, and pause on the switch and when out of view', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});

	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Fast for every visitor. Every time.'
	);
	await expect.poll(() => runningScenes(page)).toBeGreaterThan(0);

	const pause = page.getByRole('switch', { name: 'Pause animations' });
	await pause.check();
	await expect.poll(() => runningScenes(page)).toBe(0);
	await pause.uncheck();
	await expect.poll(() => runningScenes(page)).toBeGreaterThan(0);

	// At the end of the page the hero is far above, so its scene has stopped,
	// and the header has stayed at the top.
	await scrollThroughSections(page);
	expect(await page.locator('header').boundingBox()).toMatchObject({ y: 0 });

	// Focus on one of the header's controls must not move the page beneath it.
	const scrolled = await page.evaluate(() => scrollY);
	await page.getByRole('button', { name: 'Light theme' }).focus();
	await nextFrame(page);
	expect(await page.evaluate(() => scrollY)).toBe(scrolled);
	const heroPulse = page.locator('[data-scene] .pulse').first();
	await expect
		.poll(() => heroPulse.evaluate((pulse) => getComputedStyle(pulse).animationPlayState))
		.toBe('paused');

	expect(errors).toEqual([]);
});

test('the hero shows the figures the browser measured for this page', async ({ page }) => {
	await page.goto('/');
	await nextFrame(page);

	const figures = page.locator('main section').first().getByRole('listitem');
	await expect(figures).toHaveText([
		/^\s*(Under 1|\d+) ms\s+to answer\s*$/,
		/^\s*(Under 1|\d+) ms\s+to appear\s*$/,
		/^\s*\d+ KB\s+in total\s*$/
	]);
});

test('the figures wait for the page to finish loading, and appear together', async ({ page }) => {
	const releaseFont = await holdFont(page);
	await page.goto('/', { waitUntil: 'commit' });
	// The scenes out of view are marked once the page has hydrated.
	await expect(page.locator('[data-offscreen]').first()).toBeAttached();

	const figures = page.locator('main section').first().getByRole('listitem');
	await expect(figures).toHaveCount(0);
	releaseFont();
	await expect(figures).toHaveCount(3);
});

test('a font that arrives after the first paint moves nothing', async ({ page }) => {
	await recordShifts(page);
	const releaseFont = await holdFont(page);
	await page.goto('/', { waitUntil: 'commit' });
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await nextFrame(page);

	releaseFont();
	// The page has finished loading, font included, once the figures show.
	await expect(page.getByText('in total')).toBeVisible();
	await nextFrame(page);
	expect(await recordedShifts(page)).toEqual([]);
});

test('a section that is still arriving stays hidden until all of it has', async ({
	page,
	baseURL
}) => {
	// Stands in for a connection that stalls: it passes the site on, but holds
	// the page back from the hero's scene onwards until `resume` is called.
	let resume = () => {};
	const resumed = new Promise<void>((resolve) => (resume = resolve));
	const server = createServer(async (request, response) => {
		const upstream = await fetch(new URL(request.url ?? '/', baseURL));
		const body = Buffer.from(await upstream.arrayBuffer());
		response.setHeader('content-type', upstream.headers.get('content-type') ?? '');
		if (request.url !== '/') return response.end(body);
		const stall = body.indexOf('data-scene', body.indexOf('</h1>'));
		response.write(body.subarray(0, stall));
		await resumed;
		response.end(body.subarray(stall));
	});
	await new Promise<void>((resolve) => server.listen(0, resolve));

	try {
		const { port } = server.address() as AddressInfo;
		await page.goto(`http://localhost:${port}/`, { waitUntil: 'commit' });
		// The hero is centred, so shown half-built it would move as the rest of it came.
		// Found by its tag: a hidden element has no role to be found by.
		const heading = page.locator('h1');
		await expect(heading).toBeAttached();
		await expect(heading).toBeHidden();
		resume();
		await expect(heading).toBeVisible();
	} finally {
		resume();
		server.close();
	}
});

test('the page stays inside its performance budget', async ({ page }) => {
	await recordShifts(page);
	await page.goto('/');
	await nextFrame(page);
	// The figures arrive after the first paint, into space that is reserved for them.
	await expect(page.getByText('in total')).toBeVisible();
	await scrollThroughSections(page);

	const scriptBytes = await page.evaluate(() =>
		(performance.getEntriesByType('resource') as PerformanceResourceTiming[])
			.filter((file) => new URL(file.name).pathname.endsWith('.js'))
			.reduce((total, file) => total + file.encodedBodySize, 0)
	);
	expect(scriptBytes).toBeGreaterThan(0);
	expect(scriptBytes).toBeLessThanOrEqual(SCRIPT_BUDGET);

	expect(await recordedShifts(page)).toEqual([]);
});

test('a refresh paints the page where it was scrolled to, before any script loads', async ({
	page
}) => {
	await page.goto('/');
	// The figures show the page has hydrated, so it can hand scroll restoration
	// back to the browser when it leaves.
	await expect(page.getByText('in total')).toBeVisible();
	await page.locator('#resilience').scrollIntoViewIfNeeded();
	const scrolled = await page.evaluate(() => scrollY);
	expect(scrolled).toBeGreaterThan(0);

	// With every script blocked, only the browser can put the position back.
	await page.route('**/*.js', (route) => route.abort());
	await page.reload();
	await expect.poll(() => page.evaluate(() => scrollY)).toBe(scrolled);
});

/** Whether a part of the theme's cross-fade is running: a layer's picture, or the layer itself. */
const animating = (page: Page, part: string) =>
	page.evaluate(
		(part) =>
			document
				.getAnimations()
				.some((animation) => (animation.effect as KeyframeEffect).pseudoElement === part),
		part
	);

const fading = (page: Page) => animating(page, '::view-transition-new(root)');
const sliding = (page: Page) => animating(page, '::view-transition-group(theme-thumb)');

test.describe('the theme switch', () => {

	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		// Before the page has hydrated, the switch is a plain form post with no fade.
		await expect(page.getByText('in total')).toBeVisible();
	});

	test('cross-fades, and its thumb slides to the chosen theme', async ({ page }) => {
		const light = page.getByRole('button', { name: 'Light theme' });
		const thumb = page.getByRole('group', { name: 'Theme' }).locator('.thumb');
		const offset = async () => (await thumb.boundingBox())!.x - (await light.boundingBox())!.x;

		// On Dark, one segment to the right of Light, and inset by 4px.
		expect(await offset()).toBe(48);
		await light.click();
		// The browser carries the thumb's layer across while the page fades.
		await expect.poll(async () => (await fading(page)) && (await sliding(page))).toBe(true);
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
		await expect(light).toHaveAttribute('aria-pressed', 'true');
		await expect.poll(() => fading(page)).toBe(false);
		expect(await offset()).toBe(4);
	});

	test('takes a second choice made while the first is still fading', async ({ page }) => {
		const dark = page.getByRole('button', { name: 'Dark theme' });
		const system = page.getByRole('button', { name: 'System theme' });

		await page.getByRole('button', { name: 'Light theme' }).click();
		await expect.poll(() => fading(page)).toBe(true);
		const last = saved(page);
		await system.click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'system');
		await expect(system).toHaveAttribute('aria-pressed', 'true');
		await expect(dark).toHaveAttribute('aria-pressed', 'false');

		// The choices were saved in the order they were made, so the last one is the one kept.
		await last;
		await expect
			.poll(async () => (await page.context().cookies()).find(({ name }) => name === 'theme')?.value)
			.toBe('system');
	});

	test('follows a press slid across it', async ({ page }) => {
		const centre = async (name: string) => {
			const box = (await page.getByRole('button', { name }).boundingBox())!;
			return [box.x + box.width / 2, box.y + box.height / 2] as const;
		};
		const html = page.locator('html');

		await page.mouse.move(...(await centre('Dark theme')));
		await page.mouse.down();
		await page.mouse.move(...(await centre('Light theme')), { steps: 4 });
		await expect(html).toHaveAttribute('data-theme', 'light');
		await page.mouse.move(...(await centre('System theme')), { steps: 4 });
		await expect(html).toHaveAttribute('data-theme', 'system');
		await page.mouse.up();

		// Let go, the pointer no longer takes the theme with it.
		await page.mouse.move(...(await centre('Dark theme')), { steps: 4 });
		await expect(html).toHaveAttribute('data-theme', 'system');
		await expect
			.poll(async () => (await page.context().cookies()).find(({ name }) => name === 'theme')?.value)
			.toBe('system');
	});

	test('follows the device when set to System', async ({ page }) => {
		const html = page.locator('html');
		const dark = await canvas(page);
		await page.getByRole('button', { name: 'Light theme' }).click();
		await expect(html).toHaveAttribute('data-theme', 'light');
		const light = await canvas(page);
		expect(light).not.toBe(dark);

		await page.getByRole('button', { name: 'System theme' }).click();
		await expect(html).toHaveAttribute('data-theme', 'system');
		await page.emulateMedia({ colorScheme: 'light' });
		expect(await canvas(page)).toBe(light);
		await page.emulateMedia({ colorScheme: 'dark' });
		expect(await canvas(page)).toBe(dark);
	});
});

test.describe('the accent picker', () => {
	/** The colour the accent is drawn in: the fill of the hero's link. */
	const accent = (page: Page) =>
		page
			.getByRole('link', { name: 'See what makes it fast' })
			.evaluate((link) => getComputedStyle(link).backgroundColor);

	test('draws the page in the chosen hue, and stays open to try another', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByText('in total')).toBeVisible();
		const html = page.locator('html');
		const palette = page.getByRole('group', { name: 'Accent colour' });
		const sky = await accent(page);

		await page.getByRole('button', { name: 'Accent colour' }).click();
		await expect(palette.getByRole('button', { name: 'Sky' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);

		const rose = palette.getByRole('button', { name: 'Rose' });
		await rose.click();
		await expect(html).toHaveAttribute('data-hue', 'rose');
		await expect(rose).toHaveAttribute('aria-pressed', 'true');
		const drawn = await accent(page);
		expect(drawn).not.toBe(sky);

		// A scene with a hue of its own keeps it.
		const scene = page.locator('[data-scene][data-hue="emerald"]');
		const sceneAccent = () =>
			scene.evaluate((element) => getComputedStyle(element).getPropertyValue('--color-accent'));
		const emerald = await sceneAccent();

		const last = saved(page);
		await palette.getByRole('button', { name: 'Violet' }).click();
		await expect(html).toHaveAttribute('data-hue', 'violet');
		expect(await accent(page)).not.toBe(drawn);
		expect(await sceneAccent()).toBe(emerald);

		// The server renders the saved hue, so the page never shows another one first.
		await last;
		const response = await page.reload();
		expect(await response?.text()).toContain('data-hue="violet"');
	});

	test('works from the keyboard, and gives the focus back when it closes', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByText('in total')).toBeVisible();
		const button = page.getByRole('button', { name: 'Accent colour' });

		await button.focus();
		await page.keyboard.press('Enter');
		// The swatches are in Tailwind's order, so the first two are red and orange.
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'Red' })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'Orange' })).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(page.locator('html')).toHaveAttribute('data-hue', 'orange');

		await page.keyboard.press('Escape');
		await expect(page.getByRole('group', { name: 'Accent colour' })).toBeHidden();
		await expect(button).toBeFocused();
	});
});

test('the header fits a window 320px wide', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await page.goto('/');

	// WCAG 1.4.10 Reflow: nothing to scroll sideways for.
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
	for (const name of ['System theme', 'Light theme', 'Dark theme', 'Accent colour']) {
		const box = (await page.getByRole('button', { name }).boundingBox())!;
		expect(box.x).toBeGreaterThanOrEqual(0);
		expect(box.x + box.width).toBeLessThanOrEqual(320);
		// WCAG 2.5.5 Target Size (Enhanced).
		expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
	}

	// The palette opens inside the window too.
	await page.getByRole('button', { name: 'Accent colour' }).click();
	const palette = (await page.locator('#accent-palette').boundingBox())!;
	expect(palette.x).toBeGreaterThanOrEqual(0);
	expect(palette.x + palette.width).toBeLessThanOrEqual(320);
});

test('every control works from the keyboard, in reading order', async ({ page }) => {
	await page.goto('/');
	// Before the page has hydrated, the theme switch would reload it and lose the focus.
	await expect(page.getByText('in total')).toBeVisible();

	await page.keyboard.press('Tab');
	await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();

	await page.keyboard.press('Tab');
	const pause = page.getByRole('switch', { name: 'Pause animations' });
	await expect(pause).toBeFocused();
	await page.keyboard.press('Space');
	await expect(pause).toBeChecked();

	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'System theme' })).toBeFocused();
	await page.keyboard.press('Tab');
	const light = page.getByRole('button', { name: 'Light theme' });
	await expect(light).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	// The theme changes in place, so the keyboard is still where it was.
	await expect(light).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'Dark theme' })).toBeFocused();

	// The palette is closed, so its swatches are passed over.
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'Accent colour' })).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('link', { name: 'See what makes it fast' })).toBeFocused();

	await page.keyboard.press('Tab');
	const number = page.getByLabel('Number');
	await expect(number).toBeFocused();
	await page.keyboard.type('360');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('status')).toContainText('2 × 2 × 2 × 3 × 3 × 5');
	// The answer arrives in place, so the keyboard is still where it was.
	await expect(number).toBeFocused();

	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'Find its factors' })).toBeFocused();
});

test('a number typed before the scripts arrive is still there when they do', async ({ page }) => {
	await page.route('**/*.js', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 1000));
		await route.continue();
	});
	await page.goto('/', { waitUntil: 'commit' });
	const number = page.getByLabel('Number');
	await number.fill('360');
	// The figures show the page has hydrated.
	await expect(page.getByText('in total')).toBeVisible();
	await expect(number).toHaveValue('360');
});

test('the skip link leads past the header to the page', async ({ page }) => {
	await page.goto('/');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Enter');
	await page.keyboard.press('Tab');
	await expect(page.getByRole('link', { name: 'See what makes it fast' })).toBeFocused();
});

test.describe('with reduced motion', () => {
	test.use({ reducedMotion: 'reduce' });

	test('nothing moves, and the pause switch is hidden', async ({ page }) => {
		await page.goto('/');
		await scrollThroughSections(page);
		expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
		await expect(page.getByRole('switch', { name: 'Pause animations' })).toBeHidden();
	});

	// With reduced motion the page shows its settled state, which is what axe should test.
	test('defaults to dark, switches theme without a flash, and meets WCAG in both themes', async ({
		page
	}) => {
		const html = page.locator('html');
		await page.goto('/');
		await expect(html).toHaveAttribute('data-theme', 'dark');
		await expect(page.getByRole('button', { name: 'Dark theme' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		// With the palette open, so that it is tested too.
		await page.getByRole('button', { name: 'Accent colour' }).click();
		await expectNoAxeViolations(page);
		await page.keyboard.press('Escape');

		const themeSaved = saved(page);
		await page.getByRole('button', { name: 'Light theme' }).click();
		await expect(html).toHaveAttribute('data-theme', 'light');
		await themeSaved;
		await page.getByRole('button', { name: 'Accent colour' }).click();
		await expectNoAxeViolations(page);

		// The server renders the saved theme, so the page never shows the wrong one first.
		const response = await page.reload();
		expect(await response?.text()).toContain('<html lang="en" data-theme="light" data-hue="sky">');
	});

	test('the theme still fades, and the thumb does not slide', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByText('in total')).toBeVisible();

		await page.getByRole('button', { name: 'Light theme' }).click();
		// A fade is a change of colour. The thumb's layer has no movement to make at any point of it.
		await expect.poll(() => fading(page)).toBe(true);
		expect(await sliding(page)).toBe(false);
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	});

	// Every hue the picker offers, besides the one the page starts in, which is tested above.
	for (const hue of HUES.filter((hue) => hue !== DEFAULT_HUE)) {
		test(`meets WCAG in both themes when drawn in ${hue}`, async ({ page }) => {
			await page.goto('/');
			await expect(page.getByText('in total')).toBeVisible();
			await page.getByRole('button', { name: 'Accent colour' }).click();
			await page.getByRole('button', { name: hue, exact: true }).click();
			await expect(page.locator('html')).toHaveAttribute('data-hue', hue);
			await expectNoAxeViolations(page);

			await page.getByRole('button', { name: 'Light theme' }).click();
			await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
			await expectNoAxeViolations(page);
		});
	}
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the theme switch still works', async ({ page }) => {
		await page.goto('/');
		for (const theme of ['Light', 'System', 'Dark']) {
			const segment = page.getByRole('button', { name: `${theme} theme` });
			await segment.click();
			await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
			await expect(segment).toHaveAttribute('aria-pressed', 'true');
		}
	});

	test('the accent picker still works', async ({ page }) => {
		await page.goto('/');
		await page.getByRole('button', { name: 'Accent colour' }).click();
		await page.getByRole('button', { name: 'Teal' }).click();
		await expect(page.locator('html')).toHaveAttribute('data-hue', 'teal');

		// The page came back with the palette closed, and the chosen swatch marked in it.
		await page.getByRole('button', { name: 'Accent colour' }).click();
		await expect(page.getByRole('button', { name: 'Teal' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
	});

	test('the pause switch still works', async ({ page }) => {
		await page.goto('/');
		const pulse = page.locator('[data-scene] svg .pulse').first();
		const playState = () =>
			pulse.evaluate((element) => getComputedStyle(element).animationPlayState);
		expect(await playState()).toBe('running');
		await page.getByRole('switch', { name: 'Pause animations' }).check();
		expect(await playState()).toBe('paused');
	});
});
