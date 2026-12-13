import { framesDrawn, openWheel, type Frame } from './stage.ts';

/*
 * Plays the wheel apart and back together, twice, and says how the frames of each play came: how
 * many, how many came late, and the GPU's time and the page's for a frame. With `pnpm dev` running:
 *
 *   node e2e/wheel/play.ts [level] [--window | <canvas width> <canvas height>]
 *
 * `--window` plays it in a maximised window, which is where a visitor sees it. A frame is late
 * that comes more than one and a half sixtieths of a second after the one before it.
 */

const args = process.argv.slice(2);
const window = args.includes('--window');
const [level, width, height] = args.filter((arg) => arg !== '--window');
const canvas: [number, number] | undefined = width && height ? [Number(width), Number(height)] : undefined;

const { browser, page, errors } = await openWheel({ level, window, canvas, motion: true });
const size = await page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => `${canvas.width} by ${canvas.height}`);
console.log(`A canvas of ${size}. ${(await page.getByRole('status').textContent())?.replace(/\s+/g, ' ').trim()}`);

/** The value a share of the way up a list, once it is sorted. */
const at = (list: number[], share: number) => list.toSorted((a, b) => a - b)[Math.min(Math.floor(list.length * share), list.length - 1)];
const mean = (list: number[]) => list.reduce((sum, each) => sum + each, 0) / list.length;

for (const press of ['Forward', 'Reverse', 'Forward', 'Reverse']) {
	await framesDrawn(page);
	await page.getByRole('button', { name: press, exact: true }).click();
	// A play takes ten seconds, and waits up to half a second for the GPU to be at its pace.
	await page.waitForTimeout(11_500);
	// The frames the wheel moved in: each is one whose amount apart is not the last one's.
	const frames = (await framesDrawn(page)).filter((frame) => frame.onStage);
	const moved = frames.flatMap((frame, index) => (index > 0 && frame.apart !== frames[index - 1].apart ? [index] : []));
	const play = frames.slice(moved[0] - 1, moved[moved.length - 1] + 1);
	const gaps = play.slice(1).map((frame, index) => frame.at - play[index].at);
	const late = gaps.filter((gap) => gap > 1.5 * (1000 / 60));
	const [gpu, own] = (['gpu', 'page'] as const).map((key) => play.slice(1).map((frame: Frame) => frame[key]));
	console.log(
		`${press.padEnd(8)} ${gaps.length} frames, ${late.length} late` +
			(late.length ? ` (${late.map((gap) => `${gap.toFixed(0)} ms`).join(', ')})` : '') +
			`. GPU: ${mean(gpu).toFixed(1)} ms, 95 in 100 under ${at(gpu, 0.95).toFixed(1)}.` +
			` Page: ${at(own, 0.5).toFixed(1)} ms, 95 in 100 under ${at(own, 0.95).toFixed(1)}, ${Math.max(...own).toFixed(1)} at most.`
	);
}
await browser.close();
if (errors.length) throw new Error(errors.join('\n'));
