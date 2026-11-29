import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from './axe.ts';

/**
 * The most compressed JavaScript the landing page may load, in bytes. The
 * framework is about 40 KB of it and the page about 4 KB.
 */
const SCRIPT_BUDGET = 45 * 1024;

/** Headless Chromium draws nothing until a frame is asked for. */
const nextFrame = (page: Page) =>
	page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));

async function scrollThroughSections(page: Page) {
	for (const section of await page.locator('main section').all()) {
		await section.scrollIntoViewIfNeeded();
		await nextFrame(page);
		await nextFrame(page);
	}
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
	await page.getByRole('button', { name: 'Switch to light theme' }).focus();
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

test('the page stays inside its performance budget', async ({ page }) => {
	await page.addInitScript(() => {
		const shifts: number[] = [];
		new PerformanceObserver((list) => {
			for (const entry of list.getEntries()) {
				shifts.push((entry as PerformanceEntry & { value: number }).value);
			}
		}).observe({ type: 'layout-shift', buffered: true });
		Object.assign(window, { shifts });
	});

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

	expect(await page.evaluate(() => (window as unknown as { shifts: number[] }).shifts)).toEqual([]);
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

test('the theme switch cross-fades', async ({ page }) => {
	const fading = () =>
		page.evaluate(() =>
			document
				.getAnimations()
				.some(
					(animation) =>
						(animation.effect as KeyframeEffect).pseudoElement === '::view-transition-new(root)'
				)
		);

	await page.goto('/');
	// Before the page has hydrated, the switch is a plain form post with no fade.
	await expect(page.getByText('in total')).toBeVisible();
	await page.getByRole('button', { name: 'Switch to light theme' }).click();
	await expect.poll(fading).toBe(true);
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	await expect.poll(fading).toBe(false);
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
	await expect(page.getByRole('button', { name: 'Switch to light theme' })).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	await expect(page.getByRole('button', { name: 'Switch to dark theme' })).toBeFocused();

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
		await expectNoAxeViolations(page);

		const saved = page.waitForResponse((response) => response.url().endsWith('/theme'));
		await page.getByRole('button', { name: 'Switch to light theme' }).click();
		await expect(html).toHaveAttribute('data-theme', 'light');
		await saved;
		await expectNoAxeViolations(page);

		// The server renders the saved theme, so the page never shows the wrong one first.
		const response = await page.reload();
		expect(await response?.text()).toContain('<html lang="en" data-theme="light">');
	});
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the theme switch still works', async ({ page }) => {
		await page.goto('/');
		await page.getByRole('button', { name: 'Switch to light theme' }).click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
		await page.getByRole('button', { name: 'Switch to dark theme' }).click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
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
