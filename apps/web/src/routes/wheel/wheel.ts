import letters from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { loadFont } from '@mesotes/webgpu/lettering';
import type { Quality } from '@mesotes/webgpu/quality';
import { createAxle } from './axle.ts';
import { createBrake } from './brake.ts';
import { along, casts, createFinishes, ease, LEAVING, LETTERS, PARTING, type Piece } from './parts.ts';
import { createRim } from './rim.ts';
import { ENGAGEMENT, UNTHREAD } from './playback.ts';
import { createTyre } from './tyre.ts';

/**
 * How far everything behind the wheel backs out of the barrel, together, as the rim leaves the
 * hub: until the caliper is clear of the tyre, and can lift off the disc.
 */
const CLEAR = 0.265;
const RIM_TRAVEL = 0.3;

/**
 * Builds a 20 inch centre-lock race wheel about the origin: a carbon fibre rim on a track tyre,
 * over a drilled iron brake disc with a six-piston caliper, on the stub axle that turns in its
 * upright. `meshes` is every part, and `casters` are those of them with a shadow to cast.
 *
 * `explode` takes the wheel apart, by an amount from 0, where it is whole, to 1, and says how far
 * it then reaches along the axle: from `front`, before the wheel, to `back`, behind it. The tyre
 * stays where it stands, and everything else leaves it along the axle.
 */
export async function createWheel(scene: Scene, quality: Quality) {
	await loadFont(LETTERS, letters);
	const build = { scene, quality, finish: createFinishes(scene) };
	const root = new TransformNode('wheel', scene);
	const turning = new TransformNode('turning', scene);
	turning.parent = root;

	const { tyre } = createTyre(build);
	const rim = createRim(build);
	const axle = createAxle(build);
	const brake = createBrake(build);
	brake.fixed.parent = root;
	// What goes round with the axle, and its bearings. The caliper and the upright stay where they are.
	for (const { meshes } of [tyre, rim.rim, rim.lock, ...Object.values(axle), brake.bell, brake.disc].flat()) {
		for (const mesh of meshes) mesh.parent = turning;
	}

	// Where each group stands once the wheel is apart: how far along the axle from where it is
	// fitted, in the order they come off, from the front of the wheel to behind the upright.
	const stations: [group: Piece[], station: number][] = [
		[rim.lock, -RIM_TRAVEL],
		[rim.rim, -RIM_TRAVEL],
		[brake.bell, 0.315],
		[brake.disc, 0.355],
		[brake.caliper, 0.485],
		[axle.axle, 0.525],
		// What the upright holds, and what is bolted to it or through it, opens from where it stands.
		[brake.upright, 0.705],
		[axle.bearings, 0.705],
		[axle.fastening, 0.705]
	];
	for (const { moves } of rim.lock) {
		moves.push(
			{ by: along(-ENGAGEMENT), during: UNTHREAD },
			{ by: along(ENGAGEMENT - 0.19), during: [UNTHREAD[1], 0.23] }
		);
	}
	for (const [group, station] of stations) {
		for (const { moves } of group) {
			if (station < 0) moves.push({ by: along(station), during: LEAVING });
			else moves.push({ by: along(CLEAR), during: LEAVING }, { by: along(station - CLEAR), during: PARTING });
		}
	}

	const pieces = [...tyre, ...stations.flatMap(([group]) => group)];
	// Where each piece's meshes rest, and the stretch of the axle it takes up there. A mesh is
	// given a place of its own: two that were built at one place may share it.
	const rest = pieces.map(({ meshes }) => {
		let [front, back] = [Infinity, -Infinity];
		const at = meshes.map((mesh) => {
			mesh.position = mesh.position.clone();
			mesh.computeWorldMatrix(true);
			const { minimumWorld, maximumWorld } = mesh.getBoundingInfo().boundingBox;
			[front, back] = [Math.min(front, minimumWorld.z), Math.max(back, maximumWorld.z)];
			return mesh.position.clone();
		});
		return { at, front, back };
	});

	// How far each piece has gone from where it rests, and how far the one being placed is to go.
	const gone = pieces.map(() => Vector3.Zero());
	const going = Vector3.Zero();
	const explode = (amount: number) => {
		let [front, back] = [Infinity, -Infinity];
		pieces.forEach(({ meshes, moves }, index) => {
			going.setAll(0);
			for (const { by, during } of moves) {
				by.scaleAndAddToRef(ease(amount, during), going);
			}
			// A piece that is where it was last put is left alone. One that is put there again is
			// taken to have moved, and all that follows from its place is worked out and sent to
			// the GPU again.
			if (!going.equals(gone[index])) {
				gone[index].copyFrom(going);
				meshes.forEach((mesh, each) => rest[index].at[each].addToRef(going, mesh.position));
			}
			// Every frame the pieces are built in is turned about the axle and no other way, so a
			// piece goes as far along the axle as its moves do.
			front = Math.min(front, rest[index].front + going.z);
			back = Math.max(back, rest[index].back + going.z);
		});
		rim.release(amount, RIM_TRAVEL * ease(amount, LEAVING));
		return { front, back };
	};

	const meshes = pieces.flatMap((piece) => piece.meshes);
	return { root, meshes, casters: meshes.filter(casts), explode };
}
