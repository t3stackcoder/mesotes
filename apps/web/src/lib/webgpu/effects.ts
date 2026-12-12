import { Bone } from '@babylonjs/core/Bones/bone.js';
import { Skeleton } from '@babylonjs/core/Bones/skeleton.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import type { Camera } from '@babylonjs/core/Cameras/camera.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
// Ambient occlusion reads the scene's depth and normals, which are drawn into several targets at once.
import '@babylonjs/core/Engines/WebGPU/Extensions/engine.multiRender.js';
import { WebGPUCacheRenderPipeline } from '@babylonjs/core/Engines/WebGPU/webgpuCacheRenderPipeline.js';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import { Material } from '@babylonjs/core/Materials/material.js';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline.js';
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { shadeSoftboxes } from './materials.ts';
import type { Quality } from './quality.ts';

/**
 * The size of the shadow map of a lamp that gives no light, at most. Its shadow's edge is three
 * texels wide (see materials.ts): a softbox is broad, and leaves a soft shadow. On a subject a
 * metre across that is 2 to 3 cm, about the edge of a spoke's shadow on what is just behind it.
 */
const SOFTBOX_MAP = 128;
/** How far a shadow's casters are set back from their lamp, in metres, so that none shades itself. */
const SET_BACK = 0.0027;
/**
 * How soft the edge of a shadow that hardens is: how wide, in metres, for each metre between what
 * casts the shadow and what it falls on.
 */
const SOFTENING = 0.043;

/**
 * Makes one mesh of every part that casts a shadow, so that a lamp's shadows are one draw however
 * many parts there are. A lamp that draws the parts themselves draws each in turn, and a subject
 * of two hundred parts then costs a frame in which a part moves more than the frame has.
 *
 * The mesh holds each caster's shape as the caster holds it, and with every corner the number of
 * the caster it came from. It keeps where each caster stands in the scene, and the GPU puts each
 * corner where its caster stands. `follow` takes the casters' places again, after any has moved.
 *
 * No camera draws the mesh, and only its back faces are left out of a shadow, as a part's are
 * for as long as no caster is mirrored or shows both its sides.
 */
export function mergeCasters(scene: Scene, casters: AbstractMesh[]) {
	let [corners, points] = [0, 0];
	for (const caster of casters) {
		corners += caster.getTotalVertices();
		points += caster.getTotalIndices();
	}
	const positions = new Float32Array(corners * 3);
	const numbers = new Float32Array(corners);
	const indices = new Uint32Array(points);
	[corners, points] = [0, 0];
	for (const [number, caster] of casters.entries()) {
		positions.set(caster.getVerticesData(VertexBuffer.PositionKind) ?? [], corners * 3);
		numbers.fill(number, corners, corners + caster.getTotalVertices());
		for (const index of caster.getIndices() ?? []) indices[points++] = corners + index;
		corners += caster.getTotalVertices();
	}

	const mesh = new Mesh('casters', scene);
	mesh.setVerticesData(VertexBuffer.PositionKind, positions);
	// A corner follows one caster, and all the way: Babylon has it follow up to four, by a weight each.
	mesh.setVerticesData(VertexBuffer.MatricesIndicesKind, numbers, false, 1);
	mesh.setVerticesData(VertexBuffer.MatricesWeightsKind, new Float32Array(corners).fill(1), false, 1);
	mesh.numBoneInfluencers = 1;
	mesh.setIndices(indices, corners);
	const skeleton = new Skeleton('casters', 'casters', scene);
	const places = casters.map((caster) => new Bone(caster.name, skeleton));
	mesh.skeleton = skeleton;
	// A lamp asks a mesh's material which of its faces to leave out, and nothing else. This one has
	// no shader of its own, so there is none to compile.
	mesh.material = new Material('casters', scene);
	// A camera draws the layers it shares with a mesh. A lamp draws what it is given.
	mesh.layerMask = 0;

	return {
		mesh,
		follow() {
			for (const [number, caster] of casters.entries()) {
				places[number].getLocalMatrix().copyFrom(caster.computeWorldMatrix(true));
				places[number].markAsDirty();
			}
		}
	};
}

