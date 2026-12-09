import { WebGPUCacheRenderPipeline } from '@babylonjs/core/Engines/WebGPU/webgpuCacheRenderPipeline.js';
import type { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine.js';
import type { Hardware } from './hardware.ts';
import type { Tier } from './quality.ts';

/** A tier, and the fraction of the display's pixels it is drawn at along each axis. */
export type Level = { tier: Tier; scale: number };

/** One second of frames, as the tuner measured it. Times are in milliseconds. */
export type Reading = {
	level: Level;
	/** The average time from one frame to the next. */
	interval: number;
	/** The average time the GPU spent on a frame, where the GPU can be timed. */
	gpu?: number;
};

/**
 * The levels the tuner moves between, cheapest first. A tier gives up some resolution before it
 * gives up its effects, and the lowest tier gives up the most.
 */
const LEVELS: Level[] = [
	{ tier: 'low', scale: 0.5 },
	{ tier: 'low', scale: 0.7 },
	{ tier: 'low', scale: 1 },
	{ tier: 'medium', scale: 0.8 },
	{ tier: 'medium', scale: 1 },
	{ tier: 'high', scale: 0.8 },
	{ tier: 'high', scale: 1 },
	{ tier: 'ultra', scale: 1 }
];

/** The pixels of the canvas that the probe's guess at a tier is made for: about 1500 by 1000. */
const ORDINARY = 1.5e6;

const WINDOW = 1000;
/**
 * Windows left unjudged after a change of level, while targets are rebuilt. However long the
 * shaders then take to compile, the frames drawn off stage meanwhile (see effects.ts) aren't
 * judged either.
 */
const SETTLE = 2;

/**
 * Holds the scene at the highest level the machine draws within the time a frame has
 * (see hardware.ts).
 *
 * It judges one second of frames at a time. Two seconds over the frame time, and it steps down.
 * With room to spare, it steps up. A level that fails before it has held for a second, on the
 * way down as on the way up, is never climbed to again, so it can't swing between two levels.
 *
 * Where the GPU can be timed (the `timestamp-query` feature), room to spare is measured: the
 * frame took under half its time, or under a third where the step up is to the next tier, whose
 * effects can cost more than twice the last's. Where it can't, a frame rate that holds says only
 * that the level fits, not by how much, so the tuner waits longer and then tries.
 *
 * It starts from the probe's tier, and a level lower for each time the canvas has twice the pixels
 * of an ordinary one, since a frame's cost grows with them. A start that is too low is drawn
 * smoothly while the tuner climbs from it, and one that is too high is not.
 *
 * `apply` is called with the starting level, and again at each change.
 *
 * Returns `stop`, which stops the tuner, and `excuse`. A scene that moves a part of itself for a
 * while draws frames that cost more than its others, and a change of level then would hold the
 * part still for longer than a lower level would mend. It calls `excuse` in each such frame, and
 * the second that frame falls in is not judged.
 */
export function autoTune(
	engine: WebGPUEngine,
	{ tier, frameBudget }: Hardware,
	apply: (level: Level) => void,
	report?: (reading: Reading) => void
) {
	const timed = engine.enabledExtensions.includes('timestamp-query');
	if (timed) engine.captureGPUFrameTime(true);
	const patience = timed ? 2 : 5;

	const canvas = engine.getRenderingCanvas();
	const pixels = (canvas?.clientWidth ?? 0) * (canvas?.clientHeight ?? 0) * devicePixelRatio ** 2;
	let rung = Math.max(
		LEVELS.findLastIndex((level) => level.tier === tier) - Math.max(Math.round(Math.log2(pixels / ORDINARY)), 0),
		0
	);
	let ceiling = LEVELS.length - 1;
	// The current level hasn't yet held for a second.
	let unproven = true;
	let settling = SETTLE;
	let over = 0;
	let under = 0;
	let frames = 0;
	let since = performance.now();

	const step = (by: number) => {
		rung += by;
		unproven = true;
		settling = SETTLE;
		over = under = 0;
		apply(LEVELS[rung]);
	};

	// A hidden page draws no frames, and the wait is not a slow frame.
	const restart = () => {
		frames = 0;
		since = performance.now();
	};
	document.addEventListener('visibilitychange', restart);

	const observer = engine.onEndFrameObservable.add(() => {
		frames++;
		const now = performance.now();
		if (now - since < WINDOW) return;
		const interval = (now - since) / frames;
		restart();

		// Nanoseconds, averaged over the last second.
		const gpu = timed ? engine.getGPUFrameTimeCounter().lastSecAverage / 1e6 : undefined;
		report?.({ level: LEVELS[rung], interval, gpu });

		const compiling =
			!engine.areAllEffectsReady() || WebGPUCacheRenderPipeline.NumPendingPipelines > 0;
		if (settling > 0 || compiling) {
			settling = Math.max(settling - 1, 0);
			return;
		}

		if (interval > frameBudget * 1.2 || (gpu !== undefined && gpu > frameBudget * 0.85)) {
			over++;
			under = 0;
		} else {
			over = 0;
			unproven = false;
			const spare = LEVELS[rung + 1]?.tier === LEVELS[rung].tier ? 1 / 2 : 1 / 3;
			under = gpu === undefined || gpu < frameBudget * spare ? under + 1 : 0;
		}

		if (over >= 2 && rung > 0) {
			if (unproven) ceiling = rung - 1;
			step(-1);
		} else if (under >= patience && rung < ceiling) {
			step(1);
		}
	});

	apply(LEVELS[rung]);

	return {
		excuse() {
			// The window now being measured is left unjudged, as one after a change of level is.
			settling = Math.max(settling, 1);
		},
		stop() {
			document.removeEventListener('visibilitychange', restart);
			engine.onEndFrameObservable.remove(observer);
			if (timed) engine.captureGPUFrameTime(false);
		}
	};
}
