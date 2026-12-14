import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import type { Material } from '@babylonjs/core/Materials/material.js';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines.js';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { ShaderLanguage } from '@babylonjs/core/Materials/shaderLanguage.js';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh.js';
import { RegisterClass } from '@babylonjs/core/Misc/typeStore.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { FEATHER, ROOM, SOFTBOXES } from './environment.ts';
import { prune } from './shaders.ts';
import { dataTexture, type carbonWeave } from './textures.ts';

/** A list of numbers as WGSL writes them, each with its decimal point. */
const numbers = (list: number[]) => list.map((each) => each.toFixed(5)).join(',');
/** The softboxes' `values`, as a WGSL array of vectors with `size` parts each. */
const vectors = (size: 2 | 3, values: (softbox: (typeof SOFTBOXES)[number], index: number) => number[]) =>
	`array<vec${size}f,${SOFTBOXES.length}>(${SOFTBOXES.map((softbox, index) => `vec${size}f(${numbers(values(softbox, index))})`).join(',')})`;

/**
 * How far from a surface, in metres, what hides a softbox from it still shades it. A softbox is
 * broad, so what hides a share of it nearby hides less and less of it from further off, and the
 * shade thins out to nothing by here.
 */
const REACH = 0.35;
/**
 * How many texels each way a lamp's shadows are kept at for what mirrors the lamp's softbox, as a
 * tile of one picture (see `tileShadows` in effects.ts).
 */
export const TILE = 256;
/**
 * How many tiles there are across the picture of them, and down it: one to a softbox, and one
 * after the last for the tiles' coarse copies.
 */
export const TILES = { across: 4, down: Math.ceil((SOFTBOXES.length + 1) / 4) };
/** How many blocks across a tile the least distance from its lamp is kept for. */
export const BLOCKS = 20;
/**
 * The widest patch of a tile that is read, as a share of the tile from the patch's middle to its
 * edge: two blocks, which is as far as the blocks about a point are looked at.
 */
const WIDEST = 2 / BLOCKS;
/**
 * How fast what a tile keeps falls off with distance from its lamp: by e times in one part in
 * this many of the lamp's depth.
 */
export const FADING = 20;
/**
 * The shadows of a scene's lamps, one to a softbox in the softboxes' order, and one picture of
 * them all: a tile each, in rows.
 */
type Shade = { tiles: BaseTexture; shadows: ShadowGenerator[] };
const softboxShade = new WeakMap<Scene, Shade>();
/**
 * Has a scene's surfaces darken where a softbox they mirror is hidden (see `SoftboxShadows`). With
 * no `shade`, nothing hides a softbox again.
 */
export function shadeSoftboxes(scene: Scene, shade?: Shade) {
	if (shade) softboxShade.set(scene, shade);
	else softboxShade.delete(scene);
	scene.markAllMaterialsAsDirty(Constants.MATERIAL_AllDirtyFlag);
}

/**
 * Lets what hides a softbox from a surface darken the surface. Lacquer and bare metal are lit by
 * the room alone (see `material`), which Babylon mirrors in them as if nothing stood between: a
 * spoke casts nothing on the disc behind it, and every part looks laid on the one beneath. A lamp
 * stands where each softbox is, so a lamp's shadow map says what stands between a point and that
 * softbox (see `shadeSoftboxes`). A surface's reflection of the room is dimmed here by as much of
 * it as comes from the softboxes that are hidden, and by how much of each is.
 *
 * A reflection is spread about the way a mirror would send it, by more the rougher the surface,
 * and takes light from each softbox by how much of that spread the softbox fills. The rest of it
 * is the unlit room's, which nothing hides.
 *
 * A softbox is not a point. What stands a little way in front of a surface hides all of the
 * softbox from a patch the shape of itself, with an edge. From further off it hides only a share
 * of the softbox, from a wider patch, and from `REACH` it hides nothing to speak of. So a softbox's
 * shade is read in two steps. The first asks how far in front of the point whatever hides the
 * softbox is, taken over the widest patch of the lamp's map that is read. The second asks how much
 * of a patch as wide as the softbox is, seen from that far, is nearer the lamp than the point is:
 * that share of the softbox is hidden. The first step reads the least distances the lamps' tiles
 * are kept with, in the sixteen blocks about the point, and the second reads the tile once, which
 * keeps a patch of any width as texels that wide (see `tileShadows` in effects.ts).
 */
