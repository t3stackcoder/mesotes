import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { revolve, type ProfilePoint } from '#lib/webgpu/geometry.ts';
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
 * `sides`, it is a bolt head or a nut with that many flats.
 */
export function stud(
	name: string,
	scene: Scene,
	radius: number,
	along: number,
	[diameter, height]: [number, number],
	sides?: number
) {
	const cylinder = CreateCylinder(name, { diameter, height, tessellation: sides ?? 24 }, scene);
	if (sides) cylinder.convertToFlatShadedMesh();
	cylinder.rotation.x = Math.PI / 2;
	cylinder.position.set(radius, 0, along);
	cylinder.bakeCurrentTransformIntoVertices();
	return cylinder;
}
