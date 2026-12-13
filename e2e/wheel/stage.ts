import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';

/*
 * What the wheel's own checks are made with (see views.ts, compare.ts and play.ts): the page at
 * /wheel in the installed Chrome, which draws with the machine's GPU, where the browser of the
 * e2e tests is given none. The page is the one `pnpm dev` serves, a module at a time, so the
 * stage's module is given a handle on its way to the browser, and nothing in the app is there
 * for these scripts.
 */

/** Where `pnpm dev` serves the web app. */
const DEV = 'http://localhost:5173';

/** A frame the stage drew. */
export type Frame = {
	/** When the frame was shown from, as the browser gave it, in milliseconds. */
	at: number;
	/** The GPU's time for it, and the page's, in milliseconds. */
	gpu: number;
	page: number;
	/** How far apart the wheel was, from 0 to 1. */
	apart: number;
	/** Whether it was drawn to the canvas, and not off stage while effects were made. */
	onStage: boolean;
};

/** What of the stage the scripts reach, of the engine, scene and camera that Babylon gives it. */
type Handle = {
	engine: {
		getGPUFrameTimeCounter(): { total: number; count: number };
		areAllEffectsReady(): boolean;
	};
	scene: { onAfterRenderObservable: { add(each: () => void): unknown; remove(each: unknown): void } };
	camera: {
		alpha: number;
		beta: number;
		radius: number;
		lowerRadiusLimit: number;
		upperRadiusLimit: number;
		target: { z: number };
		outputRenderTarget: unknown;
	};
	casters: { mesh: { getTotalIndices(): number } };
	frames: Frame[];
	go(to: number, pace: number): void;
	readonly apart: number;
	readonly moving: boolean;
};
declare global {
	var wheelStage: Handle;
}

/**
 * Put before the page's own scripts. The wheel's textures are made with random numbers, which
 * are the same from one visit to the next here, so that two pictures of one wheel are the same.
 */
const SEED = `<script>
{
	let seed = 12345;
	Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
}
</script>`;

/** Where the handle goes into the stage's module, and the handle: it also keeps every frame drawn. */
const ANCHOR = 'let settled = false;';
const HANDLE = `{
	const frames = [];
	const gpu = engine.getGPUFrameTimeCounter();
	let began = 0;
	engine.onBeginFrameObservable.add(() => (began = performance.now()));
	scene.onAfterRenderObservable.add(() =>
		frames.push({
			at: Number(document.timeline.currentTime),
			gpu: gpu.current / 1e6,
			page: performance.now() - began,
			apart,
			onStage: !camera.outputRenderTarget
		})
	);
	globalThis.wheelStage = {
		engine, scene, camera, casters, frames,
		go: (to, pace) => go(to, pace),
		get apart() { return apart; },
		get moving() { return way !== undefined; }
	};
}
`;

/** The installed Chrome, with no window. */
export const launch = (window = false) =>
	chromium.launch({ channel: 'chrome', headless: !window, args: window ? ['--start-maximized'] : [] });

/**
 * Opens the wheel at a pinned level, and resolves once it is shown. Its canvas is `canvas` pixels,
 * or with `window`, as large as a maximised window on this display gives it. The camera stands
 * still unless `motion` is asked for.
 */
export async function openWheel({
	level = 'ultra@1',
	canvas = [1920, 1080] as [width: number, height: number],
	window = false,
	motion = false
} = {}) {
	const browser = await launch(window);
	const context = await browser.newContext({
		viewport: window ? null : { width: canvas[0], height: canvas[1] },
		reducedMotion: motion ? 'no-preference' : 'reduce'
	});
	const page = await context.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	// Chrome keeps an automated page from the dev server's socket, which is there to reload the page
	// when a file changes. What Vite's own script says of that is not the wheel's error.
	page.on('console', (message) => {
		if (message.type() === 'error' && !message.location().url.includes('/@vite/client')) errors.push(message.text());
	});

	await page.route(`${DEV}/wheel?*`, async (route) => {
		const response = await route.fetch();
		await route.fulfill({ response, body: (await response.text()).replace('<head>', `<head>${SEED}`) });
	});
	await page.route('**/routes/wheel/stage.ts*', async (route) => {
		const response = await route.fetch();
		const body = await response.text();
		if (!body.includes(ANCHOR)) throw new Error(`stage.ts has no "${ANCHOR}" for the handle to go before.`);
		await route.fulfill({ response, body: body.replace(ANCHOR, HANDLE + ANCHOR) });
	});

	await page.goto(`${DEV}/wheel?level=${level}`);
	const shown = page.getByRole('group', { name: 'Exploded view' });
	const failed = page.getByRole('alert');
	await shown.or(failed).waitFor({ timeout: 120_000 });
	if (await failed.isVisible()) throw new Error((await failed.textContent()) ?? 'The wheel was not drawn.');
	if (!window) {
		// The page's header and its scrollbar take some of the viewport, which is made larger by as much.
		const box = (await page.locator('canvas').boundingBox())!;
		await page.setViewportSize({
			width: 2 * canvas[0] - Math.round(box.width),
			height: 2 * canvas[1] - Math.round(box.height)
		});
	}
	await settle(page);
	return { browser, page, errors };
}

