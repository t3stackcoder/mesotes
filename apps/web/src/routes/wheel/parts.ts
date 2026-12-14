import '@babylonjs/core/Meshes/instancedMesh.js';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { lattice, meshFrom, revolve, sweep, type ProfilePoint } from '@mesotes/webgpu/geometry';
import { createSheet, heightsOf, letter, texelsOf, type Sheet } from '@mesotes/webgpu/lettering';
import { material, type Look } from '@mesotes/webgpu/materials';
import type { Quality } from '@mesotes/webgpu/quality';
import { dataTexture, normalsFromHeights, turned } from '@mesotes/webgpu/textures';
import { UNTHREAD } from './playback.ts';
export { ease } from './playback.ts';

/*
 * What the wheel's parts share. Lengths are in metres. The axle is the z axis, and the wheel's
 * outer face looks down -z.
 */

/** What every part is built with. */
export type Build = { scene: Scene; quality: Quality; finish: Finishes };

export const TURN = 2 * Math.PI;
/** The family the wheel's lettering is written in, once the font is loaded under it. */
export const LETTERS = 'Wheel lettering';

/** The bare metals of the wheel's small parts. No two kinds of fastener on a car are plated alike. */
const METALS = {
	/** Stainless steel as it leaves the lathe: hose ends, pipes and springs. */
	stainless: { colour: [0.56, 0.57, 0.58], roughness: 0.3, brushed: 0.5 },
	/** Steel plated with zinc and nickel, a duller and bluer grey: nuts, washers and brackets. */
	plated: { colour: [0.36, 0.38, 0.41], roughness: 0.42 },
	/** Steel blacked in oxide: screws. */
	black: { colour: [0.035, 0.035, 0.04], roughness: 0.42 },
	/** Titanium, a warm grey: what holds the wheel, the caliper, its pads and the suspension's joints. */
	titanium: { colour: [0.42, 0.39, 0.36], roughness: 0.28, brushed: 0.5 },
	/** The soft copper of a washer that seals by being crushed. */
	copper: { colour: [0.9, 0.52, 0.38], roughness: 0.38 },
	/** Aluminium anodised black. */
	anodised: { colour: [0.05, 0.05, 0.055], roughness: 0.38 },
	/** Aluminium as a cutter leaves it, where a painted casting has been faced for what is bolted to it. */
	aluminium: { colour: [0.62, 0.63, 0.65], roughness: 0.34, brushed: 0.6 },
	/** Hardened steel ground to size, brighter and smoother than any turned part: a bearing's races, and the journals they sit on. */
	ground: { colour: [0.62, 0.63, 0.64], roughness: 0.2, brushed: 0.5 }
} satisfies Record<string, Pick<Look, 'colour' | 'roughness' | 'brushed'>>;
export type Metal = keyof typeof METALS;
/** How a bare metal answers light. */
export const bare = (metal: Metal) => ({ ...METALS[metal], metallic: 1 });

/**
 * Every metal part was turned or milled, and the tool left fine lines on it, which is what tells
 * bare metal from grey plastic. A finish has this many of them to a repeat of its texture, and a
 * fastener's skin has a repeat every `GRAIN` metres, so its lines are a fifth of a millimetre apart.
 */
const LINES = 96;
export const GRAIN = 0.02;

/** The finishes of the wheel's small parts: its metals, and rubber. */
export type Finishes = ReturnType<typeof createFinishes>;

export function createFinishes(scene: Scene) {
	const lines = turned(scene, LINES, 0.45);
	const metal = (name: Metal) => material(scene, name, { ...bare(name), normal: lines });
	return {
		stainless: metal('stainless'),
		plated: metal('plated'),
		black: metal('black'),
		titanium: metal('titanium'),
		copper: metal('copper'),
		anodised: metal('anodised'),
		aluminium: metal('aluminium'),
		ground: metal('ground'),
		/** Bare aluminium that is darker down a hole: a spot face with its bore (see `spotFace`). */
		faced: material(scene, 'faced', { ...bare('aluminium'), normal: lines, openness: true }),
		rubber: material(scene, 'rubber', { colour: [0.02, 0.02, 0.02], metallic: 0, roughness: 0.7 }),
		/** The yellow lacquer a mechanic marks a tightened fastener with (see `witness`). */
		marker: material(scene, 'marker', { colour: [0.34, 0.17, 0.004], metallic: 0, roughness: 0.4 }),
		/** The lines every metal here carries, for `finishFor`. */
		lines
	};
}

/** How long a profile is, from its first point to its last. */
export const lengthOf = (profile: ProfilePoint[]) =>
	profile
		.slice(1)
		.reduce((sum, [radius, along], index) => sum + Math.hypot(radius - profile[index][0], along - profile[index][1]), 0);

