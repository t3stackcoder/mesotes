import { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine.js';
import { ADAPTER } from './hardware.ts';

/**
 * The box each engine's canvas takes up on the page, in the display's own pixels, where the
 * browser says how many those are.
 */
const boxes = new WeakMap<WebGPUEngine, ResizeObserverSize>();

/**
 * Creates the engine on the adapter `probeHardware` found, with every feature and the highest
 * limits that adapter offers. It draws one frame in each `frameBudget`, which the probe measured.
 */
export async function createEngine(canvas: HTMLCanvasElement, frameBudget: number) {
	const engine = await WebGPUEngine.CreateAsync(canvas, {
		...ADAPTER,
		enableAllFeatures: true,
		setMaximumLimits: true,
		// The scene is drawn into the post-process chain, which has its own multisampling
		// (see effects.ts). Multisampling the canvas as well would only cost memory.
		antialias: false,
		// The picture covers the canvas and nothing shows through it, so the browser is told that it
		// need not blend the canvas with the page behind.
		premultipliedAlpha: false
	});
	// The canvas's box is a whole number of the display's pixels, which its size in CSS pixels times
	// the display's pixel ratio is not, where the display is scaled by 125% or 150%. A canvas a
	// pixel out is stretched to its box, and every line in it is blurred. A browser that doesn't say
	// how many pixels the box has refuses to be asked, and the canvas is then sized from its CSS
	// pixels (see `setRenderScale`).
	const box = new ResizeObserver(([entry]) => boxes.set(engine, entry.devicePixelContentBoxSize[0]));
	try {
		box.observe(canvas, { box: 'device-pixel-content-box' });
	} catch {
		// Nothing is kept for this engine.
	}
	engine.onDisposeObservable.add(() => box.disconnect());
	// Draws are kept as render bundles and replayed, not encoded again each frame. A change to a
	// material's depth, culling or stencil state, or to a target's sample count, then needs
	// `scene.resetDrawCache()`.
	engine.compatibilityMode = false;
	// A GPU that can't keep up is not handed frames faster than it finishes them. The frame rate
	// then shows the overload, where the tuner sees it, and the picture doesn't fall behind.
	// Three frames may wait on it, not two: a frame that takes most of its budget to prepare and
	// most of one to draw is often not yet reported done when the frame after the next is due.
	// With two, a GPU that was keeping up had one frame in three put off while a scene moved.
	engine.maxFramesInFlight = 3;
	// The GPU's driver takes seconds to compile a scene's shaders. They are compiled off the main
	// thread, several at once, and until a part's are ready it is left out of the frame
	// (see effects.ts).
	engine.asynchronousPipelineCreation = true;

	// A display faster than the frame budget asks for a frame several times in each. Drawn as soon
	// as the last is done, a frame comes two of the display's frames after the one before it, then
	// four, then three, and whatever moves is seen to stutter. So a frame waits until a budget has
	// passed since the last was begun, and every frame is on the screen for as long as the next.
	// The browser's times for two of the display's frames are not quite its interval apart, so a
	// frame is due a millisecond early.
	let [begun, due, request] = [-Infinity, 0, 0];
	engine.onBeginFrameObservable.add(() => (begun = due));
	engine.customAnimationFrameRequester = {
		requestAnimationFrame(draw: FrameRequestCallback) {
			const wait = (now: number) => {
				if (now - begun < frameBudget - 1) request = requestAnimationFrame(wait);
				else draw((due = now));
			};
			return (request = requestAnimationFrame(wait));
		},
		cancelAnimationFrame: () => cancelAnimationFrame(request)
	};
	return engine;
}

/**
 * Sets how many pixels are drawn, as a fraction of the display's own, along each axis. The
 * browser stretches the canvas back to its size on the page. Says whether that changed the
 * canvas's size: a canvas loses its picture when it does.
 */
export function setRenderScale(engine: WebGPUEngine, scale: number) {
	const canvas = engine.getRenderingCanvas();
	const box = boxes.get(engine);
	const width = box?.inlineSize ?? (canvas?.clientWidth ?? 0) * devicePixelRatio;
	const height = box?.blockSize ?? (canvas?.clientHeight ?? 0) * devicePixelRatio;
	// A canvas with no box on the page still has a pixel, since the GPU has no texture of none.
	return engine.setSize(Math.max(Math.round(width * scale), 1), Math.max(Math.round(height * scale), 1));
}
