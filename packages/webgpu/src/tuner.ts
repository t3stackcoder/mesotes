import { WebGPUCacheRenderPipeline } from '@babylonjs/core/Engines/WebGPU/webgpuCacheRenderPipeline.js';
import type { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine.js';
import type { Hardware } from './hardware.ts';
import { TIERS, type Tier } from './quality.ts';

/** A tier, and the fraction of the display's pixels it is drawn at along each axis. */
export type Level = { tier: Tier; scale: number };

/**
 * The level an address asks for, as `?level=ultra@1.5` does in its `search`: a tier, and the
 * resolution as a fraction of the display's, to at most twice it. A scene that is built at that
 * tier and gives the level to `autoTune` to pin is held there, so that a picture or a timing can
 * be made again at the same level. An address that asks for none, or for one there isn't, gives
 * none, and the level is the tuner's to find.
 */
export function pinnedLevel(search: string): Level | undefined {
	const asked = new URLSearchParams(search).get('level')?.split('@') ?? [];
	const [tier, scale] = [asked[0] as Tier, Number(asked[1])];
	return asked.length === 2 && TIERS.includes(tier) && scale > 0 && scale <= 2 ? { tier, scale } : undefined;
}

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
 * gives up its effects, and the lowest tier gives up the most. Past the top tier there are no
 * more effects to spend a GPU's spare time on, so it is spent on pixels: more are drawn than the
 * display has, and the browser brings them down to it. That is what smooths the fine lines within
 * a surface, which multisampling, smoothing only a surface's edges, leaves as they are.
 */
const LEVELS: Level[] = [
	{ tier: 'low', scale: 0.5 },
	{ tier: 'low', scale: 0.7 },
	{ tier: 'low', scale: 1 },
	{ tier: 'medium', scale: 0.8 },
	{ tier: 'medium', scale: 1 },
	{ tier: 'high', scale: 0.8 },
	{ tier: 'high', scale: 1 },
	{ tier: 'ultra', scale: 1 },
	{ tier: 'ultra', scale: 1.5 },
	{ tier: 'ultra', scale: 2 }
];

/** The pixels of the canvas that the probe's guess at a tier is made for: about 1500 by 1000. */
const ORDINARY = 1.5e6;
/**
 * The most pixels a level may draw where it draws more than the display has: as many as a display
 * of 3840 by 2160 has. The top tier's targets for that many are about 1.5 GB of the GPU's memory.
 */
const MOST_PIXELS = 8.3e6;
/**
 * A level that failed is tried again on a canvas with under this share of the pixels it failed
 * at. A level fails at 0.85 of a frame's time and is stepped up to at 0.7, and this is about the
 * one over the other: the pixels a canvas must lose for the level to be worth the try.
 */
const FEWER_PIXELS = 0.8;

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
 * the level is that the machine was found to hold. A browser that keeps nothing for a site refuses
 * with an error, and the tuner then starts from its guess on every visit.
 */
const FOUND_ABOVE = 'tuner-found-above';
/** How many levels above the guess the machine was found to hold, if the browser has kept it. */
const recall = () => {
	try {
		const above = localStorage.getItem(FOUND_ABOVE);
		return above === null ? undefined : Math.round(Number(above)) || 0;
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

/** Whether the browser gives the GPU's own time for a frame. */
const isTimed = (engine: WebGPUEngine) => engine.enabledExtensions.includes('timestamp-query');

/**
 * The ladder as the engine's canvas has it now: the canvas's pixels, the rung the tuner guesses at
 * for a probe's tier (see `autoTune`), and the highest rung the canvas can be drawn at. A level
 * that draws more pixels than the display has is left out where that is more than `MOST_PIXELS`,
 * or wider than the GPU's largest texture. It is left out too where the GPU can't be timed: a
 * frame rate that holds would keep a GPU at four times the pixels with nothing to say it had room.
 */
function ladderFor(engine: WebGPUEngine, tier: Tier) {
	const canvas = engine.getRenderingCanvas();
	const width = (canvas?.clientWidth ?? 0) * devicePixelRatio;
	const height = (canvas?.clientHeight ?? 0) * devicePixelRatio;
	const [pixels, widest] = [width * height, engine.getCaps().maxTextureSize / Math.max(width, height)];
	const timed = isTimed(engine);
	return {
		pixels,
		guess:
			LEVELS.findIndex((level) => level.tier === tier && level.scale === 1) -
			Math.max(Math.round(Math.log2(pixels / ORDINARY)), 0),
		top: LEVELS.findLastIndex(
			({ scale }) => scale <= 1 || (timed && pixels * scale ** 2 <= MOST_PIXELS && scale <= widest)
		)
	};
}

/**
 * Where the tuner starts: the rung it starts on, and whether that is where the machine was found
 * to hold on an earlier visit.
 */
function startFor(engine: WebGPUEngine, tier: Tier) {
	const { guess, top } = ladderFor(engine, tier);
	const above = recall();
	return { rung: Math.min(Math.max(guess + (above ?? 0), 0), top), foundBefore: above !== undefined };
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
 * With room to spare, it steps up, once the level has held for two seconds, or for five where the
 * GPU can't be timed. A level it steps up to, which fails before it has held for as many windows,
 * is not climbed to again, and nor is a level that fails a second time, so the tuner can't swing
 * between two levels for long. A level that fails once, having held, is not held against it: what
 * slowed the machine may pass, and the tuner climbs back when it next has room. A level that is
 * not climbed to may hold on a smaller canvas, and is tried again on one with a fifth fewer
 * pixels.
 *
 * Where the GPU can be timed (the `timestamp-query` feature), room to spare is measured. A step up
 * within a tier draws more pixels, and a frame's time grows with them at most: there is room when
 * the frame, grown as the pixels grow, would take under 0.7 of its time. A step to the next tier
 * needs the frame to take under a third, since a tier's effects can cost more than twice the
 * last's. And frames that come late while the GPU is at work for under half the time from one to
 * the next are late for something else, such as a slow processor, which a lower level would not
 * mend: such a second is not judged. Where the GPU can't be timed, a frame rate that holds says
 * only that the level fits, not by how much, so the tuner waits longer and then tries, and a late
 * frame is the level's doing for all it can tell.
 *
 * It starts from the probe's tier, and a level lower for each time the canvas has twice the pixels
 * of an ordinary one, since a frame's cost grows with them. That is a guess, and a change of level
 * stops the picture: for a moment where only the resolution changes, and for as long as shaders
 * take to compile where the tier does. So the tuner first finds the level the machine holds, a
 * third of a second and a step at a time, and `settled` resolves when it has. A scene that shows
 * its first picture then, and not before, is not seen to change level unless what the machine can
 * hold changes. Where the GPU can't be timed, the steps up are tries, and the tuner makes them
 * here. After that it tries only its way back to a level it has held.
 *
 * How far the level it finds is from the guess, it has the browser keep, and the next visit starts
 * from there: a machine found again where it was last found changes level not even behind the
 * curtain. A higher level that holds once the scene is shown is kept in its place. A lower one is
 * not. The tuner steps up to a level only with more room than the level needs to hold, so a
 * machine kept at the level a busy moment left it at might never climb back, on that visit or a
 * later one. One that is kept too high is found again behind the curtain.
 *
 * The levels above the display's own resolution are open to a GPU that can be timed, on a canvas
 * small enough to be drawn at them (see `MOST_PIXELS`). A canvas that grows past that is brought
 * down before its next frame.
 *
 * `apply` is called with the starting level, and again at each change.
 *
 * A `pinned` level, which need not be one of the tuner's own, is held whatever the machine makes
 * of it: the tuner starts there and never leaves, `settled` resolves at once, and the browser is
 * given nothing to keep. It still measures and reports, so that one picture or one timing can be
 * set against another made at the same level.
 *
 * A scene calls `moving` for frames that redraw shadows. Those windows are measured separately.
 * Only `beforePlay` can act on their cost, and only by changing resolution. Use `excuse` for
 * warmup frames that should not count at all. A scene whose picture stands still
 * need not draw it again, and calls `idle` in each frame it leaves undrawn. Such a frame says
 * nothing of the level, and a GPU that has rested is slow to its first frames after, so the tuner
 * measures again from the next frame, reports nothing until a second of frames has been drawn, and
 * does not judge that second.
 */
export function autoTune(
	engine: WebGPUEngine,
	{ tier, frameBudget }: Hardware,
	apply: (level: Level) => void,
	report?: (reading: Reading) => void,
	pinned?: Level
) {
	const timed = isTimed(engine);
	if (timed) engine.captureGPUFrameTime(true);
	// How many windows running a level holds for before it counts as held, and before the tuner
	// steps up from it once the first level is found.
	const patience = timed ? 2 : 5;

	// The highest rung the tuner climbs to, and the canvas's pixels when it last came down.
	let [ceiling, failedAt] = [LEVELS.length - 1, 0];
	// The rungs that have failed.
	const failed = new Set<number>();
	let { rung } = startFor(engine, tier);
	// The highest rung the browser has been given to keep on this visit.
	let best = rung;
	// The current level was stepped up to, and hasn't yet counted as held.
	let trying = false;
	// The tuner is still finding the level the machine holds.
	let finding = !pinned;
	let found = () => {};
	const settled = new Promise<void>((resolve) => (found = resolve));
	let settling = FIRST_SETTLE;
	// Windows running that the level ran over, held, and held with room to spare.
	let [over, held, under] = [0, 0, 0];
	let frames = 0;
	let since = performance.now();
	// The GPU's time for all the frames it has timed, in nanoseconds, and how many those are.
	const timings = engine.getGPUFrameTimeCounter();
	let [timeBefore, timedBefore] = [0, 0];
	// The frame now ending was left undrawn.
	let idle = false;
	let [moving, inMotion, reduce] = [false, false, false];
	let slowWindows = 0;
	let motionScale = Infinity;
	const level = () => {
		const { tier, scale } = LEVELS[rung];
		return pinned ?? { tier, scale: Math.min(scale, motionScale) };
	};

	const step = (by: number) => {
		rung += by;
		trying = by > 0;
		settling = finding ? FIRST_SETTLE : SETTLE;
		over = held = under = 0;
		slowWindows = 0;
		reduce = false;
		motionScale = Infinity;
		apply(level());
	};

	// A hidden page draws no frames, and the wait is not a slow frame.
	const restart = () => {
		frames = 0;
		since = performance.now();
		[timeBefore, timedBefore] = [timings.total, timings.count];
	};
	document.addEventListener('visibilitychange', restart);

	// A canvas that grows can outgrow a level above the display's resolution. It is brought down
	// before a frame is drawn at it: that frame's targets could be more than the GPU has memory for.
	const outgrown = pinned
		? null
		: engine.onBeginFrameObservable.add(() => {
				const { top } = ladderFor(engine, tier);
				if (rung > top) step(top - rung);
			});

	const observer = engine.onEndFrameObservable.add(() => {
		const transition = inMotion !== moving;
		inMotion = moving;
		moving = false;
		if (transition) {
			restart();
			if (!idle) return;
		}
		if (idle) {
			idle = false;
			settling = Math.max(settling, 1);
			restart();
			return;
		}
		frames++;
		const now = performance.now();
		if (now - since < (finding ? FIRST_WINDOW : WINDOW)) return;
		const interval = (now - since) / frames;
		// Averaged over the frames the GPU timed in this window, if it timed any.
		const count = timings.count - timedBefore;
		const gpu = count > 0 ? (timings.total - timeBefore) / count / 1e6 : undefined;
		restart();
		report?.({ level: level(), interval, gpu });
		if (pinned) return;

		if (inMotion) {
			const late = interval > frameBudget * 1.08;
			const overloaded = gpu === undefined ? late : gpu > frameBudget || (late && gpu >= interval / 2);
			slowWindows = overloaded ? slowWindows + 1 : 0;
			if (slowWindows >= 2) reduce = true;
			return;
		}
		if (!engine.areAllEffectsReady() || WebGPUCacheRenderPipeline.NumPendingPipelines > 0) {
			settling = finding ? FIRST_SETTLE : SETTLE;
			return;
		}
		if (settling > 0) {
			settling--;
			return;
		}

		const { pixels, guess, top } = ladderFor(engine, tier);
		const limit = pixels < failedAt * FEWER_PIXELS ? top : Math.min(ceiling, top);
		const keep = () => {
			best = rung;
			remember(rung - guess);
		};

		const late = interval > frameBudget * 1.2;
		// Late, and not for the level: the window is left unjudged.
		const starved = late && gpu !== undefined && gpu < interval / 2;
		if (!starved) {
			if (late || (gpu !== undefined && gpu > frameBudget * 0.85)) {
				over++;
				held = under = 0;
			} else {
				over = 0;
				if (++held === patience) {
					trying = false;
					if (rung > best) keep();
				}
				const [level, next] = [LEVELS[rung], LEVELS[rung + 1]];
				const spare = next?.tier === level.tier ? 0.7 * (level.scale / next.scale) ** 2 : 1 / 3;
				// A GPU that can be timed has room if its time says so, and one that can't is tried.
				under = (timed ? gpu !== undefined && gpu < frameBudget * spare : true) ? under + 1 : 0;
			}
		}

		// One slow window may be a hitch, so it takes two to step down. A step up is made at once
		// while the first level is found, when a wrong one costs nothing that is seen.
		if (over >= 2 && rung > 0) {
			if (trying || failed.has(rung)) [ceiling, failedAt] = [rung - 1, pixels];
			failed.add(rung);
			step(-1);
		} else if (under >= (finding ? 1 : patience) && rung < limit) {
			step(1);
		} else if (finding && (over === 0 || rung === 0)) {
			finding = false;
			keep();
			found();
		}
	});

	apply(level());
	if (pinned) found();

	return {
		settled,
		moving() {
			moving = true;
		},
		beforePlay() {
			if (pinned || !reduce) return;
			const { pixels } = ladderFor(engine, tier);
			const { scale, tier: current } = level();
			reduce = false;
			slowWindows = 0;
			if (LEVELS[rung - 1]?.tier === current) {
				step(-1);
			} else {
				// At a tier boundary keep the existing pipelines.
				motionScale = Math.max(0.5, scale * 0.8);
				apply(level());
			}
			[ceiling, failedAt] = [rung, pixels];
			restart();
		},
		excuse() {
			// The window now being measured is left unjudged, as one after a change of level is.
			settling = Math.max(settling, 1);
		},
		idle() {
			idle = true;
		},
		stop() {
			document.removeEventListener('visibilitychange', restart);
			engine.onBeginFrameObservable.remove(outgrown);
			engine.onEndFrameObservable.remove(observer);
			if (timed) engine.captureGPUFrameTime(false);
		}
	};
}