/**
 * A metal for a turned part whose profile is `length` metres long, with its lines as fine as a
 * fastener's. A turned part's texture goes once along its profile however long that is, and a
 * finish's own lines suit a part about `GRAIN` long. With `openness`, it is darker down the
 * part's holes (see `drilled`).
 */
export function finishFor({ scene, finish }: Build, metal: Metal, length: number, openness = false) {
	const lines = finish.lines.clone();
	lines.vScale = length / GRAIN;
	return material(scene, `${metal} ${length}`, { ...bare(metal), normal: lines, openness });
}

/** A linear colour, made lighter or darker by a factor, as a canvas takes it. */
export const shade = (colour: readonly number[], by = 1) =>
	`rgb(${colour.map((part) => Math.round(255 * (part * by) ** (1 / 2.2))).join(' ')})`;

/** How a band of writing is written (see `written`). */
type Writing = { times?: number; height?: number; weight?: number; tone?: number; relief?: number };

/**
 * What is written on a part turned about its axis: a band of writing between two points of the
 * part's profile, which faces as `revolve` says and lies a hair proud of the part. The tops of
 * the letters are toward the first point. It is written `times` around, and breaks at angle 0.
 * `tone` is how light it is beside what it is written on: darker, as a punch or a laser leaves
 * steel and titanium, or many times lighter, as a laser leaves black anodising. `relief` is how
 * far it stands out of the face, as a part of its height: it is sunk a tenth, unless given, and
 * what is moulded in rubber stands. The band is in the part's own `look`.
 */
export function written(
	build: Build,
	name: string,
	{ colour, ...look }: Pick<Look, 'colour' | 'roughness' | 'brushed' | 'metallic'>,
	text: string,
	[from, to]: ProfilePoint[],
	{ times = 2, height, weight = 700, tone = 0.25, relief = -0.1 }: Writing = {}
) {
	const { scene, quality } = build;
	const wide = Math.hypot(to[0] - from[0], to[1] - from[1]);
	const capital = height ?? wide * 0.5;
	// The way the band faces, by how far it is proud.
	const [out, up] = [((to[1] - from[1]) / wide) * PROUD, ((from[0] - to[0]) / wide) * PROUD];
	const band = revolve(
		name,
		scene,
		[
			[from[0] + out, from[1] + up],
			[to[0] + out, to[1] + up]
		],
		{ segments: quality.segments }
	);
	// The sheet is written once and goes around the band `times`, so it covers that part of it.
	// It is as fine as makes a capital 40 texels tall, and no finer than the tier's textures are.
	const sheet = createSheet(
		Math.min(Math.ceil((40 * Math.PI * (from[0] + to[0])) / times / capital), quality.textureSize),
		Math.min(Math.ceil((40 * wide) / capital), quality.textureSize / 16),
		(v) => (TURN * (from[0] + v * (to[0] - from[0]))) / times,
		wide
	);
	const { context, width, height: rows } = sheet;
	context.fillStyle = 'rgb(255 255 255)';
	letter(sheet, text, { at: [0.5, 0.5], height: capital, family: LETTERS, weight, spacing: 0.14 });
	const raised = normalsFromHeights(heightsOf(sheet), width, rows, (relief * capital * rows) / sheet.along);
	context.globalCompositeOperation = 'source-in';
	context.fillStyle = shade(colour, tone);
	context.fillRect(0, 0, width, rows);
	context.globalCompositeOperation = 'destination-over';
	context.fillStyle = shade(colour);
	context.fillRect(0, 0, width, rows);
	const [picture, normal] = [dataTexture(scene, texelsOf(sheet), width, rows, true), dataTexture(scene, raised, width, rows)];
	picture.uScale = normal.uScale = times;
	band.material = material(scene, name, { ...look, colour: [1, 1, 1], picture, normal });
	return lay(band);
}

/**
 * What is stamped or etched on a flat face of a metal part: a ring of writing about the part's
 * axis, from `outer` in to `inner`, at `top` along the axis, with its tops outward. The face
 * must look up the axis.
 */
export const stamped = (build: Build, name: string, metal: Metal, text: string, [outer, inner]: number[], top: number, writing?: Writing) =>
	written(
		build,
		name,
		bare(metal),
		text,
		[
			[outer, top],
			[inner, top]
		],
		writing
	);

/** The same on any straight side of a metal part's profile, from one point of it to another (see `written`). */
export const etched = (build: Build, name: string, metal: Metal, text: string, band: ProfilePoint[], writing?: Writing) =>
	written(build, name, bare(metal), text, band, writing);

/**
 * A patch of a face turned about the axle: the band between two points of a profile, which faces
 * as `revolve` says, for `length` metres around its middle from the angle `start`. With it, a
 * sheet that covers it once, `texels` wide, and the scale that lays a texture made from the sheet
 * over it.
 */
