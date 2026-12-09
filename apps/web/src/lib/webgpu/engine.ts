import { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine.js';
import { ADAPTER } from './hardware.ts';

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
		antialias: false
	});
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
 * browser stretches the canvas back to its size on the page.
 */
export function setRenderScale(engine: WebGPUEngine, scale: number) {
	engine.setHardwareScalingLevel(1 / (devicePixelRatio * scale));
}
