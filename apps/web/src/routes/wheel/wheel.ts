import letters from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { loadFont } from '#lib/webgpu/lettering.ts';
import { material } from '#lib/webgpu/materials.ts';
import type { Quality } from '#lib/webgpu/quality.ts';
import { createBrake } from './brake.ts';
import { LETTERS } from './parts.ts';
import { createRim } from './rim.ts';
import { createTyre } from './tyre.ts';

/**
 * Builds a 20 inch centre-lock race wheel about the origin: a carbon fibre rim on a track tyre,
 * over a drilled iron brake disc with a six-piston caliper, on its upright. `turning` holds what
 * goes round with the axle, and the caliper and the upright stay where they are. `meshes` is
 * every part, for the shadows.
 */
export async function createWheel(scene: Scene, quality: Quality) {
	await loadFont(LETTERS, letters);
	const build = { scene, quality };
	const root = new TransformNode('wheel', scene);
	const turning = new TransformNode('turning', scene);
	turning.parent = root;

	const steel = material(scene, 'steel', { colour: [0.56, 0.57, 0.58], metallic: 1, roughness: 0.32 });
	const anodised = material(scene, 'anodised', {
		colour: [0.05, 0.05, 0.055],
		metallic: 1,
		roughness: 0.38
	});

	const brake = createBrake(build, anodised, steel);
	brake.fixed.parent = root;
	const turned = [...createTyre(build), ...createRim(build, anodised, steel), ...brake.turning];
	for (const part of turned) part.parent = turning;

	return { root, turning, meshes: [...turned, ...brake.held] };
}