class SoftboxShadows extends MaterialPluginBase {
	/** Each softbox's lamp's view of the scene, as its map has it. */
	private readonly views = new Float32Array(16 * SOFTBOXES.length);
	/**
	 * How much of each lamp's tile a metre is, across it and up it, and how much of the lamp's
	 * depth: four numbers to a lamp, the last unused.
	 */
	private readonly scales = new Float32Array(4 * SOFTBOXES.length);

	constructor(material: Material) {
		// The define keeps this shader apart from one with the same defines and none of this code.
		super(material, 'SoftboxShadows', 200, { SOFTBOXSHADOWS: false }, true, true);
		// What it binds is the scene's, and the same for every draw.
		this._bindsMaterialValuesOnly = true;
	}

	override getClassName() {
		return 'SoftboxShadows';
	}

	override isCompatible(language: ShaderLanguage) {
		return language === ShaderLanguage.WGSL;
	}

	override prepareDefines(defines: MaterialDefines, scene: Scene) {
		defines.SOFTBOXSHADOWS = softboxShade.has(scene);
	}

	override getSamplers(samplers: string[]) {
		samplers.push('softboxTiles');
	}

	override getUniforms() {
		return {
			ubo: [
				{ name: 'softboxViews', size: 16, type: 'mat4', arraySize: SOFTBOXES.length },
				{ name: 'softboxScales', size: 4, type: 'vec4', arraySize: SOFTBOXES.length }
			]
		};
	}

	override bindForSubMesh(uniforms: UniformBuffer, scene: Scene, _engine: AbstractEngine, subMesh: SubMesh) {
		const shade = softboxShade.get(scene);
		if (!shade || !subMesh.effect) return;
		for (const [softbox, shadow] of shade.shadows.entries()) {
			const view = shadow.getTransformMatrix();
			view.copyToArray(this.views, 16 * softbox);
			// A view takes a metre to two shares of its width, from -1 to 1, and a tile is one wide.
			this.scales[4 * softbox] = 0.5 * Math.hypot(view.m[0], view.m[4], view.m[8]);
			this.scales[4 * softbox + 1] = 0.5 * Math.hypot(view.m[1], view.m[5], view.m[9]);
			this.scales[4 * softbox + 2] = Math.hypot(view.m[2], view.m[6], view.m[10]);
		}
		uniforms.updateMatrices('softboxViews', this.views);
		uniforms.updateFloatArray('softboxScales', this.scales);
		subMesh.effect.setTexture('softboxTiles', shade.tiles);
	}

