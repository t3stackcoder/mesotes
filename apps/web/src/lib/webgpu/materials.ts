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
import { Logger } from '@babylonjs/core/Misc/logger.js';
import { RegisterClass } from '@babylonjs/core/Misc/typeStore.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { LAMPS, ROOM, SOFTBOXES } from './environment.ts';
import { prune } from './shaders.ts';
import { dataTexture, type carbonWeave } from './textures.ts';

/** A list of numbers as WGSL writes them, each with its decimal point. */
const numbers = (list: number[]) => list.map((each) => each.toFixed(5)).join(',');
/** The softboxes' `values`, as a WGSL array of vectors with `size` parts each. */
const vectors = (size: 2 | 3, values: (softbox: (typeof SOFTBOXES)[number]) => number[]) =>
	`array<vec${size}f,${SOFTBOXES.length}>(${SOFTBOXES.map((softbox) => `vec${size}f(${numbers(values(softbox))})`).join(',')})`;

/** Where Babylon's shader ends a lamp's part of the light, as a pattern, and what `SoftboxShadows` puts after it. */
const [LAMP_ENDS, LAMP_ENDED] = ['aggShadow\\+=shadow;numLights\\+=1\\.0;', 'softboxAt(preInfo.L)'];
/** Whether it has been said that a shader has lamps and no place where one's part ends. */
let warned = false;

/** The softboxes that have no lamp to light the scene by, as their places in `SOFTBOXES`. */
const SHADE_ONLY = SOFTBOXES.map((_, softbox) => softbox).slice(LAMPS);
/** A scene's shadows of what hides each softbox, in the softboxes' order. */
const softboxShadows = new WeakMap<Scene, ShadowGenerator[]>();
/**
 * Has a scene's surfaces darken where a softbox they mirror is hidden (see `SoftboxShadows`).
 * `shadows` are those of a lamp where each softbox stands, in the softboxes' order. With none,
 * nothing hides a softbox again.
 */
export function shadeSoftboxes(scene: Scene, shadows?: ShadowGenerator[]) {
	if (shadows) softboxShadows.set(scene, shadows);
	else softboxShadows.delete(scene);
	scene.markAllMaterialsAsDirty(Constants.MATERIAL_AllDirtyFlag);
}

/**
 * Lets what hides a softbox from a surface darken the surface. Lacquer and bare metal are lit by
 * the room alone (see `material`), which Babylon mirrors in them as if nothing stood between: a
 * spoke casts nothing on the disc behind it, and every part looks laid on the one beneath. A lamp
 * stands where each softbox is, so a lamp's shadow at a point says whether the point sees that
 * softbox (see `shadeSoftboxes`). A surface's reflection of the room is dimmed here by as much of
 * it as comes from the softboxes that are hidden.
 *
 * A reflection is spread about the way a mirror would send it, by more the rougher the surface,
 * and takes light from each softbox by how much of that spread the softbox fills. The rest of it
 * is the unlit room's, which nothing hides.
 *
 * The first `LAMPS` softboxes' lamps light the scene, and Babylon reads their shadows for that.
 * Those are taken where Babylon has just added each to the lamps' sum, the one place in the shader
 * where each lamp's own shadow is still known, and nothing more is read from their maps. That
 * place is found by its text, so a Babylon that words it differently leaves those two shadows
 * out. `material` says so when it does. The other softboxes' lamps give no light, and Babylon
 * leaves them out of its shaders, where each would cost what a lamp that lights does. Their
 * shadows are read here, each from its lamp's map.
 */
