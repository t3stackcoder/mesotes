import type { Tier } from './quality.ts';

/** What is known of the machine before anything is drawn. */
export type Hardware = {
	/** The GPU, in the adapter's own words, such as "amd rdna-3". */
	gpu: string;
	/** The level the tuner starts from. It is a guess, which the tuner corrects by measuring. */
	tier: Tier;
	/**
	 * The time a frame has, in milliseconds: the display's frame interval, or a sixtieth of a
	 * second on a display that is faster. Past sixty frames a second, a scene's detail is worth
	 * more than its frame rate.
	 */
	frameBudget: number;
};

/** Which of the machine's GPUs is asked for. The engine asks as the probe did. */
export const ADAPTER: GPURequestAdapterOptions = { powerPreference: 'high-performance' };

/** The display's frame interval: the median of a few animation frames, taken before any are busy. */
async function measureFrameInterval() {
	const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
	const intervals: number[] = [];
	let last = await frame();
	while (intervals.length < 9) {
		const now = await frame();
		intervals.push(now - last);
		last = now;
	}
	return intervals.sort((a, b) => a - b)[4];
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

	return {
		gpu: `${vendor} ${architecture}`.trim() || 'Unknown GPU',
		tier,
		frameBudget: Math.max(frameInterval, 1000 / 60)
	};
}