export function patch({ scene, quality }: Build, name: string, [from, to]: ProfilePoint[], length: number, start: number, texels: number) {
	const wide = Math.hypot(to[0] - from[0], to[1] - from[1]);
	const turn = length / (Math.PI * (from[0] + to[0]));
	const mesh = lay(revolve(name, scene, [from, to], { segments: quality.segments, turn, from: start }));
	const sheet = createSheet(texels, Math.round((texels * wide) / length), (v) => turn * TURN * (from[0] + v * (to[0] - from[0])), wide);
	return { mesh, sheet, uScale: 1 / turn };
}

/**
 * A square code that a scanner reads, drawn on a sheet in its fill style: twelve cells a side,
 * `size` metres along each edge, about a middle given as texture coordinates. Two of its edges
 * are solid, for the scanner to find it by. `number` is what it says.
 */
export function squareCode({ context, width, height, across, along }: Sheet, [u, v]: number[], size: number, number = 0) {
	const CELLS = 12;
	const [cellWide, cellHigh] = [(size / CELLS / across(v)) * width, (size / CELLS / along) * height];
	const [left, top] = [u * width - (CELLS / 2) * cellWide, v * height - (CELLS / 2) * cellHigh];
	for (let cell = 0; cell < CELLS * CELLS; cell++) {
		const [column, row] = [cell % CELLS, Math.floor(cell / CELLS)];
		const dark = column === 0 || row === CELLS - 1 || (column * 7 + row * 13 + column * row + number) % 3 === 0;
		if (dark) context.fillRect(left + column * cellWide, top + row * cellHigh, cellWide + 0.5, cellHigh + 0.5);
	}
}

/**
 * A band about the axle, between two points of a profile, and a sheet that covers it once around
 * and no more, so that small lettering on it is sharp.
 */
export function letteredBand({ scene, quality }: Build, name: string, from: ProfilePoint, to: ProfilePoint) {
	const sheet = createSheet(
		quality.textureSize,
		quality.textureSize / 16,
		(v) => TURN * (from[0] + v * (to[0] - from[0])),
		Math.hypot(to[0] - from[0], to[1] - from[1])
	);
	return { band: revolve(name, scene, [from, to], { segments: quality.segments }), sheet };
}

/**
 * A part and its copies, one for each of `places`, which `place` sets where it belongs. The part
 * is drawn once for all of them.
 */
export function copies<Place>(
	part: Mesh,
	places: Place[],
	place: (copy: AbstractMesh, at: Place) => void
): AbstractMesh[] {
	return places.map((at, index) => {
		const copy = index === 0 ? part : part.createInstance(`${part.name} ${index + 1}`);
		place(copy, at);
		return copy;
	});
}

/** A part and its copies, evenly spaced about the axle. */
export const around = (part: Mesh, count: number, first = 0) =>
	copies(
		part,
		Array.from({ length: count }, (_, index) => first + (index / count) * TURN),
		(copy, angle) => (copy.rotation.z = angle)
	);

/*
 * Fasteners are built about the z axis, standing on the face they are screwed down to at z = 0,
 * and are then turned and moved to their places.
 */

/** Turns a part that was built about the z axis to stand along `direction`. */
export function aim(part: AbstractMesh, direction: Vector3) {
	part.rotationQuaternion = Quaternion.FromUnitVectorsToRef(
		Vector3.Forward(),
		direction.normalizeToNew(),
		new Quaternion()
	);
}

/** One ring of a fastener: how far from the axis it is at an angle about it, and where along the axis. */
export type Ring = (angle: number) => [out: number, along: number];

/** A ring that is a circle. */
export const circle = (out: number, along: number): Ring => () => [out, along];

/** The rings that are a profile's points, each a circle. */
export const ringsOf = (profile: ProfilePoint[]) => profile.map(([out, along]) => circle(out, along));

/**
 * How far from its axis the outline of a bolt's head is, at an angle about it: a hexagon, or twelve
 * points. Its flats are `flat` from the axis, and a corner is at angle 0.
 */
export function outline(flat: number, points: 6 | 12 = 6) {
	const pitch = TURN / points;
	// How far round from a corner the middle of the flat beside it is. Twelve points are cut a
	// little deeper than two hexagons would make them, so that the edge in each valley is a hard
	// one (see CREASE).
	const lean = points === 6 ? Math.PI / 6 : 0.61;
	return (angle: number) => {
		const part = ((angle % pitch) + pitch) % pitch;
		return flat / Math.cos(lean - Math.min(part, pitch - part));
	};
}

/** How far what is laid on a face (a mark, a label, a stripe of paint, a cutter's ring) lies proud of it. */
export const PROUD = 0.00004;

/** What the kit has laid on a face. Its shadow is the face's own, so the lamps' shadows are drawn without it. */
const laid = new WeakSet<AbstractMesh>();
const lay = <Laid extends AbstractMesh>(mesh: Laid) => {
	laid.add(mesh);
	return mesh;
};
/** Whether a mesh has a shadow of its own to cast. A copy has one if the part it copies has. */
export const casts = (mesh: AbstractMesh) => !laid.has((mesh as InstancedMesh).sourceMesh ?? mesh);