class SoftboxShadows extends MaterialPluginBase {
	/** Each unlit softbox's lamp's view of the scene, as its map has it. */
	private readonly views = new Float32Array(16 * SHADE_ONLY.length);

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
		defines.SOFTBOXSHADOWS = softboxShadows.has(scene);
	}

	override getSamplers(samplers: string[]) {
		samplers.push(...SHADE_ONLY.map((softbox) => `softboxMap${softbox}`));
	}

	override getUniforms() {
		return { ubo: [{ name: 'softboxViews', size: 16, type: 'mat4', arraySize: SHADE_ONLY.length }] };
	}

	override bindForSubMesh(uniforms: UniformBuffer, scene: Scene, _engine: AbstractEngine, subMesh: SubMesh) {
		const shadows = softboxShadows.get(scene);
		if (!shadows || !subMesh.effect) return;
		for (const [place, softbox] of SHADE_ONLY.entries()) {
			shadows[softbox].getTransformMatrix().copyToArray(this.views, 16 * place);
			subMesh.effect.setDepthStencilTexture(`softboxMap${softbox}`, shadows[softbox].getShadowMapForRendering());
		}
		uniforms.updateMatrices('softboxViews', this.views);
	}

	override getCustomCode(shaderType: string) {
		if (shaderType !== 'fragment') return null;
		const count = SOFTBOXES.length;
		return {
			// A softbox is hidden from a point where the point is further from the softbox's lamp than
			// what the lamp's map has there. A softbox is broad, and so is the edge of what it leaves in
			// shade: the map is read over three texels each way, most heavily at the point, in four
			// reads that are each the GPU's blend of four. Over that width a surface that slopes from
			// the lamp comes nearer to it and goes further, so each read asks for the surface's own
			// depth where it is made, and half a texel's less: a texel holds one depth for its whole width.
			CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef SOFTBOXSHADOWS
${SHADE_ONLY.map((softbox) => `var softboxMap${softbox}Sampler: sampler_comparison;var softboxMap${softbox}: texture_depth_2d;`).join('\n')}
const softboxToward=${vectors(3, ({ toward }) => toward)};
const softboxRight=${vectors(3, ({ right }) => right)};
const softboxUp=${vectors(3, ({ up }) => up)};
const softboxSize=${vectors(2, ({ width, height }) => [width, height])};
const softboxLight=array<f32,${count}>(${numbers(SOFTBOXES.map(({ radiance }) => (radiance[0] + radiance[1] + radiance[2]) / 3))});
fn softboxAt(toward: vec3f)->i32 {
for (var softbox=0;softbox<${count};softbox++) {if (dot(toward,softboxToward[softbox])>0.9995) {return softbox;}}
return -1;
}
fn softboxShadow(map: texture_depth_2d,compare: sampler_comparison,view: mat4x4f,position: vec3f,normal: vec3f)->f32 {
let clip=view*vec4f(position,1.);
let size=vec2f(textureDimensions(map));
let texels=(0.5*clip.xy+vec2f(0.5))*size;
if (clip.z<0. || clip.z>1. || any(texels<vec2f(0.)) || any(texels>size)) {return 1.;}
let rows=transpose(mat3x3f(view[0].xyz,view[1].xyz,view[2].xyz));
let scale=vec3f(length(rows[0]),length(rows[1]),length(rows[2]));
let facing=(view*vec4f(normal,0.)).xyz/scale;
let slope=-2.*scale.z*facing.xy/(min(facing.z,-0.2)*scale.xy*size);
let depth=clip.z-0.5*(abs(slope.x)+abs(slope.y));
let part=fract(texels+vec2f(0.5));
let corner=texels-part;
let weightAcross=vec2f(3.-2.*part.x,1.+2.*part.x);
let weightUp=vec2f(3.-2.*part.y,1.+2.*part.y);
let stepAcross=vec2f((2.-part.x)/weightAcross.x-1.,part.x/weightAcross.y+1.);
let stepUp=vec2f((2.-part.y)/weightUp.x-1.,part.y/weightUp.y+1.);
var lit=0.;
for (var up=0;up<2;up++) {for (var across=0;across<2;across++) {
let tap=vec2f(stepAcross[across],stepUp[up]);
lit+=weightAcross[across]*weightUp[up]*textureSampleCompareLevel(map,compare,(corner+tap)/size,depth+dot(tap-part,slope));
}}
return lit/16.;
}
fn softboxLights(reflected: vec3f,alpha: f32)->array<f32,${count}> {
let spread=2.*alpha;
var lights: array<f32,${count}>;
for (var softbox=0;softbox<${count};softbox++) {
let along=max(dot(reflected,softboxToward[softbox]),1e-4);
let across=abs(vec2f(dot(reflected,softboxRight[softbox]),dot(reflected,softboxUp[softbox])))/along;
let size=softboxSize[softbox];
let share=vec2f(1.)-smoothstep(0.8*size-spread,size+spread,across);
let filled=min(4.*size.x*size.y/(3.1416*spread*spread+1e-4),1.);
lights[softbox]=softboxLight[softbox]*share.x*share.y*filled;
}
return lights;
}
fn softboxesSeen(reflected: vec3f,lights: array<f32,${count}>,shadows: array<f32,${count}>)->f32 {
let room=${numbers([ROOM.floor])}+${numbers([ROOM.ceiling])}*max(reflected.y,0.);
var seen=room;var all=room;
for (var softbox=0;softbox<${count};softbox++) {all+=lights[softbox];seen+=lights[softbox]*shadows[softbox];}
return seen/all;
}
#endif`,
			CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#ifdef SOFTBOXSHADOWS
var softboxShadows=array<f32,${count}>(${numbers(SOFTBOXES.map(() => 1))});
#endif`,
			// Each lamp's part of the light ends here, with its shadow known. `preInfo.L` is the way to
			// the lamp, so to its softbox. A lamp's map can't say what a surface that its rays only
			// graze is hidden by, so there the softbox counts as seen.
			[`!${LAMP_ENDS}`]: `$0
#ifdef SOFTBOXSHADOWS
{let softbox=softboxAt(preInfo.L);if (softbox>=0) {softboxShadows[softbox]=mix(1.,shadow,smoothstep(0.,0.2,preInfo.NdotL));}}
#endif`,
			// A reflection takes light from few of the softboxes, and from none where it is sharp and
			// turned from them all. Only the maps of those it takes light from are read. A lamp's map
			// can't say what a surface that its rays only graze is hidden by, so there the softbox
			// counts as seen, and its map is not read either.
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
${SHADE_ONLY.map(
	(softbox, place) =>
		`{let faced=smoothstep(0.,0.2,dot(geometricNormalW,softboxToward[${softbox}]));if (softboxRead[${softbox}]*faced>0.) {softboxShadows[${softbox}]=mix(1.,softboxShadow(softboxMap${softbox},softboxMap${softbox}Sampler,uniforms.softboxViews[${place}],fragmentInputs.vPositionW,geometricNormalW),faced);}}`
).join('\n')}
finalRadianceScaled*=softboxesSeen(softboxMirrored,softboxLit,softboxShadows);
#ifdef CLEARCOAT
clearcoatOut.finalClearCoatRadianceScaled*=softboxesSeen(softboxCoatMirrored,softboxCoatLit,softboxShadows);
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
	pbr.customShaderNameResolve = (shader, _uniforms, _buffers, _samplers, defines, _attributes, options) => {
		if (options) {
			const shaded = !Array.isArray(defines) && defines.SOFTBOXSHADOWS;
			options.processFinalCode = (stage, code) => {
				if (stage === 'fragment' && shaded && !warned && /\blight0\b/.test(code) && !code.includes(LAMP_ENDED)) {
					warned = true;
					Logger.Warn("This Babylon ends a lamp's part of a shader in other words: nothing hides a softbox (see materials.ts).");
				}
				return prune(code);
			};
		}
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
