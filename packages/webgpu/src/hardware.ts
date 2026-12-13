import type { Tier } from './quality.ts';

/** What is known of the machine before anything is drawn. */
export type Hardware = {
	/** The GPU, in the adapter's own words, such as "amd rdna-3". */
	gpu: string;
	/** The level the tuner starts from. It is a guess, which the tuner corrects by measuring. */
	tier: Tier;
	/**
	 * The time a frame has, in milliseconds: the display's frame interval, or, on a display that
	 * is faster than sixty frames a second, as many of its frames as fit in a sixtieth of a second.
	 * Past sixty frames a second, a scene's detail is worth more than its frame rate. It is a whole
	 * number of the display's frames because the engine draws one frame in each (see engine.ts).
	 */
	frameBudget: number;
};

/** Which of the machine's GPUs is asked for. The engine asks as the probe did. */
export const ADAPTER: GPURequestAdapterOptions = { powerPreference: 'high-performance' };

/**
 * The display's frame interval, from the page's first few animation frames. A page that is still
 * loading misses most of them, and the time from one it is given to the next is then several of
 * the display's intervals. So the interval is the shortest time that comes more than once or
 * twice: the third shortest, and the mean of those near it, since the browser gives a frame's
 * time to a tenth of a millisecond, which is a fortieth of a fast display's interval.
 */
async function measureFrameInterval() {
	const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
	const intervals: number[] = [];
	let last = await frame();
	while (intervals.length < 9) {
		const now = await frame();
		intervals.push(now - last);
		last = now;
	}
	const short = intervals.sort((a, b) => a - b)[2];
	const near = intervals.filter((interval) => Math.abs(interval - short) < short / 8);
	return near.reduce((sum, interval) => sum + interval, 0) / near.length;
}

/**
 * Asks the browser for the machine's fastest GPU, and fails, saying why, where WebGPU can't run.
 * There is no WebGL path to fall back on.
 *
 * This module imports none of the engine, so a page can ask first and fetch the engine only for
 * a machine that can use it.
 *
 * The starting tier is read from what the adapter says of itself, which is little: enough to tell
 * software rendering, phones and integrated graphics from the rest. The tuner finds the level the
 * machine can really hold.
 */
export async function probeHardware(): Promise<Hardware> {
	if (!navigator.gpu) {
		throw new Error('This browser does not support WebGPU.');
	}
	const [adapter, frameInterval] = await Promise.all([
		navigator.gpu.requestAdapter(ADAPTER),
		measureFrameInterval()
	]);
	if (!adapter) {
		throw new Error('WebGPU is supported, but no GPU on this machine can run it.');
	}

	const { vendor, architecture, isFallbackAdapter } = adapter.info;
	let tier: Tier = 'high';
	if (isFallbackAdapter || /Mobile/.test(navigator.userAgent)) tier = 'low';
	else if (!['nvidia', 'amd', 'apple'].includes(vendor)) tier = 'medium';

	// How many of the display's frames fit in a sixtieth of a second. On a display of 60, 120 or 240
	// frames a second that is a whole number, and one measured a little short of it would be taken
	// for one fewer: four frames of 240 for three, and a frame asked for every 12.5 ms where one
	// every 16.7 was meant. So within a twentieth of a whole number, it is that number.
	const fit = 1000 / 60 / frameInterval;
	const whole = Math.round(fit);

	return {
		gpu: `${vendor} ${architecture}`.trim() || 'Unknown GPU',
		tier,
		frameBudget:
			Math.abs(fit - whole) < whole / 20 ? 1000 / 60 : frameInterval * Math.max(Math.floor(fit), 1)
	};
}