/*
 * The exploded view. The wheel comes apart by an amount, from 0, where it is whole, to 1. What
 * comes apart is pieces, and each goes by moves, one after another or together.
 */

/** One way a piece goes as the wheel comes apart: this far, in the frame it was built in, over a stretch of that amount. */
export type Move = { by: Vector3; during: [from: number, to: number] };
/** Meshes that stay together as the wheel comes apart, and the ways they go. */
export type Piece = { meshes: AbstractMesh[]; moves: Move[] };

/**
 * Once the centre lock clears the nose, the rim goes forward off the hub,
 * and everything behind it backs out of the barrel
 * together. The caliper cannot lift inside the barrel, and its hose lies behind the upright's
 * ear, so only then do its bolts back out, and then it lifts off the disc. Then the groups behind
 * the wheel part along the axle, and last each group opens. Each stretch begins before the last
 * has ended, where what it moves is clear by then.
 */
export const [LEAVING, UNBOLTING, LIFTING, PARTING, OPENING]: Move['during'][] = [
	[UNTHREAD[1], 0.32],
	[0.22, 0.31],
	[0.3, 0.46],
	[0.43, 0.72],
	[0.6, 1]
];

/** A piece, and the way it comes off what holds it once its group opens, if it comes off at all. */
export const piece = (meshes: AbstractMesh[], by?: Vector3, during = OPENING): Piece => ({
	meshes,
	moves: by ? [{ by, during }] : []
});

/** A way along the axle: behind the wheel is +z. */
export const along = (far: number) => new Vector3(0, 0, far);

/** The divisions around a fastener: a corner of either outline falls on one, and so does the middle of a flat. */
const AROUND = 48;
/**
 * How steeply a head's face falls away to its corners, which are turned off as a nut's are: a
 * little more than a nut's 30 degrees, so that the edge of the face is kept (see CREASE).
 */
const FALL = 0.7;

/**
 * A skin over rings, from the foot of a fastener up its outside and in over its top. `around` is
 * the divisions around it, for one whose outline is finer than a bolt head's.
 */
export function fastener(name: string, scene: Scene, rings: Ring[], around = AROUND) {
	// Its texture runs along its skin by the metre, so the lines a finish has (see GRAIN) are as
	// fine up its side as they are across its face.
	let length = 0;
	const reached = rings.map((ring, index) => {
		const [[out, along], [beforeOut, beforeAlong]] = [ring(0), rings[Math.max(index - 1, 0)](0)];
		return (length += Math.hypot(out - beforeOut, along - beforeAlong));
	});
	return lattice(
		name,
		scene,
		around,
		rings.length,
		(row, column) => {
			const angle = (row / around) * TURN;
			const [out, along] = rings[column](angle);
			return {
				position: [out * Math.cos(angle), out * Math.sin(angle), along],
				uv: [row / around, reached[column] / GRAIN]
			};
		},
		true
	);
}

/**
 * How one stretch of a turned part was left by the tool: its colour and roughness, and the lines
 * the tool left, which are `lines` metres apart and `depth` texels high. `cusped` lines are a
 * mill's passes, each a hollow between two cusps. Rubber has no lines, and is not metal.
 */
export type Surface = Pick<Look, 'colour' | 'roughness'> & { metallic?: number; lines?: number; depth?: number; cusped?: boolean };
/** A turned part's lines are this far apart, as a finish's are. A ground one's are half as far. */
const LINE = GRAIN / LINES;
export const SURFACES = {
	/** Steel turned to shape and blacked in oxide, as a forging is where nothing runs on it. */
	blacked: { ...METALS.black, lines: LINE, depth: 0.45 },
	/** The same, where a mill has gone round it in passes. */
	milled: { ...METALS.black, lines: 3 * LINE, depth: 0.6, cusped: true },
	/** Steel as it leaves the lathe. */
	turned: { ...METALS.stainless, lines: LINE, depth: 0.45 },
	/** Steel ground to size. A wheel leaves lines far shallower than a tool's: any deeper, and so close, they glitter as no ground face does. */
	ground: { ...METALS.ground, lines: LINE / 2, depth: 0.06 },
	/** Plated steel, pressed or turned. */
	plated: { ...METALS.plated, lines: LINE, depth: 0.45 },
	/** Aluminium as a cutter leaves it. */
	bare: { ...METALS.aluminium, lines: LINE, depth: 0.45 },
	rubber: { colour: [0.02, 0.02, 0.02], roughness: 0.7, metallic: 0 }
} satisfies Record<string, Surface>;

