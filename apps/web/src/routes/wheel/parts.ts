import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { lattice, revolve, type ProfilePoint } from '#lib/webgpu/geometry.ts';
import { createSheet } from '#lib/webgpu/lettering.ts';
import type { Quality } from '#lib/webgpu/quality.ts';

/*
 * What the wheel's parts share. Lengths are in metres. The axle is the z axis, and the wheel's
 * outer face looks down -z.
 */

/** What every part is built with. */
export type Build = { scene: Scene; quality: Quality };

export const TURN = 2 * Math.PI;
/** The family the wheel's lettering is written in, once the font is loaded under it. */
export const LETTERS = 'Wheel lettering';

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

/** A part and its copies, evenly spaced about the axle. The part is drawn once for all of them. */
export function around(part: Mesh, count: number, first = 0): AbstractMesh[] {
	return Array.from({ length: count }, (_, index) => {
		const copy = index === 0 ? part : part.createInstance(`${part.name} ${index + 1}`);
		copy.rotation.z = first + (index / count) * TURN;
		return copy;
	});
}

/**
 * A cylinder along the axle's direction, `radius` from it at angle 0, centred at `along`. With
 * `sides`, it is a bolt head or a nut with that many flats, `diameter` across its corners, which
 * are turned off at both faces as a nut's are.
 */
export function stud(
	name: string,
	scene: Scene,
	radius: number,
	along: number,
	[diameter, height]: [number, number],
	sides?: number
) {
	if (!sides) {
		const cylinder = CreateCylinder(name, { diameter, height, tessellation: 24 }, scene);
		cylinder.rotation.x = Math.PI / 2;
		cylinder.position.set(radius, 0, along);
		cylinder.bakeCurrentTransformIntoVertices();
		return cylinder;
	}
	// Each face is flat out to the circle that touches the flats, and falls away from there to the
	// corners: a little more steeply than a nut's 30 degrees, so that its edge is kept (see CREASE).
	const [STEPS, FALL] = [8, 0.7];
	const flat = (diameter / 2) * Math.cos(Math.PI / sides);
	// Rows go around, a corner at every `STEPS`. Columns go from the middle of one face, out over
	// its turned edge, along the flat and in to the middle of the other face.
	return lattice(
		name,
		scene,
		sides * STEPS,
		6,
		(row, column) => {
			const edge = flat / Math.cos((((row % STEPS) / STEPS - 0.5) * TURN) / sides);
			const out = [0, flat, edge, edge, flat, 0][column];
			const up = (column < 3 ? -1 : 1) * (height / 2 - Math.max(out - flat, 0) * FALL);
			const angle = (row / (sides * STEPS)) * TURN;
			return {
				position: [radius + out * Math.cos(angle), out * Math.sin(angle), along + up],
				uv: [0, 0]
			};
		},
		true
	);
}
