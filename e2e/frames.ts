import type { Page } from '@playwright/test';

/** Headless Chromium draws nothing until a frame is asked for. */
export const nextFrame = (page: Page) =>
	page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));

/** Records every layout shift from the page's first frame. Call it before the page loads. */
export const recordShifts = (page: Page) =>
	page.addInitScript(() => {
		const shifts: number[] = [];
		new PerformanceObserver((list) => {
			for (const entry of list.getEntries()) {
				shifts.push((entry as PerformanceEntry & { value: number }).value);
			}
		}).observe({ type: 'layout-shift', buffered: true });
		Object.assign(window, { shifts });
	});

export const recordedShifts = (page: Page) =>
	page.evaluate(() => (window as unknown as { shifts: number[] }).shifts);
