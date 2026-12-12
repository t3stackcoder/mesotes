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

/** How long the tuner judges at a time, in milliseconds: while it finds its first level, and after. */
const [FIRST_WINDOW, WINDOW] = [320, 1000];
/**
 * Windows left unjudged once a level's shaders are compiled, while targets are rebuilt and the
 * GPU's times for the frames before come in: while the first level is found, and after. The frames
 * drawn off stage while the shaders compile (see effects.ts) aren't judged either.
 */
const [FIRST_SETTLE, SETTLE] = [1, 2];

/**
 * Where the browser keeps, from one visit to the next, how many levels above the tuner's guess
 * the machine's level was found. A browser that keeps nothing for a site refuses with an error,
 * and the tuner then starts from its guess on every visit.
 */
const FOUND_ABOVE = 'tuner-found-above';
/** How many levels above the guess the machine's level was last found, if the browser has kept it. */
const recall = () => {
	try {
		const above = localStorage.getItem(FOUND_ABOVE);
		return above === null ? undefined : Number(above) || 0;
	} catch {
		return undefined;
	}
};
const remember = (above: number) => {
	try {
		localStorage.setItem(FOUND_ABOVE, String(above));
	} catch {
		// Nothing is kept, and the next visit starts from the guess.
	}
};

/**
 * Where the tuner starts: the rung it guesses at for a probe's tier (see `autoTune`), the rung it
 * starts on, and whether that is where the machine's level was found on an earlier visit.
 */
function startFor(engine: WebGPUEngine, tier: Tier) {
	const canvas = engine.getRenderingCanvas();
	const pixels = (canvas?.clientWidth ?? 0) * (canvas?.clientHeight ?? 0) * devicePixelRatio ** 2;
	const guess = LEVELS.findLastIndex((level) => level.tier === tier) - Math.max(Math.round(Math.log2(pixels / ORDINARY)), 0);
	const above = recall();
	return {
		guess,
		rung: Math.min(Math.max(guess + (above ?? 0), 0), LEVELS.length - 1),
		foundBefore: above !== undefined
	};
}

/**
 * The tier to build a scene at. What a tier spends on the build (see quality.ts) is spent once,
 * and the tuner can't change it after. So a scene is built at the tier of the level the tuner
 * starts from, where that is the level this machine was found to hold on an earlier visit. On a
 * first visit the tuner starts from a guess, which it lowers for a large canvas, and a build costs
 * no more for the canvas's pixels. The scene is then built at the probe's tier.
 */
export function buildTier(engine: WebGPUEngine, { tier }: Hardware) {
	const { rung, foundBefore } = startFor(engine, tier);
	return foundBefore ? LEVELS[rung].tier : tier;
}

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
 * of an ordinary one, since a frame's cost grows with them. That is a guess, and a change of level
 * stops the picture: for a moment where only the resolution changes, and for as long as shaders
 * take to compile where the tier does. So the tuner first finds the level the machine holds, a
 * third of a second and a step at a time, and `settled` resolves when it has. A scene that shows
 * its first picture then, and not before, is not seen to change level unless what the machine can
 * hold changes. Where the GPU can't be timed, the steps up are tries, and the tuner makes them
 * here. After that it tries only its way back to a level it has held. How far the level it finds
 * is from the guess, it has the browser keep, and the next visit starts from there: a machine
 * found again where it was last found changes level not even behind the curtain.
 *
 * `apply` is called with the starting level, and again at each change.
 *
 * A `pinned` level, which need not be one of the tuner's own, is held whatever the machine makes
 * of it: the tuner starts there and never leaves, `settled` resolves at once, and the browser is
 * given nothing to keep. It still measures and reports, so that one picture or one timing can be
 * set against another made at the same level.
 *
 * Returns `settled`, `stop`, which stops the tuner, and `excuse`. A scene that moves a part of
 * itself for a while draws frames that cost more than its others, and a change of level then
 * would hold the part still for longer than a lower level would mend. It calls `excuse` in each
 * such frame, and the second that frame falls in is not judged.
 */
export function autoTune(
	engine: WebGPUEngine,
	{ tier, frameBudget }: Hardware,
	apply: (level: Level) => void,
	report?: (reading: Reading) => void,
	pinned?: Level
) {
	const timed = engine.enabledExtensions.includes('timestamp-query');
	if (timed) engine.captureGPUFrameTime(true);

	const start = startFor(engine, tier);
	let ceiling = LEVELS.length - 1;
	let rung = start.rung;
	// The current level hasn't yet held for a window.
	let unproven = true;
	// The tuner is still finding the level the machine holds.
	let finding = !pinned;
	let found = () => {};
	const settled = new Promise<void>((resolve) => (found = resolve));
	let settling = FIRST_SETTLE;
	let over = 0;
	let under = 0;
	let frames = 0;
	let since = performance.now();
	// The GPU's time for all the frames it has timed, in nanoseconds, and how many those are.
	const timings = engine.getGPUFrameTimeCounter();
	let [timeBefore, timedBefore] = [0, 0];

	const step = (by: number) => {
		rung += by;
		unproven = true;
		settling = finding ? FIRST_SETTLE : SETTLE;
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
		if (now - since < (finding ? FIRST_WINDOW : WINDOW)) return;
		const interval = (now - since) / frames;
		restart();

		// Averaged over the frames the GPU timed in this window, if it timed any.
		const [time, count] = [timings.total, timings.count];
		const gpu = count > timedBefore ? (time - timeBefore) / (count - timedBefore) / 1e6 : undefined;
		[timeBefore, timedBefore] = [time, count];
		report?.({ level: pinned ?? LEVELS[rung], interval, gpu });
		if (pinned) return;

		if (!engine.areAllEffectsReady() || WebGPUCacheRenderPipeline.NumPendingPipelines > 0) {
			settling = finding ? FIRST_SETTLE : SETTLE;
			return;
		}
		if (settling > 0) {
			settling--;
			return;
		}

		if (interval > frameBudget * 1.2 || (gpu !== undefined && gpu > frameBudget * 0.85)) {
			over++;
			under = 0;
		} else {
			over = 0;
			unproven = false;
			const spare = LEVELS[rung + 1]?.tier === LEVELS[rung].tier ? 1 / 2 : 1 / 3;
			// A GPU that can be timed has room if its time says so, and one that can't is tried.
			under = (timed ? gpu !== undefined && gpu < frameBudget * spare : true) ? under + 1 : 0;
		}

		// One slow window may be a hitch, so it takes two to step down. A step up is made at once
		// while the first level is found, when a wrong one costs nothing that is seen.
		const patience = finding ? 1 : timed ? 2 : 5;
		if (over >= 2 && rung > 0) {
			if (unproven) ceiling = rung - 1;
			step(-1);
		} else if (under >= patience && rung < ceiling) {
			step(1);
		} else if (finding && (over === 0 || rung === 0)) {
			finding = false;
			remember(rung - start.guess);
			found();
		}
	});

	apply(pinned ?? LEVELS[rung]);
	if (pinned) found();

	return {
		settled,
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
