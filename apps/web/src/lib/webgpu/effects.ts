import type { Camera } from '@babylonjs/core/Cameras/camera.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
// Ambient occlusion reads the scene's depth and normals, which are drawn into several targets at once.
import '@babylonjs/core/Engines/WebGPU/Extensions/engine.multiRender.js';
import { WebGPUCacheRenderPipeline } from '@babylonjs/core/Engines/WebGPU/webgpuCacheRenderPipeline.js';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline.js';
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Quality } from './quality.ts';

/**
 * Builds everything between the scene's geometry and the screen, at one level of quality: the
 * lamps' shadows, ambient occlusion, bloom, tone mapping and edge smoothing.
 * Distances are in metres, for a subject about a metre across: `parts` is every mesh of it, and
 * `casters` are those of them with a shadow to cast. It stands still under its lamps, the first
 * of which is the key, so their shadows are drawn once and kept. When it has moved,
 * `redrawShadows` draws them once more.
 *
 * The scene is drawn in linear light into half-float targets and stays that way until the last
 * step maps it to the display, so a highlight many times brighter than white survives to bloom.
 *
 * New effects mean new shaders for every part, and while those compile the parts are missing
 * from the frame. Such frames are drawn off stage: the last whole frame stays on the screen until
 * the next one is whole.
 *
 * `remove` takes it all down again, which is how a change of level is made.
 */
export function createEffects(
	scene: Scene,
	camera: Camera,
	lamps: DirectionalLight[],
	parts: AbstractMesh[],
	casters: AbstractMesh[],
	quality: Quality
) {
	const samples = quality.multisampling ? 4 : 1;

	const shadows = lamps.map((lamp, index) => {
		// A shadow that hardens where its caster touches the ground costs several times a plain
		// soft one, in every pixel the lamp reaches. The key's shadow is the one that is seen to
		// touch the ground. It reads its map many times a pixel, far apart, and on a map larger
		// than 2048 those reads cost four times as much and show nothing more.
		const hardening = quality.contactHardening && index === 0;
		const shadow = new ShadowGenerator(hardening ? Math.min(quality.shadowMapSize, 2048) : quality.shadowMapSize, lamp);
		for (const caster of casters) shadow.addShadowCaster(caster, false);
		// The casters are set back along the lamp's ray only. Set back along their normals, the
		// two sides of every hard edge would part and let light through.
		shadow.bias = 0.0015;
		if (hardening) {
			shadow.useContactHardeningShadow = true;
			shadow.contactHardeningLightSizeUVRatio = 0.08;
		} else {
			shadow.usePercentageCloserFiltering = true;
		}
		return shadow;
	});

	// The pipelines run in the order they are made, and each reads what the one before drew.
	const pipelines: { dispose(): void }[] = [];

	if (quality.occlusionSamples > 0) {
		const occlusion = new SSAO2RenderingPipeline(
			'occlusion',
			scene,
			{ ssaoRatio: 0.5, blurRatio: 1 },
			[camera],
			false,
			Constants.TEXTURETYPE_HALF_FLOAT
		);
		occlusion.samples = quality.occlusionSamples;
		occlusion.textureSamples = samples;
		// Set to the size of a bolt head, so that a part darkens the seat it stands on and reads as a
		// part of its own. `epsilon` is how far behind its neighbour a point must lie to be shaded, and
		// the 2 cm it starts at would pass over every seat on the wheel.
		occlusion.radius = 0.02;
		occlusion.epsilon = 0.001;
		occlusion.totalStrength = 3.5;
		occlusion.maxZ = 20;
		occlusion.minZAspect = 0.5;
		occlusion.expensiveBlur = true;
		pipelines.push(occlusion);
	}

	const image = new DefaultRenderingPipeline('image', true, scene, [camera]);
	image.samples = samples;
	image.fxaaEnabled = !quality.multisampling;
	image.bloomEnabled = quality.bloom;
	image.bloomThreshold = 1;
	image.bloomWeight = 0.25;
	image.bloomKernel = 96;
	image.bloomScale = 0.5;
	// Khronos PBR Neutral: made for products, it keeps a paint's hue and saturation where a
	// filmic curve would wash them out.
	image.imageProcessing.toneMappingEnabled = true;
	image.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
	// A dark gradient shows the steps between a display's levels. Noise finer than a step hides them.
	image.imageProcessing.ditheringEnabled = true;
	pipelines.push(image);

	// Draws recorded against the old targets don't fit the new ones (see engine.ts).
	scene.resetDrawCache();

	// Off stage is a target the size of a thumbnail, which the camera draws to in place of the
	// canvas until three frames running have needed nothing that is still compiling: a part is
	// drawn again two frames after the last of its shaders is ready.
	const offstage = new RenderTargetTexture('offstage', 16, scene);
	camera.outputRenderTarget = offstage;
	// A part's pipelines are compiled when it is first drawn, each on a thread of its own, and the
	// browser gives those threads the processor before it gives it to the page. Drawn all at once,
	// the parts take every thread the machine has, and the page stands still until they are done.
	// So the parts leave the frame here, and come back after each frame for as long as fewer
	// pipelines are compiling than would take half the machine's threads.
	const room = Math.ceil(navigator.hardwareConcurrency / 2);
	const entering = parts.filter((part) => part.isEnabled(false));
	for (const part of entering) part.setEnabled(false);
	const enter = (count: number) => {
		for (const part of entering.splice(0, count)) part.setEnabled(true);
	};
	let whole = 0;
	const staging = scene.onAfterRenderObservable.add(() => {
		enter(room - WebGPUCacheRenderPipeline.NumPendingPipelines);
		const compiling =
			entering.length > 0 || !camera.isReady(true) || WebGPUCacheRenderPipeline.NumPendingPipelines > 0;
		whole = compiling ? 0 : whole + 1;
		if (whole < 3) return;
		camera.outputRenderTarget = null;
		scene.onAfterRenderObservable.remove(staging);
		// Nothing a lamp shines on moves, so its shadows are drawn once more, now that every
		// part is whole, and kept. So is the frustum the lamp has fitted round its casters, which
		// it would otherwise fit again in every frame, and again for each map drawn in it.
		shadows.forEach((shadow, index) => {
			const map = shadow.getShadowMap();
			if (map) map.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
			lamps[index].autoUpdateExtends = false;
		});
	});

	return {
		remove() {
			scene.onAfterRenderObservable.remove(staging);
			enter(entering.length);
			camera.outputRenderTarget = null;
			offstage.dispose();
			for (const pipeline of pipelines) pipeline.dispose();
			for (const shadow of shadows) shadow.dispose();
			for (const lamp of lamps) lamp.autoUpdateExtends = true;
			scene.resetDrawCache();
		},
		redrawShadows() {
			shadows.forEach((shadow, index) => {
				const map = shadow.getShadowMap();
				if (!map) return;
				// The lamp fits its frustum round the casters where they now are, for this drawing of them.
				lamps[index].autoUpdateExtends = true;
				map.onAfterRenderObservable.addOnce(() => (lamps[index].autoUpdateExtends = false));
				map.resetRefreshCounter();
			});
		}
	};
}
