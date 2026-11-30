import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from './axe.ts';
import { compose } from './compose.ts';

/**
 * These tests ask the stack through the landing page's form, which reports
 * where each answer came from and how long the stack took to give it.
 */

// The page's figures fade in after it has loaded. With reduced motion they
// don't, so axe can't catch them part way and read a contrast they never rest at.
test.use({ reducedMotion: 'reduce' });

// An independent check of the Rust service's answer.
function primeFactors(n: number): number[] {
	const factors: number[] = [];
	for (let divisor = 2; divisor * divisor <= n; divisor++) {
		for (; n % divisor === 0; n /= divisor) factors.push(divisor);
	}
	if (n > 1) factors.push(n);
	return factors;
}

/**
 * A random 12-digit number misses Redis and Postgres, so the first request
 * for it reaches the Rust service even on a stack that has run these tests
 * before. It is also large enough to be heavy work there.
 */
const unasked = () => 100_000_000_000 + Math.floor(Math.random() * 900_000_000_000);

/** Asks for the factors of `n`, and returns how long the stack took, in milliseconds. */
async function ask(page: Page, n: number, source: string): Promise<number> {
	const status = page.getByRole('status');
	await page.getByLabel('Number').fill(String(n));
	await page.getByRole('button', { name: 'Find its factors' }).click();
	await expect(status).toContainText(`The prime factors of ${n}`);
	await expect(status).toContainText(primeFactors(n).join(' × '));
	const took = status.getByText(source).locator('strong');
	await expect(took).toHaveText(/^\s*(Under 1|\d+) ms\s*$/);
	return parseInt((await took.innerText()).replace('Under 1', '0'));
}

test('works an answer out once, then answers from memory, and meets WCAG', async ({ page }) => {
	const n = unasked();
	await page.goto('/');
	await ask(page, n, 'to work it out fresh');
	// The API saved the answer to Postgres and Redis, so Redis answers the repeat.
	await ask(page, n, 'to answer from fast memory');
	await expectNoAxeViolations(page);

	// A small number is light work, which the Rust service does in place.
	const small = 2 + Math.floor(Math.random() * 1_000_000_000);
	await page.getByLabel('Number').fill(String(small));
	await page.getByRole('button', { name: 'Find its factors' }).click();
	await expect(page.getByRole('status')).toContainText(primeFactors(small).join(' × '));
});

test('says what is wrong with a number it cannot take', async ({ page }) => {
	await page.goto('/');
	const number = page.getByLabel('Number');
	await number.fill('1');
	await number.press('Enter');
	await expect(page.getByRole('status')).toHaveText(
		'Enter a whole number from 2 to 9007199254740991.'
	);
	await expect(number).toHaveAccessibleDescription(/Enter a whole number from 2/);
	await expectNoAxeViolations(page);
});

test('still answers without Redis, in under a second, and starts without it', async ({ page }) => {
	const n = unasked();
	await page.goto('/');
	await ask(page, n, 'to work it out fresh');

	compose('stop', 'redis');
	try {
		// Postgres still holds the answer, and new answers are still worked out.
		expect(await ask(page, n, 'to answer from permanent memory')).toBeLessThan(1000);
		expect(await ask(page, unasked(), 'to work it out fresh')).toBeLessThan(1000);

		// Until the restarted API is listening, the page reports that the service is unavailable.
		compose('restart', 'api');
		await expect(() => ask(page, n, 'to answer from permanent memory')).toPass();
	} finally {
		compose('up', '--detach', '--wait', 'redis');
	}

	// The API finds Redis again by itself: the first ask refills it, and the second reads it.
	await expect(async () => {
		await ask(page, n, 'to answer from');
		await ask(page, n, 'to answer from fast memory');
	}).toPass();
});

test('without JavaScript, the answer comes back at the form', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	const n = unasked();
	await page.goto('/');
	await ask(page, n, 'to work it out fresh');
	await expect(page.getByRole('heading', { name: 'Ask it something hard.' })).toBeInViewport();
	await expect(page.getByLabel('Number')).toHaveValue(String(n));
	await context.close();
});

test('only the web app has a door to the outside', () => {
	const published = compose('ps', '--format', 'json')
		.trim()
		.split('\n')
		.map((line) => JSON.parse(line) as { Service: string; Publishers: { PublishedPort: number }[] })
		.filter((container) => container.Publishers.some((port) => port.PublishedPort > 0))
		.map((container) => container.Service);
	expect(published).toEqual(['web']);
});
