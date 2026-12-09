import '@babylonjs/core/Meshes/instancedMesh.js';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { lattice, revolve, sweep, type ProfilePoint } from '#lib/webgpu/geometry.ts';
import { createSheet } from '#lib/webgpu/lettering.ts';
import { material, type Look } from '#lib/webgpu/materials.ts';
import type { Quality } from '#lib/webgpu/quality.ts';

/*
 * What the wheel's parts share. Lengths are in metres. The axle is the z axis, and the wheel's
 * outer face looks down -z.
 */

/** What every part is built with. */
export type Build = { scene: Scene; quality: Quality; finish: Finishes };

export const TURN = 2 * Math.PI;
/** The family the wheel's lettering is written in, once the font is loaded under it. */
export const LETTERS = 'Wheel lettering';

/** The finishes of the wheel's small parts. No two kinds of fastener on a car are plated alike. */
export type Finishes = ReturnType<typeof createFinishes>;

export function createFinishes(scene: Scene) {
	const metal = (name: string, colour: Look['colour'], roughness: number, brushed?: number) =>
		material(scene, name, { colour, metallic: 1, roughness, brushed });
	return {
		/** Stainless steel as it leaves the lathe: hose ends, pins and pipes. */
		stainless: metal('stainless', [0.56, 0.57, 0.58], 0.3, 0.5),
		/** Steel plated with zinc and nickel, a duller and bluer grey: nuts, washers and brackets. */
		plated: metal('zinc plate', [0.36, 0.38, 0.41], 0.42),
		/** Steel blacked in oxide: screws. */
		black: metal('black oxide', [0.035, 0.035, 0.04], 0.42),
		/** Titanium, a warm grey: what holds the wheel and the caliper on. */
		titanium: metal('titanium', [0.42, 0.39, 0.36], 0.28, 0.5),
		/** The soft copper of a washer that seals by being crushed. */
		copper: metal('copper', [0.9, 0.52, 0.38], 0.38),
		/** Aluminium anodised black. */
		anodised: metal('anodised', [0.05, 0.05, 0.055], 0.38),
		rubber: material(scene, 'rubber', { colour: [0.02, 0.02, 0.02], metallic: 0, roughness: 0.7 })
	};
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
				uv: [row / around, column / (rings.length - 1)]
			};
		},
		true
	);
}

/**
 * The head of a bolt, `height` tall, with six flats or twelve points for a spanner. With
 * `flange`, it stands on a washer of that radius, forged in one piece with it.
 */
export function boltHead(
	name: string,
	scene: Scene,
	{ flat, height, flange, points = 6 }: { flat: number; height: number; flange?: number; points?: 6 | 12 }
) {
	const edge = outline(flat, points);
	const foot = flange ? height * 0.24 : 0;
	return fastener(name, scene, [
		circle(0, 0),
		...(flange ? [circle(flange, 0), circle(flange, foot * 0.45), circle(edge(0) * 1.04, foot)] : []),
		(angle) => [edge(angle), foot],
		(angle) => [edge(angle), height - (edge(angle) - flat) * FALL],
		circle(flat, height),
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

/** The head of a socket cap screw: a cylinder with a socket in its top. */
export function capScrew(name: string, scene: Scene, radius: number, height: number) {
	const bevel = radius * 0.1;
	return fastener(name, scene, [
		circle(radius, 0),
		circle(radius, height - bevel),
		circle(radius - bevel, height),
		...socket(radius / 2, height, height / 2)
	]);
}

/** The head of a button screw: a low dome with a socket in its top. */
export function buttonScrew(name: string, scene: Scene, radius: number, height: number) {
	const flat = radius * 0.38;
	const mouth = outline(flat)(0) * 1.08;
	const rim = height * 0.12;
	return fastener(name, scene, [
		circle(radius, 0),
		circle(radius, rim),
		...[0.25, 0.5, 0.75].map((part) =>
			circle(
				mouth + (radius - mouth) * Math.cos((part * Math.PI) / 2),
				rim + (height - rim) * Math.sin((part * Math.PI) / 2)
			)
		),
		...socket(flat, height, height * 0.6)
	]);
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

/** The threaded end of a bolt or a stud, standing `length` out of what it comes through, with its end turned off. */
export function threadedEnd(name: string, scene: Scene, radius: number, length: number, pitch: number) {
	const root = radius - 0.55 * pitch;
	return revolve(
		name,
		scene,
		[...thread(radius, 0, length - pitch, pitch), [root, length - pitch * 0.4], [root - pitch * 0.4, length], [0, length]],
		{ segments: AROUND }
	);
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