/**
 * A part turned in one piece and left in more than one finish, as a ground journal is beside a
 * blacked flange: a skin over rings, as `fastener` makes, in stretches that each have a surface
 * of their own. A stretch is its surface and the rings it ends at, and it begins where the one
 * before it ended. The part's pictures run along its skin, a row to each of the finest lines, so
 * one finish ends and the next begins where the tool did.
 */
export function turnedPart({ scene }: Build, name: string, stretches: [surface: Surface, rings: Ring[]][], around?: number) {
	const rings = stretches.flatMap(([, own]) => own);
	const mesh = fastener(name, scene, rings, around);
	// How far along the skin each stretch ends, as `fastener` measures it.
	let [length, ring] = [0, 0];
	const ends = stretches.map(([, own]) => {
		for (const each of own) {
			const [[out, along], [beforeOut, beforeAlong]] = [each(0), rings[Math.max(ring++ - 1, 0)](0)];
			length += Math.hypot(out - beforeOut, along - beforeAlong);
		}
		return length;
	});
	const finest = Math.min(...stretches.map(([surface]) => surface.lines ?? LINE));
	const [WIDTH, rows] = [4, Math.min(Math.ceil(length / finest), 8192)];
	const roughest = Math.max(...stretches.map(([surface]) => surface.roughness));
	const tones = new Uint8Array(rows * WIDTH * 4).fill(255);
	const finishes = new Uint8Array(rows * WIDTH * 4).fill(255);
	const heights = new Float32Array(rows * WIDTH);
	// Each line is a little higher or lower than the next.
	const levels = Float32Array.from({ length: rows + 1 }, Math.random);
	let stretch = 0;
	for (let row = 0; row < rows; row++) {
		const at = ((row + 0.5) / rows) * length;
		while (at > ends[stretch]) stretch++;
		const { colour, roughness, metallic = 1, lines, depth = 0, cusped } = stretches[stretch][0];
		const line = lines ? at / lines : 0;
		const off = (line % 1) - 0.5;
		const height = depth * (cusped ? (levels[Math.floor(line)] + 4 * off * off) / 2 : levels[Math.floor(line)]);
		for (let texel = row * WIDTH; texel < (row + 1) * WIDTH; texel++) {
			colour.forEach((part, channel) => (tones[texel * 4 + channel] = 255 * part ** (1 / 2.2)));
			finishes[texel * 4 + 1] = (255 * roughness) / roughest;
			finishes[texel * 4 + 2] = 255 * metallic;
			heights[texel] = height;
		}
	}
	const [picture, finish, normal] = [
		dataTexture(scene, tones, WIDTH, rows, true),
		dataTexture(scene, finishes, WIDTH, rows),
		dataTexture(scene, normalsFromHeights(heights, WIDTH, rows, 1), WIDTH, rows)
	];
	// A fastener's texture runs along its skin by the `GRAIN`, and these go once along all of it.
	for (const texture of [picture, finish, normal]) texture.vScale = GRAIN / length;
	const surface = material(scene, name, { colour: [1, 1, 1], picture, metallic: 1, roughness: roughest, finish, normal, brushed: 0.5 });
	// A cylindrical ground surface reflects a narrow strip of the entire studio.
	surface.environmentIntensity = 0.72;
	mesh.material = surface;
	return mesh;
}

/** What a spanner takes hold of: its flats, how tall it is, its washer's radius, and how many points it has. */
type Wrenched = { flat: number; height: number; flange?: number; points?: 6 | 12 };

/**
 * The rings of a bolt's head, or of a nut forged as one is, from the edge of its foot to the edge
 * of its top face. With `flange`, it stands on a washer of that radius, forged in one piece with it.
 */
function wrenchedRings({ flat, height, flange, points = 6 }: Wrenched): Ring[] {
	const edge = outline(flat, points);
	const foot = flange ? height * 0.24 : 0;
	return [
		...(flange ? [circle(flange, 0), circle(flange, foot * 0.45), circle(edge(0) * 1.04, foot)] : []),
		(angle) => [edge(angle), foot],
		(angle) => [edge(angle), height - (edge(angle) - flat) * FALL],
		circle(flat, height)
	];
}

/**
 * The shank of a bolt, below the face its head stands on: how far from its axis the crests of its
 * thread are, how long it is, the pitch of its thread, and how much of it under the head is plain.
 * A bolt that fluid goes through is `hollow`: a hole of that radius is drilled that deep up its end.
 */
export type Shank = { radius: number; length: number; pitch: number; grip?: number; hollow?: [radius: number, depth: number] };

/**
 * The rings of a bolt under its head, from the middle of its foot out to the underside of the
 * head. With a shank they go from its point, which is turned off, up a thread in relief and the
 * run-out where the thread was rolled, and up the plain grip.
 */
