import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { createCaliper, PLACE } from './caliper.ts';
import { createDisc } from './disc.ts';
import { createLine, FOOT } from './line.ts';
import { LIFTING, type Build, type Piece } from './parts.ts';
import { createUpright } from './upright.ts';

/** How far the caliper lifts off the disc when the wheel comes apart: straight out from the axle, clear of the disc's edge. */
const LIFT = 0.21;

/**
 * Builds the brake about the axle: a drilled iron disc on an aluminium bell, which turn with the
 * wheel, and what doesn't: a six-piston caliper over the disc's edge, the upright it is bolted to,
 * and the line that brings it fluid. `fixed` is the node of what stays still.
 *
 * Its pieces are in the groups that leave each other when the wheel comes apart. The caliper is
 * one group with its hose, which stays bolted to it, and lifts off the disc with it. The upright
 * is another, with what is bolted to it: the bearing's ring, the caliper's bolts, and the bracket
 * and union that the hose pulls out of.
 */
export function createBrake(build: Build) {
	const { disc, bell } = createDisc(build);
	const fixed = new TransformNode('fixed', build.scene);
	const turned = new TransformNode('caliper', build.scene);
	turned.parent = fixed;
	turned.rotation.z = PLACE;
	const clamp = createCaliper(build);
	const upright = createUpright(build, FOOT);
	const line = createLine(build);
	const parent = (pieces: Piece[], node: TransformNode) => {
		for (const { meshes } of pieces) for (const mesh of meshes) mesh.parent = node;
	};
	parent([...clamp.caliper, ...clamp.mounts], turned);
	parent([...upright.upright, ...upright.retainer, ...line.hose, ...line.union], fixed);

	// The caliper is built standing at the top of the disc, where out from the axle is +y, and the
	// hose where it lies.
	const lift = (pieces: Piece[], out: Vector3) => {
		for (const { moves } of pieces) moves.push({ by: out.scale(LIFT), during: LIFTING });
	};
	lift(clamp.caliper, Vector3.Up());
	lift(line.hose, new Vector3(-Math.sin(PLACE), Math.cos(PLACE), 0));

	return {
		fixed,
		bell,
		disc,
		caliper: [...clamp.caliper, ...line.hose],
		upright: [...upright.upright, ...upright.retainer, ...clamp.mounts, ...line.union]
	};
}