	override getCustomCode(shaderType: string) {
		if (shaderType !== 'fragment') return null;
		const count = SOFTBOXES.length;
		return {
			// `softboxSeen` is how much of a softbox a point sees, from 0 to 1. Distances from the
			// softbox's lamp are shares of the lamp's depth, and places in its tile shares of the tile:
			// `perMetre` is how much of each a metre is.
			// The point's surface is taken to be flat, so `slope` is how its distance from the lamp
			// grows across the tile, and what is read to one side of the point is set against the
			// surface there.
			//
			// The sixteen blocks about the point are read four at a time, in the order a GPU gathers
			// them: `aside` and `above` are how far to the side each column and row of them is, as
			// shares of the widest patch. A block counts for less the further off it is, down to
			// nothing where that patch ends: so nothing comes or goes at once as the point moves. A
			// block's least distance is nearer than a sloping surface is at the block's middle, by as
			// much as `lift`, so what stands nearer the surface than that is passed over: ambient
			// occlusion shades what is that near (see effects.ts). A map keeps a surface a little
			// further from its lamp than it is (see effects.ts), so a surface that faces its lamp is
			// nearer than the map has it, and is not in its own shade.
			//
			// A patch whose mean is that of the surface hides nothing, and one whose mean is that of
			// what hides the softbox, as far off as the blocks have it, hides the softbox whole:
			// between the two, the share of the patch that is nearer than the surface is hidden. The
			// mean of a sloping surface is more than what the tile keeps at its middle, by `flat`.
			CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef SOFTBOXSHADOWS
var softboxTilesSampler: sampler;var softboxTiles: texture_2d<f32>;
const softboxToward=${vectors(3, ({ toward }) => toward)};
const softboxRight=${vectors(3, ({ right }) => right)};
const softboxUp=${vectors(3, ({ up }) => up)};
const softboxSize=${vectors(2, ({ width, height }) => [width, height])};
const softboxLight=array<f32,${count}>(${numbers(SOFTBOXES.map(({ radiance }) => (radiance[0] + radiance[1] + radiance[2]) / 3))});
const softboxTile=${vectors(2, (_, softbox) => [softbox % TILES.across, Math.floor(softbox / TILES.across)])};
const softboxPicture=vec2f(${numbers([TILES.across * TILE, TILES.down * TILE])});
const softboxCopies=vec2f(${numbers([(SOFTBOXES.length % TILES.across) * TILE, Math.floor(SOFTBOXES.length / TILES.across) * TILE])});
fn softboxSeen(softbox: i32,view: mat4x4f,perMetre: vec3f,position: vec3f,normal: vec3f)->f32 {
let clip=view*vec4f(position,1.);
let middle=0.5*clip.xy+vec2f(0.5);
if (clip.z<=0. || clip.z>=1. || any(middle<vec2f(0.)) || any(middle>vec2f(1.))) {return 1.;}
let facing=view*vec4f(normal,0.);
let slope=-0.5*perMetre.z*perMetre.z*facing.xy/(perMetre.xy*perMetre.xy*min(facing.z,-0.2*perMetre.z));
let size=softboxSize[softbox]*perMetre.xy;
let wide=min(${numbers([REACH])}*size,vec2f(${numbers([WIDEST])}));
let lift=(abs(slope.x)+abs(slope.y))*${numbers([0.5 / BLOCKS])};
let tile=softboxTile[softbox];
let place=middle*${BLOCKS}.;
let first=clamp(floor(place-0.5)-1.,vec2f(0.),vec2f(${BLOCKS - 4}.));
let aside=(first.x+vec4f(0.5,1.5,2.5,3.5)-place.x)*${numbers([1 / BLOCKS])}/wide.x;
let above=(first.y+vec4f(0.5,1.5,2.5,3.5)-place.y)*${numbers([1 / BLOCKS])}/wide.y;
let rise=slope*wide;
var gaps=0.;var hiding=0.;
for (var corner=0;corner<4;corner++) {
let four=textureGather(0,softboxTiles,softboxTilesSampler,(softboxCopies+tile*${BLOCKS}.+first+vec2f(f32(1+2*(corner%2)),f32(1+2*(corner/2))))/softboxPicture);
let right=select(aside.xy,aside.zw,corner%2==1).xyyx;
let up=select(above.xy,above.zw,corner/2==1).yyxx;
let counts=max(1.-right*right-up*up,vec4f(0.));
let nearer=max(clip.z-lift+rise.x*right+rise.y*up-four,vec4f(0.));
gaps+=dot(counts*nearer,nearer);hiding+=dot(counts,nearer);
}
if (hiding<0.0005*perMetre.z) {return 1.;}
let gap=gaps/(hiding*perMetre.z);
let narrow=clamp(gap*size,vec2f(${numbers([0.5 / TILE])}),vec2f(${numbers([WIDEST])}));
let whole=exp(${FADING}.*max(gap,0.004)*perMetre.z)-1.;
let bend=max(abs(${FADING}.*slope*narrow),vec2f(0.001));
let flat=bend.x*bend.y/(sinh(bend.x)*sinh(bend.y));
let at=clamp(middle,narrow,vec2f(1.)-narrow);
let mean=textureSampleGrad(softboxTiles,softboxTilesSampler,(tile+at)*vec2f(${numbers([1 / TILES.across, 1 / TILES.down])}),vec2f(${numbers([2 / TILES.across])}*narrow.x,0.),vec2f(0.,${numbers([2 / TILES.down])}*narrow.y)).r;
let hidden=clamp((mean*exp(${FADING}.*(clip.z+dot(slope,at-middle)))*flat-1.)/whole,0.,1.);
return mix(1.-hidden,1.,smoothstep(${numbers([0.4 * REACH, REACH])},gap));
}
fn softboxLights(reflected: vec3f,alpha: f32)->array<f32,${count}> {
let spread=2.*alpha;
var lights: array<f32,${count}>;
for (var softbox=0;softbox<${count};softbox++) {
let along=max(dot(reflected,softboxToward[softbox]),1e-4);
let across=abs(vec2f(dot(reflected,softboxRight[softbox]),dot(reflected,softboxUp[softbox])))/along;
let size=softboxSize[softbox];
let share=vec2f(1.)-smoothstep(${numbers([1 - FEATHER])}*size-spread,size+spread,across);
let filled=min(4.*size.x*size.y/(3.1416*spread*spread+1e-4),1.);
lights[softbox]=softboxLight[softbox]*share.x*share.y*filled;
}
return lights;
}
fn softboxesSeen(reflected: vec3f,lights: array<f32,${count}>,seen: array<f32,${count}>)->f32 {
let room=${numbers([ROOM.floor])}+${numbers([ROOM.ceiling])}*max(reflected.y,0.);
var lit=room;var all=room;
for (var softbox=0;softbox<${count};softbox++) {all+=lights[softbox];lit+=lights[softbox]*seen[softbox];}
return lit/all;
}
#endif`,
			// A reflection takes light from few of the softboxes, and from none where it is sharp and
			// turned from them all. Only the tiles of those it takes light from are read. A lamp's map
			// can't say what a surface that its rays only graze is hidden by, so there the softbox
			// counts as seen, and its tile is not read either.
			CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#if defined(SOFTBOXSHADOWS) && defined(REFLECTION) && !defined(UNLIT)
#ifdef ANISOTROPIC
let softboxMirrored=reflect(-viewDirectionW,anisotropicOut.anisotropicNormal);
#else
let softboxMirrored=reflect(-viewDirectionW,normalW);
#endif
let softboxLit=softboxLights(softboxMirrored,alphaG);
var softboxRead=softboxLit;
#ifdef CLEARCOAT
let softboxCoatMirrored=reflect(-viewDirectionW,clearcoatOut.clearCoatNormalW);
let softboxCoatLit=softboxLights(softboxCoatMirrored,convertRoughnessToAverageSlope(clearcoatOut.clearCoatRoughness));
for (var softbox=0;softbox<${count};softbox++) {softboxRead[softbox]+=softboxCoatLit[softbox];}
#endif
var softboxShown=array<f32,${count}>(${numbers(SOFTBOXES.map(() => 1))});
for (var softbox=0;softbox<${count};softbox++) {
let faced=smoothstep(0.,0.2,dot(geometricNormalW,softboxToward[softbox]));
if (softboxRead[softbox]*faced>0.) {softboxShown[softbox]=mix(1.,softboxSeen(softbox,uniforms.softboxViews[softbox],uniforms.softboxScales[softbox].xyz,fragmentInputs.vPositionW,geometricNormalW),faced);}
}
finalRadianceScaled*=softboxesSeen(softboxMirrored,softboxLit,softboxShown);
#ifdef CLEARCOAT
clearcoatOut.finalClearCoatRadianceScaled*=softboxesSeen(softboxCoatMirrored,softboxCoatLit,softboxShown);
#endif
#endif`
		};
	}
}
// A copy of a material is given a plugin of the class registered under the plugin's name.
RegisterClass('BABYLON.SoftboxShadows', SoftboxShadows);

