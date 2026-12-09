import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { createCaliper, PLACE } from './caliper.ts';
import { createDisc } from './disc.ts';
import { createLine, FOOT } from './line.ts';
import type { Build } from './parts.ts';
import { createUpright } from './upright.ts';

/**
 * Builds the brake about the axle: a drilled iron disc on an aluminium bell, which turns with the
 * wheel, and what doesn't: a six-piston caliper over the disc's edge, the upright it is bolted to,
 * and the line that brings it fluid. `turning` is what goes round with the wheel. `fixed` is the
 * node of what stays still, and `held` its parts.
 */
export function createBrake(build: Build) {
	const turning = createDisc(build);
	const fixed = new TransformNode('fixed', build.scene);
	const caliper = new TransformNode('caliper', build.scene);
	caliper.parent = fixed;
	caliper.rotation.z = PLACE;
	const clamped = createCaliper(build);
	for (const part of clamped) part.parent = caliper;
	const carrier = [...createUpright(build, FOOT), ...createLine(build)];
	for (const part of carrier) part.parent = fixed;
	return { turning, fixed, held: [...clamped, ...carrier] };
}
