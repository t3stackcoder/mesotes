import '@babylonjs/core/Meshes/instancedMesh.js';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { lattice, meshFrom, revolve, sweep, type ProfilePoint } from '#lib/webgpu/geometry.ts';
import { createSheet, heightsOf, letter, texelsOf } from '#lib/webgpu/lettering.ts';
import { material, type Look } from '#lib/webgpu/materials.ts';
import type { Quality } from '#lib/webgpu/quality.ts';
import { dataTexture, normalsFromHeights, turned } from '#lib/webgpu/textures.ts';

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
	aluminium: { colour: [0.62, 0.63, 0.65], roughness: 0.34, brushed: 0.6 }
} satisfies Record<string, Pick<Look, 'colour' | 'roughness' | 'brushed'>>;
export type Metal = keyof typeof METALS;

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
	const metal = (name: Metal) => material(scene, name, { ...METALS[name], metallic: 1, normal: lines });
	return {
		stainless: metal('stainless'),
		plated: metal('plated'),
		black: metal('black'),
		titanium: metal('titanium'),
		copper: metal('copper'),
		anodised: metal('anodised'),
		aluminium: metal('aluminium'),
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
 * finish's own lines suit a part about `GRAIN` long.
 */
export function finishFor({ scene, finish }: Build, metal: Metal, length: number) {
	const lines = finish.lines.clone();
	lines.vScale = length / GRAIN;
	return material(scene, `${metal} ${length}`, { ...METALS[metal], metallic: 1, normal: lines });
}

/**
 * What is stamped or etched on a flat face of a part: a ring of writing about the part's axis,
 * from `outer` in to `inner`, at `top` along the axis. The writing is sunk a little, and its tops
 * are outward. It is written `times` around, and breaks at angle 0. `tone` is how light it is
 * beside the metal: darker, as a punch or a laser leaves steel and titanium, or many times
 * lighter, as a laser leaves black anodising. The ring is the part's own metal, and lies a hair
 * proud of the face, which must look up the axis.
 */
export function stamped(
	build: Build,
	name: string,
	metal: Metal,
	text: string,
	[outer, inner]: number[],
	top: number,
	{ times = 2, height = (outer - inner) * 0.5, weight = 700, tone = 0.25 } = {}
) {
	const { scene, quality } = build;
	const band = revolve(
		name,
		scene,
		[
			[outer, top + PROUD],
			[inner, top + PROUD]
		],
		{ segments: quality.segments }
	);
	// The sheet is written once and goes around the ring `times`, so it covers that part of it.
	// It is as fine as makes a capital 40 texels tall, and no finer than the tier's textures are.
	const sheet = createSheet(
		Math.min(Math.ceil((40 * Math.PI * (outer + inner)) / times / height), quality.textureSize),
		Math.min(Math.ceil((40 * (outer - inner)) / height), quality.textureSize / 16),
		(v) => (TURN * (outer + v * (inner - outer))) / times,
		outer - inner
	);
	const { context, width, height: rows } = sheet;
	context.fillStyle = 'rgb(255 255 255)';
	letter(sheet, text, { at: [0.5, 0.5], height, family: LETTERS, weight, spacing: 0.14 });
	// Sunk by a tenth of the writing's height.
	const sunk = normalsFromHeights(heightsOf(sheet), width, rows, (-0.1 * height * rows) / sheet.along);
	const { colour, ...look } = METALS[metal];
	const shade = (by: number) =>
		`rgb(${colour.map((part) => Math.round(255 * (part * by) ** (1 / 2.2))).join(' ')})`;
	context.globalCompositeOperation = 'source-in';
	context.fillStyle = shade(tone);
	context.fillRect(0, 0, width, rows);
	context.globalCompositeOperation = 'destination-over';
	context.fillStyle = shade(1);
	context.fillRect(0, 0, width, rows);
	const [picture, normal] = [dataTexture(scene, texelsOf(sheet), width, rows, true), dataTexture(scene, sunk, width, rows)];
	picture.uScale = normal.uScale = times;
	band.material = material(scene, name, { ...look, colour: [1, 1, 1], picture, metallic: 1, normal });
	return band;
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

/** The head of a bolt, `height` tall, with six flats or twelve points for a spanner. */
export function boltHead(name: string, scene: Scene, size: Wrenched) {
	const { flat, height } = size;
	return fastener(name, scene, [
		circle(0, 0),
		...wrenchedRings(size),
		// The middle of the head is dimpled, as it leaves the forge: a shallow bowl.
		...[1, 0.75, 0.5, 0.25, 0].map((part) => circle(flat * 0.58 * part, height - flat * 0.1 * (1 - part * part)))
	]);
}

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
 * The head of a socket cap screw: a cylinder with a socket in its top. Its side is knurled for
 * the fingers that run it in, between a plain band at its foot and another under its top.
 */
export function capScrew(name: string, scene: Scene, radius: number, height: number) {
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
 * A hexagonal nut, `height` tall, with the corners of both its faces turned off. What it is
 * screwed onto comes through its top, `bore` from the axis.
 */
export function nut(name: string, scene: Scene, flat: number, height: number, bore: number) {
	const edge = outline(flat);
	const bevel = flat * 0.08;
	return fastener(name, scene, [
		circle(bore, 0),
		circle(flat, 0),
		(angle) => [edge(angle), (edge(angle) - flat) * FALL],
		(angle) => [edge(angle), height - (edge(angle) - flat) * FALL],
		circle(flat, height),
		circle(bore + bevel, height),
		circle(bore, height - bevel)
	]);
}

/** A twelve-point nut's size: its flats, how tall it is, what it is screwed onto, and its washer's radius. */
export type FlangedNut = { flat: number; height: number; bore: number; flange: number };

/** The rings of a flange nut, from its foot to the mouth of its thread. */
function flangeNutRings({ bore, ...size }: FlangedNut): Ring[] {
	const bevel = size.flat * 0.06;
	return [
		circle(bore, 0),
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
	fastener(name, scene, flangeNutRings(size));

/** The rings of a lock nut, from its foot to the mouth of its thread. */
function lockNutRings({ flat, height, bore, flange }: FlangedNut): Ring[] {
	const edge = outline(flat, 12);
	const [foot, shoulder] = [height * 0.18, height * 0.66];
	const collar = flat * 0.9;
	const bevel = Math.min(flat * 0.07, (collar - bore) * 0.25);
	// A low nut's points are turned off less steeply, so that a third of their height is all they lose.
	const fall = Math.min(FALL, (shoulder - foot) / 3 / (edge(0) - flat));
	return [
		circle(bore, 0),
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
export const lockNut = (name: string, scene: Scene, size: FlangedNut) => fastener(name, scene, lockNutRings(size));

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
 */
export const spotFace = (name: string, scene: Scene, outer: number, inner: number) =>
	revolve(
		name,
		scene,
		[
			[outer, PROUD],
			[inner, PROUD]
		],
		{ segments: AROUND }
	);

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
	return meshFrom(name, scene, positions, normals, uvs, indices);
}

/** A washer, with its upper edge turned off. */
export function washer(name: string, scene: Scene, radius: number, thickness: number) {
	const bevel = thickness * 0.3;
	return revolve(
		name,
		scene,
		[
			[radius, 0],
			[radius, thickness - bevel],
			[radius - bevel, thickness],
			[0, thickness]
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
 * next, so what is drawn on the tube doesn't twist along it. Its ends are open, as a swept bar's are.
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
		1
	);
}