/** How a surface answers light. Colours are linear. */
export type Look = {
	colour: [red: number, green: number, blue: number];
	/** The colour as a picture over the part, which `colour` then tints. */
	picture?: BaseTexture;
	/** 1 for bare metal, 0 for everything else. */
	metallic: number;
	roughness: number;
	/**
	 * How the surface differs from place to place: a picture whose green is the part of `roughness`
	 * that a place has, from 0 to 1, and whose blue is the part of `metallic`.
	 */
	finish?: BaseTexture;
	/** A lacquer over the surface, by its own roughness: near 0 for a wet gloss. */
	clearCoat?: number;
	/** Relief in the lacquer's own surface, as sprayed paint has: its orange peel. */
	peel?: BaseTexture;
	normal?: BaseTexture;
	/**
	 * For metal scored in fine lines that run the way u grows, as a lathe or a brake pad leaves
	 * it: how far, from 0 to 1, a highlight is stretched across them.
	 */
	brushed?: number;
	/** The part's vertices say how open they are, as `meshFrom` takes it, and it is darker where they are shut in. */
	openness?: boolean;
	/**
	 * For a surface that is not metal: how much of the light that such a surface mirrors this one
	 * does, from 0 to 1. Rubber is full of pits too fine to see, and mirrors about half.
	 */
	mirrors?: number;
};

