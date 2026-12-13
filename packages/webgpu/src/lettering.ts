/**
 * Loads a font file for `letter` to write with. A canvas asked for a font it doesn't have writes
 * in another and says nothing, so this is awaited before anything is written.
 *
 * `family` is a name for this file alone. Text on the page is in other families, and is not
 * redrawn when this one arrives.
 */
export async function loadFont(family: string, url: string) {
	if ([...document.fonts].some((face) => face.family === family)) return;
	const face = new FontFace(family, `url(${url})`, { weight: '100 900' });
	document.fonts.add(await face.load());
}

/**
 * A canvas that will be wrapped over a surface as a texture, and the size of that surface, so
 * that what is drawn on it can be given in metres.
 */
export type Sheet = {
	context: OffscreenCanvasRenderingContext2D;
	/** The canvas's size, in texels. */
	width: number;
	height: number;
	/**
	 * The surface's width in metres where the texture coordinate v is this. A turned part is wider
	 * the further it is from its axis.
	 */
	across: (v: number) => number;
	/** The surface's height in metres, from v of 0 to v of 1. */
	along: number;
};

/** A sheet with nothing on it: every texel is clear, and reads as 0. */
export function createSheet(
	width: number,
	height: number,
	across: Sheet['across'],
	along: number
): Sheet {
	const context = new OffscreenCanvas(width, height).getContext('2d', {
		willReadFrequently: true
	})!;
	return { context, width, height, across, along };
}

export type Lettering = {
	/** The middle of the line, as texture coordinates. */
	at: [u: number, v: number];
	/** The height of a capital letter, in metres. */
	height: number;
	/** A family `loadFont` has loaded. */
	family: string;
	weight: number;
	/** Space added after each letter, as a fraction of the capital height. */
	spacing?: number;
	/** How far the top of a letter leans forward, as a fraction of its height. */
	lean?: number;
	/** Half a turn about its middle, for a surface whose texture runs the other way. */
	turned?: boolean;
};

/**
 * Writes a line of text on a sheet, in the context's fill style. A texel is seldom square once it
 * is on the surface, so the letters are drawn stretched to come out there in proportion.
 */
export function letter(
	{ context, width, height, across, along }: Sheet,
	text: string,
	{ at: [u, v], height: capital, family, weight, spacing = 0, lean = 0, turned = false }: Lettering
) {
	// Letters are drawn at this size, in the canvas's own units, and scaled to the size asked for.
	const SIZE = 100;
	context.save();
	context.font = `${weight} ${SIZE}px "${family}"`;
	const drawn = context.measureText('H').actualBoundingBoxAscent;
	context.letterSpacing = `${spacing * drawn}px`;
	context.textAlign = 'center';

	context.translate(u * width, v * height);
	context.scale(((width / across(v)) * capital) / drawn, ((height / along) * capital) / drawn);
	if (turned) context.rotate(Math.PI);
	context.transform(1, 0, -lean, 1, 0, 0);
	// The space after the last letter is not part of the line.
	context.fillText(text, (spacing * drawn) / 2, drawn / 2);
	context.restore();
}

/** What is drawn on a sheet, as RGBA bytes, for a texture. */
export function texelsOf({ context, width, height }: Sheet) {
	return new Uint8Array(context.getImageData(0, 0, width, height).data.buffer);
}

/**
 * What is drawn on a sheet, as heights from 0 to 1: how red each texel is, and how much of the
 * texel the drawing covers, so that the soft edge of a letter is a slope.
 */
export function heightsOf(sheet: Sheet) {
	const texels = texelsOf(sheet);
	const heights = new Float32Array(texels.length / 4);
	for (let texel = 0; texel < heights.length; texel++) {
		heights[texel] = (texels[texel * 4] * texels[texel * 4 + 3]) / (255 * 255);
	}
	return heights;
}