/** Waits until the wheel has been drawn on stage for half a second with nothing left to compile. */
export const settle = (page: Page) =>
	page.evaluate(
		() =>
			new Promise<void>((settled) => {
				const { engine, scene, camera } = wheelStage;
				let whole = 0;
				const each = scene.onAfterRenderObservable.add(() => {
					whole = engine.areAllEffectsReady() && !camera.outputRenderTarget ? whole + 1 : 0;
					if (whole < 30) return;
					scene.onAfterRenderObservable.remove(each);
					settled();
				});
			})
	);

/** Where the camera stands, and how far apart the wheel is. What is not given stays as it is. */
export type View = { apart?: number; alpha?: number; beta?: number; radius?: number; target?: number };

/** Takes the wheel apart by an amount, at once, and stands the camera where the view says. */
export async function look(page: Page, view: View) {
	await page.evaluate(
		({ apart, alpha, beta, radius, target }) =>
			new Promise<void>((placed) => {
				if (apart !== undefined && apart !== wheelStage.apart) wheelStage.go(apart, Infinity);
				// The stage places the wheel in the next frame it draws, and turns the camera as it
				// does. So the camera is stood once the wheel has arrived.
				const stand = () => {
					if (wheelStage.moving) return requestAnimationFrame(stand);
					const { camera } = wheelStage;
					if (alpha !== undefined) camera.alpha = alpha;
					if (beta !== undefined) camera.beta = beta;
					if (radius !== undefined) {
						camera.lowerRadiusLimit = Math.min(camera.lowerRadiusLimit, radius);
						camera.upperRadiusLimit = Math.max(camera.upperRadiusLimit, radius);
						camera.radius = radius;
					}
					if (target !== undefined) camera.target.z = target;
					placed();
				};
				requestAnimationFrame(stand);
			}),
		view
	);
	await settle(page);
}

/** Saves the canvas as it is on the page, without what the page lays over it. */
export async function picture(page: Page, path: string) {
	mkdirSync(dirname(path), { recursive: true });
	await page.addStyleTag({ content: '[role=status], [role=group] { visibility: hidden !important }' });
	const box = (await page.locator('canvas').boundingBox())!;
	// The header's border lies over the canvas's first row, which is left out.
	await page.screenshot({ path, clip: { x: box.x, y: box.y + 1, width: box.width, height: box.height - 1 } });
}

/** The GPU's mean time for a frame over `duration` milliseconds, in milliseconds. A pinned level is drawn in every frame. */
export const gpuTime = (page: Page, duration: number) =>
	page.evaluate(
		(duration) =>
			new Promise<number>((timed) => {
				const counter = wheelStage.engine.getGPUFrameTimeCounter();
				const [total, count] = [counter.total, counter.count];
				setTimeout(() => timed((counter.total - total) / (counter.count - count) / 1e6), duration);
			}),
		duration
	);

/** The frames drawn since this was last called. */
export const framesDrawn = (page: Page) => page.evaluate(() => wheelStage.frames.splice(0));

/** How many triangles a lamp's shadows are drawn from. */
export const casterTriangles = (page: Page) => page.evaluate(() => wheelStage.casters.mesh.getTotalIndices() / 3);

/**
 * Compares two pictures: the share of their pixels that differ by more than 2 levels of 255 in
 * any colour, and the most any differs by. With `shown`, saves a picture of where: green where
 * the second is lighter and red where it is darker, eight times over.
 */
export async function compare(browser: Browser, first: string, second: string, shown?: string) {
	const page = await browser.newPage();
	const result = await page.evaluate(
		async (files) => {
			const [before, after] = await Promise.all(
				files.map(async (file) => {
					const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${file}`)).blob());
					const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
					context.drawImage(bitmap, 0, 0);
					return context.getImageData(0, 0, bitmap.width, bitmap.height);
				})
			);
			if (before.width !== after.width || before.height !== after.height) return undefined;
			const where = new ImageData(before.width, before.height);
			let [differ, most] = [0, 0];
			for (let pixel = 0; pixel < before.data.length; pixel += 4) {
				const by = [0, 1, 2].map((colour) => after.data[pixel + colour] - before.data[pixel + colour]);
				const far = Math.max(...by.map(Math.abs));
				if (far > 2) differ++;
				most = Math.max(most, far);
				const lighter = (by[0] + by[1] + by[2]) / 3;
				where.data[pixel] = Math.min(Math.max(-lighter * 8, 0), 255);
				where.data[pixel + 1] = Math.min(Math.max(lighter * 8, 0), 255);
				where.data[pixel + 3] = 255;
			}
			const canvas = new OffscreenCanvas(before.width, before.height);
			canvas.getContext('2d')!.putImageData(where, 0, 0);
			const png = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
			return { differ: differ / (before.width * before.height), most, png: Array.from(png) };
		},
		[first, second].map((file) => readFileSync(file).toString('base64'))
	);
	await page.close();
	if (!result) throw new Error(`${first} and ${second} are not the same size.`);
	if (shown) writeFileSync(shown, Uint8Array.from(result.png));
	return { differ: result.differ, most: result.most };
}
