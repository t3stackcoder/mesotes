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
import { EffectRenderer, EffectWrapper } from '@babylonjs/core/Materials/effectRenderer.js';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import { Material } from '@babylonjs/core/Materials/material.js';
import { ShaderLanguage } from '@babylonjs/core/Materials/shaderLanguage.js';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline.js';
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline.js';
import type { Scene } from '@babylonjs/core/scene.js';
// What draws a picture across the whole of a target is put there by this.
import '@babylonjs/core/ShadersWGSL/postprocess.vertex.js';
import { shadowShape } from './geometry.ts';
import { BLOCKS, FADING, lampLit, shadeSoftboxes, TILE, TILES } from './materials.ts';
import type { Quality } from './quality.ts';

type Shape = ReturnType<typeof shadowShape>;

/** Weld nearby vertices within one rigid part at the resolution of a reflection map. */
function reflectionShape({ positions, indices }: Shape): Shape {
	const points: number[] = [];
	const triangles: number[] = [];
	const cells = new Map<number, number>();
	const vertex = new Uint32Array(positions.length / 3);
	const cell = (i: number) => Math.round(positions[i] / 0.003);
	for (let i = 0; i < positions.length; i += 3) {
		const key = (cell(i) * 1024 + cell(i + 1)) * 1024 + cell(i + 2);
		let index = cells.get(key);
		if (index === undefined) {
			index = points.length / 3;
			points.push(positions[i], positions[i + 1], positions[i + 2]);
			cells.set(key, index);
		}
		vertex[i / 3] = index;
	}
	for (let i = 0; i < indices.length; i += 3) {
		const a = vertex[indices[i]], b = vertex[indices[i + 1]], c = vertex[indices[i + 2]];
		if (a !== b && b !== c && a !== c) triangles.push(a, b, c);
	}
	return { positions: Float32Array.from(points), indices: Uint32Array.from(triangles) };
}

/** How far a shadow's casters are set back from their lamp, in metres, so that none shades itself. */
const SET_BACK = 0.0027;
/**
 * How soft the edge of a shadow that hardens is: how wide, in metres, for each metre between what
 * casts the shadow and what it falls on.
 */
const SOFTENING = 0.095;

/**
 * Makes one mesh of every part that casts a shadow, so that a lamp's shadows are one draw however
 * many parts there are. A lamp that draws the parts themselves draws each in turn, and a subject
 * of two hundred parts then costs a frame in which a part moves more than the frame has.
 *
 * The mesh holds the shape each caster casts its shadow as (see `shadowShape` in geometry.ts), and
 * with every corner the number of the caster it came from. It keeps where each caster stands in the scene, and the GPU puts each
 * corner where its caster stands. `follow` takes the casters' places again, after any has moved.
 *
 * No camera draws the mesh, and only its back faces are left out of a shadow, as a part's are
 * for as long as no caster is mirrored or shows both its sides.
 */
export function mergeCasters(scene: Scene, casters: AbstractMesh[]) {
	const shapes = casters.map(shadowShape);
	const skeleton = new Skeleton('casters', 'casters', scene);
	const places = casters.map((caster) => new Bone(caster.name, skeleton));
	const mesh = combine(scene, skeleton, 'casters', shapes);
	const coarse = new Map<object, Shape>();
	const simplify = (shape: Shape) => {
		const saved = coarse.get(shape.positions);
		if (saved) return saved;
		const simplified = reflectionShape(shape);
		coarse.set(shape.positions, simplified);
		return simplified;
	};
	const reflection = scene.getEngine().getCaps().textureFloatLinearFiltering
		? combine(scene, skeleton, 'reflection casters', shapes.map(simplify))
		: mesh;

	return {
		mesh,
		reflection,
		follow() {
			for (const [number, caster] of casters.entries()) {
				// fitLamps has already updated every caster for this pose.
				places[number].getLocalMatrix().copyFrom(caster.getWorldMatrix());
				places[number].markAsDirty();
			}
		}
	};
}

