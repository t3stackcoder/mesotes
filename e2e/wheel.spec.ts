import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from './axe.ts';

/**
 * The page at /wheel puts the WebGPU helpers (apps/web/src/lib/webgpu) under pressure,
 * but only on a machine with a GPU, and the browser these tests run in is given none. What is
 * held to here is the other half of having no WebGL to fall back on: a visitor who can't be
 * shown the wheel is told why, and is sent none of the engine.
 */

const WHEEL = '/wheel';

/**
 * The most compressed JavaScript such a visitor may be sent, in bytes. It leaves room for the
 * framework and the page, and for none of the engine, which is ten times that.
 */
const SCRIPT_BUDGET = 64 * 1024;

/** Makes the browser one with no WebGPU, or one that has it and no GPU to run it on. */
const withoutGPU = (page: Page, supported: boolean) =>
	page.addInitScript((supported) => {
		const gpu = supported ? { requestAdapter: async () => null } : undefined;
		Object.defineProperty(Navigator.prototype, 'gpu', { get: () => gpu });
	}, supported);

async function expectToldWhy(page: Page, reason: string) {
	await page.goto(WHEEL);
	await expect(page.getByRole('alert')).toHaveText(`The wheel can't be drawn. ${reason}`);
	await expect(page.locator('canvas')).toHaveCount(0);
	await expectNoAxeViolations(page);

	// Nothing more is on its way.
	await page.waitForLoadState('networkidle');
	const scriptBytes = await page.evaluate(() =>
		(performance.getEntriesByType('resource') as PerformanceResourceTiming[])
			.filter((file) => new URL(file.name).pathname.endsWith('.js'))
			.reduce((total, file) => total + file.encodedBodySize, 0)
	);
	expect(scriptBytes).toBeGreaterThan(0);
	expect(scriptBytes).toBeLessThanOrEqual(SCRIPT_BUDGET);
}

test('a browser without WebGPU is told so, and is not sent the engine', async ({ page }) => {
	await withoutGPU(page, false);
	await expectToldWhy(page, 'This browser does not support WebGPU.');
});

test('a machine with no GPU for WebGPU is told so, and is not sent the engine', async ({
	page
}) => {
	await withoutGPU(page, true);
	await expectToldWhy(page, 'WebGPU is supported, but no GPU on this machine can run it.');
});