export function underHead(shank?: Shank): Ring[] {
	if (!shank) return [circle(0, 0)];
	const { radius, length, pitch, grip = 0, hollow } = shank;
	const root = radius - 0.55 * pitch;
	return [
		// The hole up a hollow one, from the point the drill left.
		...(hollow
			? [circle(0, hollow[1] + 0.3 * hollow[0] - length), circle(hollow[0], hollow[1] - length), circle(hollow[0], -length)]
			: [circle(0, -length)]),
		circle(root - 0.4 * pitch, -length),
		...thread(radius, 0.4 * pitch - length, -grip - pitch, pitch).map(([out, along]) => circle(out, along)),
		circle(radius, -grip),
		...(grip ? [circle(radius, 0)] : [])
	];
}

/** The middle of a forged head's top face is dimpled, as it leaves the forge: a shallow bowl. */
const dimple = ({ flat, height }: Wrenched): Ring[] =>
	[1, 0.75, 0.5, 0.25, 0].map((part) => circle(flat * 0.58 * part, height - flat * 0.1 * (1 - part * part)));

/**
 * A bolt: its head, `height` tall, with six flats or twelve points for a spanner, standing on a
 * face, and under that face its shank, if it is given one.
 */
export const boltHead = (name: string, scene: Scene, size: Wrenched, shank?: Shank) =>
	fastener(name, scene, [...underHead(shank), ...wrenchedRings(size), ...dimple(size)]);

/** A hexagonal socket for a key, sunk in a face at `top`: from its mouth, which is countersunk, to its middle. */
export function socket(flat: number, top: number, depth: number): Ring[] {
	const edge = outline(flat);
	const mouth = edge(0) * 1.08;
	return [
		circle(mouth, top),
		(angle) => [edge(angle), top - (mouth - edge(angle))],
		(angle) => [edge(angle), top - depth],
		// The point of the drill that the socket was started with.
		circle(0, top - depth - flat * 0.3)
	];
}

/**
 * A nut that is closed over the end of what it is screwed onto: six flats, and a blind bore
 * tapped up into it from its foot, `depth` deep, with its mouth countersunk.
 */
export const capNut = (name: string, scene: Scene, size: Wrenched, bore: number, depth: number, pitch: number) =>
	fastener(name, scene, [
		circle(0, depth),
		...thread(bore + 0.1 * pitch, depth, pitch, pitch).map(([out, along]) => circle(out, along)),
		circle(bore + 0.6 * pitch, 0),
		...wrenchedRings(size),
		...dimple(size)
	]);

/**
 * A socket cap screw: a cylinder with a socket in its top, and its shank, if it is given one. The
 * side of its head is knurled for the fingers that run it in, between a plain band at its foot
 * and another under its top.
 */
export function capScrew(name: string, scene: Scene, radius: number, height: number, shank?: Shank) {
	const bevel = radius * 0.1;
	// A tooth of the knurl to every two divisions around the head.
	const [TEETH, DEPTH] = [48, radius * 0.035];
	const knurl = (along: number): Ring => (angle) => [
		radius - (Math.round((angle / TURN) * 2 * TEETH) % 2 ? DEPTH : 0),
		along
	];
	return fastener(
		name,
		scene,
		[
			...underHead(shank),
			circle(radius, 0),
			circle(radius, height * 0.16),
			knurl(height * 0.2),
			knurl(height * 0.78),
			circle(radius, height * 0.82),
			circle(radius, height - bevel),
			circle(radius - bevel, height),
			...socket(radius / 2, height, height / 2)
		],
		2 * TEETH
	);
}

/**
 * A nut's rings, and after them those of the thread down through it: from the mouth in its top
 * face, where the rings end, to the mouth in its foot, where they begin. Both mouths are
 * countersunk, and the thread is in relief, its crests `radius` from the axis.
 */
function tapped(rings: Ring[], radius: number): Ring[] {
	const [[mouth, foot], [, top]] = [rings[0](0), rings[rings.length - 1](0)];
	const pitch = Math.min(radius / 4, 0.002);
	return [
		...rings,
		...thread(radius + 0.1 * pitch, top - pitch / 2, foot + mouth - radius + pitch / 2, pitch).map(([out, along]) => circle(out, along)),
		circle(mouth, foot)
	];
}

/**
 * A hexagonal nut, `height` tall, with the corners of both its faces turned off. What it is
 * screwed onto comes through its top, `bore` from the axis. A swivel nut's `thread` is wider than
 * its bore: it is screwed onto one fitting, and only the neck of another comes through its top.
 */
export function nut(name: string, scene: Scene, flat: number, height: number, bore: number, thread = bore) {
	const edge = outline(flat);
	const bevel = flat * 0.08;
	return fastener(
		name,
		scene,
		tapped(
			[
				circle(thread + bevel, 0),
				circle(flat, 0),
				(angle) => [edge(angle), (edge(angle) - flat) * FALL],
				(angle) => [edge(angle), height - (edge(angle) - flat) * FALL],
				circle(flat, height),
				circle(bore + bevel, height),
				circle(bore, height - bevel)
			],
			thread
		)
	);
}

