import { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine.js';
import { ADAPTER } from './hardware.ts';

/**
 * Creates the engine on the adapter `probeHardware` found, with every feature and the highest
 * limits that adapter offers.
 */
export async function createEngine(canvas: HTMLCanvasElement) {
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
	engine.maxFramesInFlight = 2;
	// The GPU's driver takes seconds to compile a scene's shaders. They are compiled off the main
	// thread, several at once, and until a part's are ready it is left out of the frame
	// (see effects.ts).
	engine.asynchronousPipelineCreation = true;
	return engine;
}

/**
 * Sets how many pixels are drawn, as a fraction of the display's own, along each axis. The
 * browser stretches the canvas back to its size on the page.
 */
export function setRenderScale(engine: WebGPUEngine, scale: number) {
	engine.setHardwareScalingLevel(1 / (devicePixelRatio * scale));
}
