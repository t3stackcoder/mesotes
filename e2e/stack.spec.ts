import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// An independent check of the Rust service's answer.
function primeFactors(n: number): number[] {
	const factors: number[] = [];
	for (let divisor = 2; divisor * divisor <= n; divisor++) {
		for (; n % divisor === 0; n /= divisor) factors.push(divisor);
	}
	if (n > 1) factors.push(n);
	return factors;
}

test('factorizes through web, api, compute, postgres and redis, and meets WCAG', async ({
	page
}) => {
	// A random 12-digit number misses Redis and Postgres, so the first request
	// reaches the Rust service even on a stack that has run this test before.
	const n = 100_000_000_000 + Math.floor(Math.random() * 900_000_000_000);
	const status = page.getByRole('status');
	const factorize = page.getByRole('button', { name: 'Factorize' });

	await page.goto('/');
	await page.getByLabel('Number').fill(String(n));
	await factorize.click();
	await expect(status.getByText(primeFactors(n).join(' × '), { exact: true })).toBeVisible();
	await expect(status.getByText('Computed by the Rust service')).toBeVisible();

	// The API saved the answer to Postgres and Redis, so Redis answers the repeat.
	await factorize.click();
	await expect(status.getByText('Served from the Redis cache')).toBeVisible();

	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag2aaa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.analyze();
	expect(violations).toEqual([]);
});