/** A twelve-point nut's size: its flats, how tall it is, what it is screwed onto, and its washer's radius. */
export type FlangedNut = { flat: number; height: number; bore: number; flange: number };

/** The rings of a flange nut, from its foot to the mouth of its thread. */
function flangeNutRings({ bore, ...size }: FlangedNut): Ring[] {
	const bevel = size.flat * 0.06;
	return [
		circle(bore + bevel, 0),
		...wrenchedRings({ ...size, points: 12 }),
		circle(bore + bevel, size.height),
		circle(bore, size.height - bevel)
	];
}

/**
 * A nut forged as a twelve-point bolt's head is, standing on a washer in one piece with it. Its
 * top face is flat from its points in to its thread, which is where its maker stamps it. What it
 * is screwed onto comes through its top.
 */
export const flangeNut = (name: string, scene: Scene, size: FlangedNut) =>
	fastener(name, scene, tapped(flangeNutRings(size), size.bore));

/** The rings of a lock nut, from its foot to the mouth of its thread. */
function lockNutRings({ flat, height, bore, flange }: FlangedNut): Ring[] {
	const edge = outline(flat, 12);
	const [foot, shoulder] = [height * 0.18, height * 0.66];
	const collar = flat * 0.9;
	const bevel = Math.min(flat * 0.07, (collar - bore) * 0.25);
	// A low nut's points are turned off less steeply, so that a third of their height is all they lose.
	const fall = Math.min(FALL, (shoulder - foot) / 3 / (edge(0) - flat));
	return [
		circle(bore + bevel, 0),
		circle(flange, 0),
		circle(flange, foot * 0.5),
		circle(edge(0) * 1.04, foot),
		(angle) => [edge(angle), foot],
		(angle) => [edge(angle), shoulder - (edge(angle) - flat) * fall],
		circle(flat, shoulder),
		circle(collar, shoulder + (flat - collar) * 0.6),
		circle(collar - bevel * 0.4, height - bevel),
		circle(collar - bevel * 1.4, height),
		circle(bore + bevel, height),
		circle(bore, height - bevel)
	];
}

/**
 * A lock nut as a racing car's are: twelve points for the spanner, standing on a washer forged in
 * one piece with them, and above them a plain collar, which is squeezed a little out of round to
 * grip the thread. What it is screwed onto comes through its top.
 */
export const lockNut = (name: string, scene: Scene, size: FlangedNut) =>
	fastener(name, scene, tapped(lockNutRings(size), size.bore));

/**
 * The way a stripe of lacquer runs over a twelve-point nut (see `witness`), given the nut's rings:
 * from the mouth of its thread, down between two of its points, to the foot of its washer. A
 * point is at angle 0, so the nut is turned a twenty-fourth of a turn under the stripe.
 */
const strokeOver = (rings: Ring[]): ProfilePoint[] =>
	rings
		.slice(1, -1)
		.reverse()
		.map((ring) => ring(TURN / 24));
export const lockNutStroke = (size: FlangedNut) => strokeOver(lockNutRings(size));
export const flangeNutStroke = (size: FlangedNut) => strokeOver(flangeNutRings(size));

/**
 * The face a cutter leaves on a painted casting, under what is bolted to it: a ring of bare metal
 * from `outer` in to `inner`, a hair proud of z = 0, looking up the axis.
 *
 * With `bore`, the hole the ring is around is there too: its wall, `depth` deep, and its floor,
 * unless it goes right `through`. With a `pitch` it is tapped, its thread in relief and its mouth
 * countersunk. A casting is cut too coarsely to keep so small a hole, so it has a wider well
 * where the hole is, and this covers it. It is darker down the hole, for a finish made so.
 */
export function spotFace(
	name: string,
	scene: Scene,
	outer: number,
	inner: number,
	bore?: { depth: number; pitch?: number; through?: boolean }
) {
	if (!bore) {
		return lay(
			revolve(
				name,
				scene,
				[
					[outer, PROUD],
					[inner, PROUD]
				],
				{ segments: AROUND }
			)
		);
	}
	const { depth, pitch, through } = bore;
	const profile: ProfilePoint[] = [
		[outer, PROUD],
		...(pitch
			? [[inner + 0.6 * pitch, PROUD] as ProfilePoint, ...thread(inner + 0.1 * pitch, -0.6 * pitch, pitch - depth, pitch), [inner, -depth] as ProfilePoint]
			: [[inner, PROUD] as ProfilePoint, [inner, -depth] as ProfilePoint]),
		...(through ? [] : [[0, -depth] as ProfilePoint])
	];
	let length = 0;
	const reached = profile.map(([out, along], index) => {
		const [beforeOut, beforeAlong] = profile[Math.max(index - 1, 0)];
		return (length += Math.hypot(out - beforeOut, along - beforeAlong));
	});
	// What light reaches the foot of the hole comes in at its mouth, and one that goes through has two.
	const deep = through ? depth / 2 : depth;
	const shut = inner / Math.hypot(inner, deep);
	return lay(
		lattice(
			name,
			scene,
			AROUND,
			profile.length,
			(row, column) => {
				const angle = (row / AROUND) * TURN;
				const [out, along] = profile[column];
				const down = Math.min(Math.max(-along, 0), depth);
				return {
					position: [out * Math.cos(angle), out * Math.sin(angle), along],
					uv: [row / AROUND, reached[column] / GRAIN],
					openness: 1 + ((shut - 1) * Math.min(down, 2 * deep - down)) / deep
				};
			},
			true
		)
	);
}