function combine(scene: Scene, skeleton: Skeleton, name: string, shapes: Shape[]) {
	let [corners, points] = [0, 0];
	for (const shape of shapes) {
		corners += shape.positions.length / 3;
		points += shape.indices.length;
	}
	const positions = new Float32Array(corners * 3);
	const numbers = new Float32Array(corners);
	const indices = new Uint32Array(points);
	[corners, points] = [0, 0];
	for (const [number, shape] of shapes.entries()) {
		positions.set(shape.positions, corners * 3);
		numbers.fill(number, corners, corners + shape.positions.length / 3);
		for (const index of shape.indices) indices[points++] = corners + index;
		corners += shape.positions.length / 3;
	}

	const mesh = new Mesh(name, scene);
	mesh.setVerticesData(VertexBuffer.PositionKind, positions);
	// A corner follows one caster, and all the way: Babylon has it follow up to four, by a weight each.
	mesh.setVerticesData(VertexBuffer.MatricesIndicesKind, numbers, false, 1);
	mesh.setVerticesData(VertexBuffer.MatricesWeightsKind, new Float32Array(corners).fill(1), false, 1);
	mesh.numBoneInfluencers = 1;
	mesh.setIndices(indices, corners);
	mesh.skeleton = skeleton;
	// A lamp asks a mesh's material which of its faces to leave out, and nothing else. This one has
	// no shader of its own, so there is none to compile.
	mesh.material = new Material('casters', scene);
	// A camera draws the layers it shares with a mesh. A lamp draws what it is given.
	mesh.layerMask = 0;
	return mesh;
}

/**
 * Fits each lamp's frustum round `casters` where they stand, and holds it there. A lamp's shadows
 * reach as far as its frustum. A lamp left to fit its own does so in every frame, and whatever a
 * shadow falls on is then sent to the GPU again in every frame a caster moves in. So a scene calls
 * this before it makes its effects, and again when its casters have come to stand somewhere else.
 * How far along its ray a lamp's shadows are kept (`shadowMinZ` and `shadowMaxZ`) is the scene's
 * to set first.
 */
export function fitLamps(lamps: DirectionalLight[], casters: AbstractMesh[]) {
	for (const caster of casters) caster.computeWorldMatrix(true);
	const fitted = new Matrix();
	for (const lamp of lamps) {
		// The lamp looks along its shadows, as the generator of them has it look.
		const view = Matrix.LookAtLH(lamp.position, lamp.position.add(lamp.getShadowDirection().normalizeToNew()), Vector3.Up());
		lamp.autoUpdateExtends = true;
		lamp.setShadowProjectionMatrix(fitted, view, casters);
		lamp.autoUpdateExtends = false;
		// A shadow's edge is as soft as a share of its lamp's frustum is wide (see `createEffects`).
		// The frustum is made as tall as it is wide, so that the edge is as soft one way as the other.
		const half = Math.max(lamp.orthoRight - lamp.orthoLeft, lamp.orthoTop - lamp.orthoBottom) / 2;
		const [across, up] = [(lamp.orthoLeft + lamp.orthoRight) / 2, (lamp.orthoBottom + lamp.orthoTop) / 2];
		[lamp.orthoLeft, lamp.orthoRight] = [across - half, across + half];
		[lamp.orthoBottom, lamp.orthoTop] = [up - half, up + half];
	}
}

/**
 * Has the shaders of every mesh in the scene made, a mesh at a time, before the scene is first
 * drawn. `compiled` is told how much of that is over, from 0 to 1.
 *
 * A mesh's shaders are made when it is first asked whether it is ready, and the browser's GPU
 * process reads them before it does anything else, the drawing of the page included. A scene that
 * is drawn asks every mesh at once, which stops whatever the page shows meanwhile for a fifth of a
 * second at a time. So the meshes are asked here, one by one. After each that has new shaders,
 * this waits for a frame, which the browser gives when that process has drawn the page again. The
 * page then writes no faster than the process reads, and is drawn between one mesh's shaders and
 * the next's.
 *
 * No mesh has shaders made until the table Babylon reads reflections from is ready, which it says
 * of itself and gives no sign of. And the shaders made are the ones the meshes are drawn with only
 * once the scene has set up the pass that ambient occlusion reads, as it does before it asks. So a
 * scene makes its effects (`createEffects`) before it calls this.
 */
export async function compileShaders(scene: Scene, compiled?: (done: number) => void) {
	while (!scene.environmentBRDFTexture.isReady()) await new Promise((later) => setTimeout(later, 16));
	scene.prePassRenderer?.update();
	const made = new Set<unknown>();
	for (const [index, mesh] of scene.meshes.entries()) {
		mesh.isReady(true);
		const effect = mesh.subMeshes?.[0]?.effect;
		if (!effect || made.has(effect)) continue;
		made.add(effect);
		compiled?.(index / scene.meshes.length);
		await new Promise((shown) => effect.executeWhenCompiled(() => requestAnimationFrame(shown)));
	}
	await scene.whenReadyAsync();
}

