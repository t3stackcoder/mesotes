import { Constants } from '@babylonjs/core/Engines/constants.js';
import { HDRFiltering } from '@babylonjs/core/Materials/Textures/Filtering/hdrFiltering.js';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture.js';
// Lets a texture carry the spherical harmonics that light rough surfaces.
import '@babylonjs/core/Materials/Textures/baseTexture.polynomial.js';
import { CubeMapToSphericalPolynomialTools } from '@babylonjs/core/Misc/HighDynamicRange/cubemapToSphericalPolynomial.js';
import { ToHalfFloat } from '@babylonjs/core/Misc/halfFloat.js';
import type { Scene } from '@babylonjs/core/scene.js';

type Triple = [number, number, number];

const dot = (a: Triple, b: Triple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Triple, b: Triple): Triple => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const unit = (a: Triple): Triple => {
	const length = Math.hypot(...a);
	return [a[0] / length, a[1] / length, a[2] / length];
};

/**
 * The studio's lights, as a photographer would set them for a subject that is walked around: a
 * key softbox in front and a cooler one behind, so that whichever side is looked at, one lights
 * it and the other draws its far edge. A strip light stands at each side, for the edges that
 * face neither. A dim fill and a broad dim card are in front, and a card is behind: the cards
 * are what a face turned to the camera mirrors. The one behind is narrow. A flat face there, as
 * a brake disc's is, mirrors the whole of a broad card and is one even tone. It finds the edge of
 * a narrow one as the subject is walked around, and the highlight crosses it.
 *
 * `toward` is the direction from the scene to the light, and `right` and `up` are the ways its
 * width and its height run. `width` and `height` are the tangents of half the angles it spans.
 * `radiance` is linear, where 1 is paper white. The key is the first: overhead, in front and to
 * the left. The one behind is next: the key, half a turn about the scene.
 */
export const SOFTBOXES = (
	[
		{ toward: [-0.5, 1, -0.6], width: 0.55, height: 0.4, radiance: [15, 14.4, 13.5] },
		{ toward: [0.5, 1, 0.6], width: 0.55, height: 0.4, radiance: [9, 9.3, 9.8] },
		{ toward: [1, 0.25, 0], width: 0.12, height: 0.9, radiance: [8.1, 8.5, 9] },
		{ toward: [-1, 0.25, 0], width: 0.12, height: 0.9, radiance: [8.1, 8.5, 9] },
		{ toward: [0.6, 0.3, -1], width: 0.5, height: 0.35, radiance: [2.5, 2.5, 2.5] },
		{ toward: [0, -0.05, -1], width: 1.5, height: 0.7, radiance: [2, 2, 2] },
		{ toward: [0, -0.05, 1], width: 0.45, height: 0.7, radiance: [2.4, 2.4, 2.4] }
	] satisfies { toward: Triple; width: number; height: number; radiance: Triple }[]
).map(({ toward, ...softbox }) => {
	const normal = unit(toward);
	const right = unit(cross([0, 1, 0], normal));
	return { ...softbox, toward: normal, right, up: cross(normal, right) };
});

/**
 * How many of the softboxes, from the first, are large and high enough to light a scene by: a
 * scene stands a lamp at each of these, which lights what does not mirror the room. A lamp at
 * any other gives no light, and only says what hides its softbox (see materials.ts).
 */
export const LAMPS = 2;

/** The radiance of the unlit room: near black at the floor, and brighter by `ceiling` straight overhead. */
export const ROOM = { floor: 0.02, ceiling: 0.05 };

/**
 * The faces of a cube map in the order the GPU holds them: +X, -X, +Y, -Y, +Z, -Z. Each is its
 * outward axis, then the axes its columns and its rows run along.
 */
const FACES: [Triple, Triple, Triple][] = [
	[[1, 0, 0], [0, 0, -1], [0, -1, 0]],
	[[-1, 0, 0], [0, 0, 1], [0, -1, 0]],
	[[0, 1, 0], [1, 0, 0], [0, 0, 1]],
	[[0, -1, 0], [1, 0, 0], [0, 0, -1]],
	[[0, 0, 1], [1, 0, 0], [0, -1, 0]],
	[[0, 0, -1], [-1, 0, 0], [0, -1, 0]]
];

/** 0 at a softbox's edge, rising smoothly to 1 a fifth of the way in, as a diffuser does. */
const feather = (inset: number) => {
	const t = Math.min(Math.max(inset / 0.2, 0), 1);
	return t * t * (3 - 2 * t);
};

/**
 * Lights the scene with a photo studio that is computed, not downloaded: `size` texels along each
 * face of a cube. The GPU then blurs it once for every roughness a material can have, so that a
 * rough surface costs no more to light than a mirror.
 */
export async function createStudioEnvironment(scene: Scene, size: number) {
	const faces = FACES.map(([axis, columns, rows]) => {
		const texels = new Float32Array(size * size * 4);
		for (let row = 0; row < size; row++) {
			const v = ((row + 0.5) * 2) / size - 1;
			for (let column = 0; column < size; column++) {
				const u = ((column + 0.5) * 2) / size - 1;
				const direction = unit([
					axis[0] + columns[0] * u + rows[0] * v,
					axis[1] + columns[1] * u + rows[1] * v,
					axis[2] + columns[2] * u + rows[2] * v
				]);

				const room = ROOM.floor + ROOM.ceiling * Math.max(direction[1], 0);
				const texel = (row * size + column) * 4;
				texels.fill(room, texel, texel + 3);
				texels[texel + 3] = 1;

				for (const { toward, right, up, width, height, radiance } of SOFTBOXES) {
					const facing = dot(direction, toward);
					if (facing <= 0) continue;
					const lit =
						feather(1 - Math.abs(dot(direction, right) / facing) / width) *
						feather(1 - Math.abs(dot(direction, up) / facing) / height);
					for (let channel = 0; channel < 3; channel++) {
						texels[texel + channel] += radiance[channel] * lit;
					}
				}
			}
		}
		return texels;
	});

	const texture = new RawCubeTexture(
		scene,
		// Half floats, which every GPU can filter. Not all can filter full ones.
		faces.map((face) => Uint16Array.from(face, (value) => ToHalfFloat(value))),
		size,
		Constants.TEXTUREFORMAT_RGBA,
		Constants.TEXTURETYPE_HALF_FLOAT,
		true,
		false,
		Constants.TEXTURE_TRILINEAR_SAMPLINGMODE
	);
	texture.gammaSpace = false;
	const [right, left, up, down, front, back] = faces;
	texture.sphericalPolynomial = CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial(
		{
			size,
			right,
			left,
			up,
			down,
			front,
			back,
			format: Constants.TEXTUREFORMAT_RGBA,
			type: Constants.TEXTURETYPE_FLOAT,
			gammaSpace: false
		},
		// Diffuse light is too smooth to need more.
		32
	);
	await new HDRFiltering(scene.getEngine()).prefilter(texture);
	scene.environmentTexture = texture;
	return texture;
}