/**
 * A stripe of lacquer across a fastener and onto what it holds: the mark a mechanic makes once it
 * is tightened to its torque, which breaks if it turns. `stroke` is the way the stripe runs, as
 * points of a profile, out along the x axis: over the head and down its side, over a washer, onto
 * the seat. The stripe is `width` wide and lies proud of the faces it crosses, and of anything
 * stamped on them.
 */
export function witness(name: string, scene: Scene, stroke: ProfilePoint[], width: number) {
	const [positions, normals, uvs, indices]: number[][] = [[], [], [], []];
	stroke.slice(1).forEach(([out, along], index) => {
		const [fromOut, fromAlong] = stroke[index];
		const length = Math.hypot(out - fromOut, along - fromAlong);
		const facing = [(fromAlong - along) / length, 0, (out - fromOut) / length];
		const first = positions.length / 3;
		for (const [reach, height] of [
			[fromOut, fromAlong],
			[out, along]
		]) {
			for (const side of [-1, 1]) {
				positions.push(reach + facing[0] * 3 * PROUD, (side * width) / 2, height + facing[2] * 3 * PROUD);
				normals.push(...facing);
				uvs.push(0, 0);
			}
		}
		indices.push(first, first + 1, first + 3, first, first + 3, first + 2);
	});
	return lay(meshFrom(name, scene, positions, normals, uvs, indices));
}

/** A washer, with its upper edge turned off, and the edges of its `hole` broken. */
export function washer(name: string, scene: Scene, radius: number, thickness: number, hole: number) {
	const bevel = thickness * 0.3;
	const broken = thickness * 0.12;
	return revolve(
		name,
		scene,
		[
			[hole + broken, 0],
			[radius, 0],
			[radius, thickness - bevel],
			[radius - bevel, thickness],
			[hole + broken, thickness],
			[hole, thickness - broken],
			[hole, broken],
			[hole + broken, 0]
		],
		{ segments: AROUND }
	);
}

/**
 * The profile of a screw thread `radius` from its axis, from one place along it to another: crests
 * and roots, a `pitch` apart. Its turns are rings, which at the size of a bolt can't be told from
 * a helix.
 */
export function thread(radius: number, from: number, to: number, pitch: number): ProfilePoint[] {
	const turns = Math.max(Math.round(Math.abs(to - from) / pitch), 1);
	return Array.from({ length: 2 * turns + 1 }, (_, step) => [
		radius - (step % 2 ? 0 : 0.55 * pitch),
		from + ((to - from) * step) / (2 * turns)
	]);
}

/**
 * The threaded end of a bolt or a stud, standing `length` out of what it comes through, with its
 * end turned off. With `key`, a socket of those flats is sunk in its end, for the key that holds
 * a stud still while its nut is tightened.
 */
export function threadedEnd(name: string, scene: Scene, radius: number, length: number, pitch: number, key?: number) {
	const root = radius - 0.55 * pitch;
	const side: ProfilePoint[] = [
		...thread(radius, 0, length - pitch, pitch),
		[root, length - pitch * 0.4],
		[root - pitch * 0.4, length]
	];
	return fastener(name, scene, [
		...side.map(([out, along]) => circle(out, along)),
		...(key ? socket(key, length, 2 * key) : [circle(0, length)])
	]);
}

/**
 * A round tube along a path. Each section is turned no more than the path has, from one to the
 * next, so what is drawn on the tube doesn't twist along it. Its ends are closed flat.
 */
export function tube(name: string, scene: Scene, path: Vector3[], radius: number) {
	let across = Vector3.Right();
	return sweep(
		name,
		scene,
		path.map((centre, index) => {
			const heading = path[Math.min(index + 1, path.length - 1)]
				.subtract(path[Math.max(index - 1, 0)])
				.normalize();
			if (index === 0 && Math.abs(heading.x) > 0.9) across = Vector3.Up();
			across = across.subtract(heading.scale(Vector3.Dot(across, heading))).normalize();
			return { centre, across, up: Vector3.Cross(heading, across), width: radius, depth: radius };
		}),
		1,
		true
	);
}
