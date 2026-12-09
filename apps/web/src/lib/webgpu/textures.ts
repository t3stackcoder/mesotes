import { Constants } from '@babylonjs/core/Engines/constants.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import type { Scene } from '@babylonjs/core/scene.js';

/**
 * Uploads generated RGBA bytes as a texture that tiles, with a full mip chain and the strongest
 * anisotropic filtering, so that a fine pattern seen at a grazing angle neither shimmers nor blurs.
 * `colour` says the bytes are sRGB colour, not data such as normals.
 */
export function dataTexture(
	scene: Scene,
	data: Uint8Array,
	width: number,
	height: number,
	colour = false
) {
	const texture = RawTexture.CreateRGBATexture(
		data,
		width,
		height,
		scene,
		true,
		false,
		Constants.TEXTURE_TRILINEAR_SAMPLINGMODE,
		Constants.TEXTURETYPE_UNSIGNED_BYTE,
		0,
		colour
	);
	// A texture made from bytes is clamped at its edges unless it is told to tile.
	texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
	texture.anisotropicFilteringLevel = 16;
	return texture;
}

/**
 * Turns a grid of heights into a tangent-space normal map. The grid wraps at its edges, as the
 * texture will. `depth` is the height of 1, in texels.
 */
export function normalsFromHeights(
	heights: Float32Array,
	width: number,
	height: number,
	depth: number
) {
	const normals = new Uint8Array(width * height * 4);
	for (let y = 0; y < height; y++) {
		const [above, below] = [((y + height - 1) % height) * width, ((y + 1) % height) * width];
		for (let x = 0; x < width; x++) {
			const [left, right] = [(x + width - 1) % width, (x + 1) % width];
			const dx = ((heights[y * width + left] - heights[y * width + right]) * depth) / 2;
			const dy = ((heights[above + x] - heights[below + x]) * depth) / 2;
			const scale = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
			const texel = (y * width + x) * 4;
			normals[texel] = dx * scale + 127.5;
			normals[texel + 1] = dy * scale + 127.5;
			normals[texel + 2] = scale + 127.5;
			normals[texel + 3] = 255;
		}
	}
	return normals;
}

/** A tile of fine random relief, `depth` texels high: the grain of rubber, or of a casting. */
export function grain(scene: Scene, size: number, depth: number) {
	const heights = Float32Array.from({ length: size * size }, Math.random);
	return dataTexture(scene, normalsFromHeights(heights, size, size, depth), size, size);
}

/**
 * A tile of fine lines that run the way u grows, each a little higher or lower than the next and
 * `depth` texels high at most: what a lathe's tool leaves on a part turned about its axis. There
 * are `lines` of them to a repeat of v.
 */
export function turned(scene: Scene, lines: number, depth: number) {
	const WIDTH = 4;
	const heights = new Float32Array(lines * WIDTH);
	for (let line = 0; line < lines; line++) heights.fill(Math.random(), line * WIDTH, (line + 1) * WIDTH);
	return dataTexture(scene, normalsFromHeights(heights, WIDTH, lines, depth), WIDTH, lines);
}

/**
 * A tile of the passes a mill's cutter leaves across a face, which run the way u grows: each a
 * shallow hollow between two cusps, and each a little higher or lower than the next. The relief
 * is `depth` texels high at most, and there are `passes` of them to a repeat of v.
 */
export function milled(scene: Scene, passes: number, depth: number) {
	// Texels along a pass, which is the same all along, and across one.
	const [WIDTH, ACROSS] = [4, 8];
	const heights = new Float32Array(passes * ACROSS * WIDTH);
	for (let pass = 0; pass < passes; pass++) {
		const level = Math.random();
		for (let row = 0; row < ACROSS; row++) {
			const off = (row + 0.5) / ACROSS - 0.5;
			const start = (pass * ACROSS + row) * WIDTH;
			heights.fill((level + 4 * off * off) / 2, start, start + WIDTH);
		}
	}
	return dataTexture(scene, normalsFromHeights(heights, WIDTH, passes * ACROSS, depth), WIDTH, passes * ACROSS);
}

/**
 * A tile of smooth random relief, as heights from 0 to 1, with `bumps` of them along each edge:
 * the orange peel of sprayed paint. It wraps at its edges.
 */
export function mottle(size: number, bumps: number) {
	const knots = Float32Array.from({ length: bumps * bumps }, Math.random);
	const knot = (column: number, row: number) => knots[(column % bumps) + (row % bumps) * bumps];
	const ease = (part: number) => part * part * (3 - 2 * part);
	return Float32Array.from({ length: size * size }, (_, texel) => {
		const [x, y] = [((texel % size) / size) * bumps, (Math.floor(texel / size) / size) * bumps];
		const [column, row] = [Math.floor(x), Math.floor(y)];
		const [across, down] = [ease(x - column), ease(y - row)];
		return (
			(knot(column, row) * (1 - across) + knot(column + 1, row) * across) * (1 - down) +
			(knot(column, row + 1) * (1 - across) + knot(column + 1, row + 1) * across) * down
		);
	});
}

/**
 * One repeat of a 2x2 twill carbon weave, four tows by four, `size` texels along each edge: the
 * tows' colour, their relief, and the direction their fibres stretch a highlight in, which is what
 * makes the weave flash as it turns under a light.
 */
export function carbonWeave(scene: Scene, size: number) {
	const tow = size / 4;
	const heights = new Float32Array(size * size);
	const colour = new Uint8Array(size * size * 4);
	const anisotropy = new Uint8Array(size * size * 4);

	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const [column, row] = [Math.floor(x / tow), Math.floor(y / tow)];
			const [fx, fy] = [(x + 0.5) / tow - column, (y + 0.5) / tow - row];
			// Each tow passes over two of the other set, then under two, a step along from its
			// neighbour. Even phases show a warp tow, which runs up the tile.
			const phase = (column - row + 4) % 4;
			const warp = phase < 2;
			const across = warp ? fx : fy;
			const along = warp ? (fy + 1 - phase) / 2 : (fx + phase - 2) / 2;
			// Round across the tow, and arched along the stretch of it that shows.
			const relief = Math.sin(Math.PI * across) ** 0.6 * (0.55 + 0.45 * Math.sin(Math.PI * along));

			const texel = (y * size + x) * 4;
			heights[texel / 4] = relief;
			// Fibres are a dark grey. At any one angle a light catches the tows of one set more than
			// the other's, and all of them less down in the gaps between.
			const grey = (warp ? 104 : 72) * (0.5 + 0.5 * relief);
			colour.set([grey, grey, grey, 255], texel);
			// Fibres are smooth along their length and rough across it. Red and green hold the
			// rough direction, and blue how strongly the highlight stretches.
			anisotropy.set(warp ? [255, 128, 230, 255] : [128, 255, 230, 255], texel);
		}
	}

	return {
		colour: dataTexture(scene, colour, size, size, true),
		normal: dataTexture(scene, normalsFromHeights(heights, size, size, tow / 5), size, size),
		anisotropy: dataTexture(scene, anisotropy, size, size)
	};
}
