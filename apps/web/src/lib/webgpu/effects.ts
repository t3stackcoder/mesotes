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
 * Builds everything between the scene's geometry and the screen, at one level of quality: the key
 * light's shadows, ambient occlusion, bloom, tone mapping and edge smoothing.
 * Distances are in metres, for a subject about a metre across.
 *
 * The scene is drawn in linear light into half-float targets and stays that way until the last
 * step maps it to the display, so a highlight many times brighter than white survives to bloom.
 *
 * New effects mean new shaders for every part, and while those compile the parts are missing
 * from the frame. Such frames are drawn off stage: the last whole frame stays on the screen until
 * the next one is whole.
 *
 * Returns a function that takes it all down again, which is how a change of level is made.
 */
export function createEffects(
	scene: Scene,
	camera: Camera,
	keyLight: DirectionalLight,
	casters: AbstractMesh[],
	quality: Quality
) {
	const samples = quality.multisampling ? 4 : 1;

	const shadows = new ShadowGenerator(quality.shadowMapSize, keyLight);
	for (const caster of casters) shadows.addShadowCaster(caster, false);
	shadows.bias = 0.0015;
	shadows.normalBias = 0.004;
	if (quality.contactHardening) {
		shadows.useContactHardeningShadow = true;
		shadows.contactHardeningLightSizeUVRatio = 0.08;
	} else {
		shadows.usePercentageCloserFiltering = true;
	}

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
		occlusion.radius = 0.06;
		occlusion.totalStrength = 1.2;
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
	pipelines.push(image);

	// Draws recorded against the old targets don't fit the new ones (see engine.ts).
	scene.resetDrawCache();

	// Off stage is a target the size of a thumbnail, which the camera draws to in place of the
	// canvas until three frames running have needed nothing that is still compiling: a part is
	// drawn again two frames after the last of its shaders is ready.
	const offstage = new RenderTargetTexture('offstage', 16, scene);
	camera.outputRenderTarget = offstage;
	let whole = 0;
	const staging = scene.onAfterRenderObservable.add(() => {
		const compiling = !camera.isReady(true) || WebGPUCacheRenderPipeline.NumPendingPipelines > 0;
		whole = compiling ? 0 : whole + 1;
		if (whole < 3) return;
		camera.outputRenderTarget = null;
		scene.onAfterRenderObservable.remove(staging);
	});

	return () => {
		scene.onAfterRenderObservable.remove(staging);
		camera.outputRenderTarget = null;
		offstage.dispose();
		for (const pipeline of pipelines) pipeline.dispose();
		shadows.dispose();
		scene.resetDrawCache();
	};
}
