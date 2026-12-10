import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { prune } from './shaders.ts';
import { dataTexture, type carbonWeave } from './textures.ts';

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
	if (look.clearCoat !== undefined || look.metallic === 1) pbr.specularIntensity = 0;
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