/**
 * Builds everything between the scene's geometry and the screen, at one level of quality: the
 * lamps' shadows, ambient occlusion, bloom, tone mapping and edge smoothing.
 * Distances are in metres, for a subject about a metre across: `parts` is every mesh of it, and
 * `casters` is those of them with a shadow to cast, as one mesh (see `mergeCasters`). It stands
 * still under its lamps, the first of which is the key, so their shadows are drawn once and kept.
 * The lamps are one to a softbox of the room, in the softboxes' order, and one that gives no light
 * is there for its shadow alone (see `shadeSoftboxes`).
 * When it has moved, `redrawShadows` draws them once more. What a lamp's shadows reach is the
 * scene's to say: it fits each lamp's frustum before it calls this, since a lamp left to fit its
 * own round the casters does so again in every frame. A frustum the scene fits again is taken up
 * when the shadows are next redrawn, and they are as soft in it as they were.
 *
 * The scene is drawn in linear light into half-float targets and stays that way until the last
 * step maps it to the display, so a highlight many times brighter than white survives to bloom.
 *
 * New effects mean new shaders for every part, and while those compile the parts are missing
 * from the frame. Such frames are drawn off stage: the last whole frame stays on the screen until
 * the next one is whole. `compiled` is told, as they are drawn, how much of that wait is over,
 * from 0 to 1.
 *
 * `remove` takes it all down again, which is how a change of level is made.
 */