/**
 * Keeps every lamp's shadows in one picture, a tile each in the lamps' order, as a soft shadow is
 * worked out from them (see `SoftboxShadows` in materials.ts). A lamp's map says how far from the
 * lamp the nearest thing is, texel by texel. A softbox is broad, and what it leaves in shade is
 * what hides part of it: a share of a patch of the map, the wider the further the two are apart.
 * So the picture has every smaller copy of itself, and a patch of any width is read at a few
 * points, each from the copy whose texels are as far apart as the points are. A tile takes sixteen
 * points of each of its texels from a map that is larger than it.
 *
 * A patch takes in more than a surface and what hides it. A disc is drilled through, and a lamp
 * sees past every edge to what is far behind, or to nothing. A mean of distances would be drawn
 * out by those, by more than what hides the surface draws it in. So a tile keeps not a distance
 * but what falls off with it, e to the power of `FADING` times it and less: what is far behind
 * a surface then counts for next to nothing in a mean, however far it is.
 *
 * A smaller copy blends what hides a point with what does not, and can't say how far off the
 * first is. So the tile after the last lamp's holds a coarse copy of every tile, laid out as the
 * tiles are: the least distance in each of `BLOCKS` blocks across the tile, from up to 32 points
 * across the block.
 *
 * The picture is drawn again in a frame in which any of the maps was. `dispose` frees it.
 */