export function material(scene: Scene, name: string, look: Look) {
	const pbr = new PBRMaterial(name, scene);
	// Babylon lets a material name its shader, and with the name say what is done to the shader's
	// text before the browser is given it. The name stays. The text loses what it never calls.
	pbr.customShaderNameResolve = (shader, _uniforms, _buffers, _samplers, _defines, _attributes, options) => {
		if (options) options.processFinalCode = (_stage, code) => prune(code);
		return shader;
	};
	pbr.albedoColor = new Color3(...look.colour);
	pbr.metallic = look.metallic;
	pbr.roughness = look.roughness;
	if (look.mirrors !== undefined) pbr.metallicF0Factor = look.mirrors;
	pbr.albedoTexture = look.picture ?? null;
	pbr.bumpTexture = look.normal ?? null;
	if (look.finish) {
		pbr.metallicTexture = look.finish;
		pbr.useRoughnessFromMetallicTextureAlpha = false;
		pbr.useRoughnessFromMetallicTextureGreen = true;
		pbr.useMetallnessFromMetallicTextureBlue = true;
	}
	// Widens a highlight where the surface curves faster than the pixels can follow, so a
	// polished edge doesn't sparkle as it moves.
	pbr.enableSpecularAntiAliasing = true;
	if (look.clearCoat !== undefined) {
		pbr.clearCoat.isEnabled = true;
		pbr.clearCoat.roughness = look.clearCoat;
		pbr.clearCoat.bumpTexture = look.peel ?? null;
	}
	// A lacquer mirrors the room, softboxes and all, and so does bare metal. A lamp stands where a
	// softbox is (see environment.ts), and its own highlight would be that softbox mirrored a
	// second time, as a white haze over the part. So a lamp lights what is under a lacquer and no
	// more, and bare metal is lit by the room alone.
	// What mirrors the room is darkened by what hides a softbox from it. Rubber and bare paint
	// mirror too little of the room for that to show, and are left as the lamps' shadows have them.
	if (look.clearCoat !== undefined || look.metallic === 1) {
		pbr.specularIntensity = 0;
		new SoftboxShadows(pbr);
	}
	if (look.brushed) {
		pbr.anisotropy.isEnabled = true;
		pbr.anisotropy.intensity = look.brushed;
		// Scoring is rough across its lines, which is the way v grows.
		pbr.anisotropy.direction.set(0, 1);
	}
	if (look.openness) {
		// A ramp from black to white, read at each point's openness. It dims the light of the
		// room and of the lamps alike, which is what the bottom of a groove sees less of.
		const ramp = dataTexture(scene, Uint8Array.from({ length: 1024 }, (_, byte) => (byte % 4 === 3 ? 255 : byte >> 2)), 256, 1);
		ramp.wrapU = ramp.wrapV = Texture.CLAMP_ADDRESSMODE;
		ramp.coordinatesIndex = 1;
		pbr.ambientTexture = ramp;
		pbr.ambientTextureImpactOnAnalyticalLights = 1;
	}
	return pbr;
}

/**
 * Whether a lamp puts any light on a material. It puts none on bare metal, lacquered or not, which
 * has no colour of its own for a lamp to light and takes no highlight from one (see `material`).
 */
export const lampLit = (look: Material | null) =>
	!(look instanceof PBRMaterial && look.metallic === 1 && !look.metallicTexture && look.specularIntensity === 0);

/**
 * Lacquered carbon fibre. The fibres are a dark metal whose highlight is stretched across each
 * tow, and the lacquer over them is smooth: it follows the part, not the weave beneath it.
 * `repeats` is how many times the weave repeats across the part's texture coordinates. Across u
 * it is rounded to a whole number, so the weave meets itself where a turned part closes.
 * `lacquer` is the lacquer's roughness: 0.03 for a gloss, and about 0.25 for a satin finish.
 */
export function carbonFibre(
	scene: Scene,
	name: string,
	weave: ReturnType<typeof carbonWeave>,
	repeats: [u: number, v: number],
	lacquer = 0.03
) {
	// A texture holds its own repeat, so each part takes copies. They share the GPU's texture.
	const [colour, normal, anisotropy] = [weave.colour, weave.normal, weave.anisotropy].map(
		(texture) => {
			const copy = texture.clone();
			[copy.uScale, copy.vScale] = [Math.round(repeats[0]), repeats[1]];
			return copy;
		}
	);
	const pbr = material(scene, name, {
		colour: [1, 1, 1],
		metallic: 1,
		roughness: 0.4,
		clearCoat: lacquer,
		normal
	});
	pbr.albedoTexture = colour;
	pbr.anisotropy.isEnabled = true;
	pbr.anisotropy.intensity = 1;
	pbr.anisotropy.texture = anisotropy;
	return pbr;
}