export function createEffects(
	scene: Scene,
	camera: Camera,
	lamps: DirectionalLight[],
	parts: AbstractMesh[],
	casters: ReturnType<typeof mergeCasters>,
	quality: Quality,
	compiled?: (done: number) => void
) {
	const samples = quality.multisampling ? 4 : 1;

	casters.follow();
	const shadows = lamps.map((lamp, index) => {
		// A shadow that hardens where its caster touches the ground costs several times a plain
		// soft one, in every pixel the lamp reaches. The key's shadow is the one that is seen to
		// touch the ground. It reads its map many times a pixel, far apart, and on a map larger
		// than 2048 those reads cost four times as much and show nothing more.
		const hardening = quality.contactHardening && index === 0;
		// A lamp that gives no light shades only what mirrors its softbox (see materials.ts), from a
		// small map. And no part is lit by it, so that no part's shader has it to work out: a lamp
		// lights only the meshes it is told to, once it is told of any, and this one is told of a
		// mesh no camera draws.
		const unlit = lamp.intensity === 0;
		if (unlit) lamp.includedOnlyMeshes = [casters.mesh];
		const size = unlit ? SOFTBOX_MAP : hardening ? 2048 : Infinity;
		// Both kinds of shadow read the depths a lamp's map keeps, and nothing of its colours. A map
		// has them all the same, in one channel or in four, and one is a quarter of the memory.
		const shadow = new ShadowGenerator(
			Math.min(quality.shadowMapSize, size),
			lamp,
			undefined,
			undefined,
			true
		);
		shadow.addShadowCaster(casters.mesh, false);
		if (hardening) shadow.useContactHardeningShadow = true;
		else shadow.usePercentageCloserFiltering = true;
		return shadow;
	});
	// A lamp's map keeps depths and widths as shares of the lamp's frustum, which the scene may fit
	// again. So what is meant in metres is worked out from the frustum as it is: how far the casters
	// are set back, and how soft the edge of a shadow that hardens is.
	const measure = () =>
		shadows.forEach((shadow, index) => {
			const lamp = lamps[index];
			const deep = lamp.shadowMaxZ - lamp.shadowMinZ;
			// A lamp draws a tenth more than its frustum on every side, or whatever its scale says.
			const wide = (lamp.orthoRight - lamp.orthoLeft) * (1 + 2 * lamp.shadowOrthoScale);
			// The casters are set back along the lamp's ray only. Set back along their normals, the
			// two sides of every hard edge would part and let light through.
			shadow.bias = SET_BACK / deep;
			shadow.contactHardeningLightSizeUVRatio = (SOFTENING * deep) / wide;
		});
	measure();
	shadeSoftboxes(scene, shadows);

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
	// This pipeline multisamples what is drawn into it. That is the scene, unless ambient occlusion
	// comes first: the scene is then drawn, multisampled, into the targets occlusion reads, and what
	// is drawn into this pipeline is occlusion's picture, one flat sheet with no edge to smooth.
	image.samples = quality.occlusionSamples > 0 ? 1 : samples;
	image.fxaaEnabled = !quality.multisampling;
	image.bloomEnabled = quality.bloom;
	// Bare metal that mirrors a softbox is several times white, and white is where it should end. The
	// glow is for what is brighter still: the glint off a polished edge.
	image.bloomThreshold = 4;
	image.bloomWeight = 0.25;
	image.bloomKernel = 96;
	image.bloomScale = 0.5;
	// Khronos PBR Neutral: made for products, it keeps a paint's hue and saturation where a
	// filmic curve would wash them out.
	// The softboxes are set for what mirrors them. What only scatters their light, as rubber does,
	// is dim beside that, and the picture is exposed a little for it.
	image.imageProcessing.exposure = 1.2;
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
	const all = entering.length;
	for (const part of entering) part.setEnabled(false);
	const enter = (count: number) => {
		for (const part of entering.splice(0, count)) part.setEnabled(true);
	};
	// A post-process's pipeline is compiled when it is first drawn too, and Babylon has the page
	// wait for it, as it has for every draw but a mesh's. The pipelines of a dozen post-processes,
	// asked for in one frame, stop the browser's own drawing for half a second. A draw waits its
	// turn where the engine is told whose it is, which Babylon tells it of a mesh and of nothing
	// else. So off stage, where a frame's picture is not seen, the engine is told that what is
	// drawn after the meshes is one thing's, and those draws are left out until all their pipelines
	// are compiled, as a part's are.
	const engine = scene.getEngine();
	const chain = { _pipelinePendingFrameId: -1, _pipelineDrawnFrameId: -1 };
	const chainBegins = scene.onAfterDrawPhaseObservable.add(() => (engine._pipelineWaitOwner = chain));
	const chainEnds = scene.onAfterCameraRenderObservable.add(() => (engine._pipelineWaitOwner = null));
	const backOnStage = () => {
		scene.onAfterRenderObservable.remove(staging);
		scene.onAfterDrawPhaseObservable.remove(chainBegins);
		scene.onAfterCameraRenderObservable.remove(chainEnds);
		camera.outputRenderTarget = null;
	};
	let whole = 0;
	const staging = scene.onAfterRenderObservable.add(() => {
		const pending = WebGPUCacheRenderPipeline.NumPendingPipelines;
		enter(room - pending);
		// A part counts once it is in the frame and nothing it could be waiting for is compiling.
		compiled?.(Math.max(all - entering.length - pending, 0) / Math.max(all, 1));
		const compiling = entering.length > 0 || !camera.isReady(true) || pending > 0;
		whole = compiling ? 0 : whole + 1;
		if (whole < 3) return;
		backOnStage();
		// Nothing a lamp shines on moves, so its shadows are drawn once more, now that every
		// part is whole, and kept.
		for (const shadow of shadows) {
			const map = shadow.getShadowMap();
			if (map) map.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
		}
	});

	return {
		remove() {
			backOnStage();
			enter(entering.length);
			offstage.dispose();
			for (const pipeline of pipelines) pipeline.dispose();
			shadeSoftboxes(scene);
			for (const shadow of shadows) shadow.dispose();
			scene.resetDrawCache();
		},
		redrawShadows() {
			casters.follow();
			measure();
			for (const shadow of shadows) shadow.getShadowMap()?.resetRefreshCounter();
		}
	};
}