function tileShadows(scene: Scene, shadows: ShadowGenerator[]) {
	const engine = scene.getEngine();
	const tiles = new RenderTargetTexture(
		'shadow tiles',
		{ width: TILES.across * TILE, height: TILES.down * TILE },
		scene,
		{
			generateMipMaps: true,
			generateDepthBuffer: false,
			type: Constants.TEXTURETYPE_FLOAT,
			format: Constants.TEXTUREFORMAT_R,
			samplingMode: Texture.TRILINEAR_SAMPLINGMODE
		}
	);
	tiles.wrapU = tiles.wrapV = Texture.CLAMP_ADDRESSMODE;
	// A softbox is seldom as wide as it is tall, and neither is the patch of its tile that is read.
	tiles.anisotropicFilteringLevel = 16;

	const maps = shadows.map((_, lamp) => `map${lamp}`);
	const tiling = new EffectWrapper({
		engine,
		name: 'shadow tiles',
		fragmentShader: `
${maps.map((map) => `var ${map}: texture_depth_2d;`).join('\n')}
fn mean(map: texture_depth_2d,within: vec2f)->f32 {
let scale=f32(textureDimensions(map).x)/${TILE}.;
var sum=0.;
for (var point=0;point<16;point++) {
sum+=exp(-${FADING}.*textureLoad(map,vec2i((within+(vec2f(f32(point%4),f32(point/4))+0.5)/4.)*scale),0));
}
return sum/16.;
}
fn least(map: texture_depth_2d,block: vec2i)->f32 {
let scale=f32(textureDimensions(map).x)/${BLOCKS}.;
let points=i32(ceil(min(scale,32.)));
var kept=1.;
for (var point=0;point<points*points;point++) {
kept=min(kept,textureLoad(map,vec2i((vec2f(block)+(vec2f(f32(point%points),f32(point/points))+0.5)/f32(points))*scale),0));
}
return kept;
}
@fragment
fn main(input: FragmentInputs)->FragmentOutputs {
let texel=vec2i(fragmentInputs.position.xy);
let within=texel%vec2i(${TILE});
let tile=texel.x/${TILE}+${TILES.across}*(texel.y/${TILE});
let copy=select(-1,within.x/${BLOCKS}+${TILES.across}*(within.y/${BLOCKS}),tile==${maps.length} && within.x<${TILES.across * BLOCKS});
var kept=0.;
${maps.map((map, lamp) => `if (tile==${lamp}) {kept=mean(${map},vec2f(within));}\nif (copy==${lamp}) {kept=least(${map},within%vec2i(${BLOCKS}));}`).join('\n')}
fragmentOutputs.color=vec4f(kept,0.,0.,1.);
}`,
		samplerNames: maps,
		shaderLanguage: ShaderLanguage.WGSL
	});
	tiling.onApplyObservable.add(() => {
		for (const [lamp, map] of maps.entries()) tiling.effect.setDepthStencilTexture(map, shadows[lamp].getShadowMap());
	});

	let stale = true;
	for (const shadow of shadows) shadow.getShadowMap()?.onAfterUnbindObservable.add(() => (stale = true));
	const renderer = new EffectRenderer(engine);
	const drawn = scene.onAfterRenderTargetsRenderObservable.add(() => {
		if (!stale || !tiling.effect.isReady()) return;
		stale = false;
		renderer.render(tiling, tiles);
	});

	return {
		tiles,
		dispose() {
			scene.onAfterRenderTargetsRenderObservable.remove(drawn);
			renderer.dispose();
			tiling.dispose();
			tiles.dispose();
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
 * is there for its shadow alone: what mirrors a softbox is in shade where the softbox is hidden
 * (see `tileShadows`).
 * When it has moved, `redrawShadows` draws them once more. What a lamp's shadows reach is the
 * scene's to say: it fits each lamp's frustum (`fitLamps`) before it calls this, since a lamp left
 * to fit its own round the casters does so again in every frame. A frustum the scene fits again shades
 * the parts at once, from shadows drawn in the old one, so the scene has them redrawn before its
 * next frame. They are as soft in the new one as they were.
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

	// A softbox's shade is worked out from distances that a GPU must blend at their full precision
	// (see `tileShadows`). One that can't is given the shadows of the lamps that light, and no more.
	const shading = scene.getEngine().getCaps().textureFloatLinearFiltering;
	if (!shading) lamps = lamps.filter((lamp) => lamp.intensity > 0);

	// A lamp puts no light on bare metal (see `lampLit` in materials.ts), so it is not told of a part
	// made of it. Such a part's shader then has no lamp to work out, and no shadow to read and throw
	// away: on a subject that is mostly metal, that is most of what its lamps' shadows cost.
	const mirrors = parts.filter((part) => !lampLit(part.material));
	for (const lamp of lamps) {
		if (lamp.intensity > 0) lamp.excludedMeshes = [...new Set([...lamp.excludedMeshes, ...mirrors])];
	}

	casters.follow();
	const shadows = lamps.map((lamp, index) => {
		// A shadow that hardens where its caster touches the ground costs several times a plain
		// soft one, in every pixel the lamp reaches. The key's shadow is the one that is seen to
		// touch the ground. It reads its map many times a pixel, far apart, and on a map larger
		// than 2048 those reads cost four times as much and show nothing more.
		const hardening = index === 0;
		// A lamp that gives no light shades only what mirrors its softbox, from a map no larger than
		// its tile. And no part is lit by it, so that no part's shader has it to work out: a lamp
		// lights only the meshes it is told to, once it is told of any, and this one is told of a
		// mesh no camera draws.
		const unlit = lamp.intensity === 0;
		const caster = unlit ? casters.reflection : casters.mesh;
		if (unlit) lamp.includedOnlyMeshes = [caster];
		const size = unlit ? TILE : hardening ? 2048 : Infinity;
		// Both kinds of shadow read the depths a lamp's map keeps, and nothing of its colours. A map
		// has them all the same, in one channel or in four, and one is a quarter of the memory.
		const shadow = new ShadowGenerator(
			Math.min(quality.shadowMapSize, size),
			lamp,
			undefined,
			undefined,
			true
		);
		shadow.addShadowCaster(caster, false);
		if (hardening) {
			shadow.useContactHardeningShadow = true;
			if (!quality.fullShadowFilter) shadow.filteringQuality = ShadowGenerator.QUALITY_LOW;
		} else shadow.usePercentageCloserFiltering = true;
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
	const tiled = shading ? tileShadows(scene, shadows) : undefined;
	if (tiled) shadeSoftboxes(scene, { tiles: tiled.tiles, shadows });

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
		if (quality.occlusionSamples === 32) occlusion.bilateralSamples = 8;
		occlusion.textureSamples = samples;
		// Set to reach 5 cm, so that a part darkens the seat it stands on, and what stands just clear
		// of another darkens it too, as a spoke does the disc behind it: a softbox's shade passes over
		// what is that near (see `SoftboxShadows` in materials.ts). `epsilon` is how far behind its
		// neighbour a point must lie to be shaded, and the 2 cm it starts at would pass over every seat
		// on the wheel.
		occlusion.radius = 0.05;
		occlusion.epsilon = 0.001;
		occlusion.totalStrength = 2.2;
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
	image.bloomThreshold = 2.5;
	image.bloomWeight = 0.14;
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
			tiled?.dispose();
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
