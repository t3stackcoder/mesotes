import type { Scene } from '@babylonjs/core/scene.js';
import { castAs, CREASE, meshFrom } from './geometry.ts';

/**
 * A solid, given as the distance in metres from a point to its surface: negative inside. Shapes
 * are put together from distances with `meet`, `join` and `cut`, which is how a cast part gets
 * its fillets and a machined one its chamfers, where a model built of separate blocks has neither.
 *
 * The distance need not be exact. Away from the surface it may be any amount too near, and up
 * to half again too far.
 */
export type Solid = (x: number, y: number, z: number) => number;

/** The distance to a slab that reaches `half` either side of 0 along one axis. */
export const slab = (along: number, half: number) => Math.abs(along) - half;

/**
 * How far a point is from an axis, given where it is across it. Less this is the distance to a
 * cylinder. A solid is asked its distance hundreds of thousands of times, and `Math.hypot` is
 * several times slower.
 */
export const fromAxis = (x: number, y: number) => Math.sqrt(x * x + y * y);

/**
 * What two solids share. The edge where their surfaces cross is rounded, by about `fillet`, or
 * left sharp with a fillet of 0.
 */
export function meet(a: number, b: number, fillet: number) {
	if (fillet === 0) return Math.max(a, b);
	const blend = Math.max(fillet - Math.abs(a - b), 0) / fillet;
	return Math.max(a, b) + blend * blend * fillet * 0.25;
}

/** Two solids as one, with a fillet in the corner where they join. */
export const join = (a: number, b: number, fillet: number) => -meet(-a, -b, fillet);

/** The first solid with the second cut out of it. */
export const cut = (a: number, b: number, fillet: number) => meet(a, -b, fillet);

/**
 * What two solids share, with the edge where their surfaces cross cut off flat, `size` back from
 * it along each: the chamfer a mill leaves.
 */
export const chamfer = (a: number, b: number, size: number) =>
	Math.max(a, b, (a + b + size) * Math.SQRT1_2);

/**
 * Makes a mesh of a solid's surface, inside the box from `min` to `max`, which must hold all of
 * it. The box is cut into cubes `cell` metres along an edge, and each cube the surface passes
 * through gets one vertex. A sharp edge or corner of the solid is kept sharp wherever it runs, but
 * a step or a groove narrower than a cube is lost.
 *
 * `tile` gives the part texture coordinates, for a finish that runs no one way, as paint doesn't.
 * They are laid over it as over a box, `tile` metres to a repeat: each triangle takes them from the
 * two axes it lies most nearly along.
 *
 * A part cut finer than a lamp's map can show casts its shadow as the same solid cut from cubes of
 * `shadowCell`, where those are the larger (see `castAs` in geometry.ts). Its flat faces and its
 * sharp edges are where the part's own are, so the shadow is the part's. `shadowCell` must be
 * less than the solid is thick.
 */
export function sculpt(
	name: string,
	scene: Scene,
	solid: Solid,
	min: [x: number, y: number, z: number],
	max: [x: number, y: number, z: number],
	cell: number,
	tile?: number,
	shadowCell = cell
) {
	const { positions, normals, uvs, indices } = surfaceOf(solid, min, max, cell, tile);
	const mesh = meshFrom(name, scene, positions, normals, uvs, indices);
	if (shadowCell > cell) {
		const coarse = surfaceOf(solid, min, max, shadowCell);
		castAs(mesh, coarse.positions, coarse.normals, coarse.indices);
	}
	return mesh;
}

/** The surface of a solid as triangles, which `meshFrom` takes (see `sculpt`). */
function surfaceOf(
	solid: Solid,
	min: [x: number, y: number, z: number],
	max: [x: number, y: number, z: number],
	cell: number,
	tile?: number
) {
	// The distance is taken at every corner of every cube, but first at the middle of each block
	// of cubes. A block whose middle is further from the surface than the block reaches can't hold
	// any of it, and its corners are not asked about.
	const BLOCK = 4;
	const [nx, ny, nz] = min.map(
		(low, axis) => Math.ceil((max[axis] - low) / cell / BLOCK) * BLOCK + 1
	);
	const reach = BLOCK * cell * Math.sqrt(3) * 0.75;
	const distances = new Float32Array(nx * ny * nz);
	for (let bz = 0; bz < nz; bz += BLOCK) {
		for (let by = 0; by < ny; by += BLOCK) {
			for (let bx = 0; bx < nx; bx += BLOCK) {
				const middle = solid(
					min[0] + (bx + BLOCK / 2) * cell,
					min[1] + (by + BLOCK / 2) * cell,
					min[2] + (bz + BLOCK / 2) * cell
				);
				const far = Math.abs(middle) > reach;
				for (let k = bz; k < Math.min(bz + BLOCK, nz); k++) {
					for (let j = by; j < Math.min(by + BLOCK, ny); j++) {
						for (let i = bx; i < Math.min(bx + BLOCK, nx); i++) {
							distances[i + nx * (j + ny * k)] = far
								? middle
								: solid(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
						}
					}
				}
			}
		}
	}

	/** The way the surface faces at a point on it: the way the distance grows. */
	const facing = (x: number, y: number, z: number, into: number[], at: number) => {
		const NUDGE = 1e-7;
		const here = solid(x, y, z);
		const dx = solid(x + NUDGE, y, z) - here;
		const dy = solid(x, y + NUDGE, z) - here;
		const dz = solid(x, y, z + NUDGE) - here;
		const length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
		into[at] = dx / length;
		into[at + 1] = dy / length;
		into[at + 2] = dz / length;
	};

	// Where the surface crosses an edge of the grid, and the way it faces there: six numbers a
	// crossing. An edge is shared by four cubes, and is worked out for the first that asks.
	const crossings: number[] = [];
	const crossingOf = new Int32Array(distances.length * 3).fill(-1);
	const stride = [1, nx, nx * ny];
	const crossing = (i: number, j: number, k: number, axis: number) => {
		const from = i + nx * (j + ny * k);
		let at = crossingOf[from * 3 + axis];
		if (at < 0) {
			at = crossings.length;
			crossingOf[from * 3 + axis] = at;
			const place = [min[0] + i * cell, min[1] + j * cell, min[2] + k * cell];
			const start = place[axis];
			// The stretch of the edge that the crossing is on: where each end is along the edge,
			// and the distance there. Where the edge meets one face of the solid, the distance
			// changes evenly along it, and the crossing is where a straight line between the ends
			// says. Beside an edge of the solid it is not, so the stretch is narrowed until it is, by
			// that line and by halves in turn.
			let [low, high] = [0, 1];
			let [atLow, atHigh] = [distances[from], distances[from + stride[axis]]];
			for (let step = 0; step < 12; step++) {
				const along = step % 2 ? (low + high) / 2 : low + ((high - low) * atLow) / (atLow - atHigh);
				place[axis] = start + along * cell;
				const here = solid(place[0], place[1], place[2]);
				if (Math.abs(here) < cell * 1e-3) break;
				if (here < 0 === atLow < 0) [low, atLow] = [along, here];
				else [high, atHigh] = [along, here];
			}
			crossings.push(place[0], place[1], place[2], 0, 0, 0);
			facing(place[0], place[1], place[2], crossings, at + 3);
		}
		return at;
	};

	// Dual contouring. A cube with corners on both sides of the surface gets a vertex. Each
	// crossing on the cube's edges says the surface is a plane there, and the vertex goes where
	// those planes come nearest to meeting, which on an edge or at a corner of the solid is the
	// edge or the corner itself. Each edge of the grid that the surface crosses then gets a face,
	// between the vertices of the four cubes around it.
	const points: number[] = [];
	const quads: number[] = [];
	// The groups of ways the surface faces at each vertex (see below). A vertex whose crossings
	// agree has one group, their sum. One whose crossings don't is on an edge of the solid, or on
	// a bend too tight for its cube. Its groups are found once the faces are known, from its
	// cube's crossings, which are kept for it.
	const groups: number[][] = [];
	const edged: (number[] | undefined)[] = [];
	const AGREE = Math.cos(CREASE / 2);
	const cubes = [nx - 1, ny - 1, nz - 1];
	const vertexOf = new Int32Array(cubes[0] * cubes[1] * cubes[2]);
	const step = [1, cubes[0], cubes[0] * cubes[1]];
	const corner = new Float32Array(8);
	const met: number[] = [];
	// How strongly a vertex is held to the middle of its cube's crossings, where the planes leave
	// it free: all of it on a flat face, and along the edge on an edge.
	const HOLD = 0.06;
	for (let k = 0; k < cubes[2]; k++) {
		for (let j = 0; j < cubes[1]; j++) {
			for (let i = 0; i < cubes[0]; i++) {
				let inside = 0;
				for (let c = 0; c < 8; c++) {
					corner[c] = distances[i + (c & 1) + nx * (j + ((c >> 1) & 1) + ny * (k + (c >> 2)))];
					if (corner[c] < 0) inside++;
				}
				if (inside === 0 || inside === 8) continue;

				// The planes, summed as the equations of the point nearest to them all. This runs
				// for every cube of the surface, so it is written out a number at a time.
				let xx = HOLD;
				let yy = HOLD;
				let zz = HOLD;
				let xy = 0;
				let xz = 0;
				let yz = 0;
				let bx = 0;
				let by = 0;
				let bz = 0;
				let mx = 0;
				let my = 0;
				let mz = 0;
				let sx = 0;
				let sy = 0;
				let sz = 0;
				let count = 0;
				let first = 0;
				let agreed = true;
				met.length = 0;
				for (let c = 0; c < 8; c++) {
					for (let axis = 0; axis < 3; axis++) {
						const other = c | (1 << axis);
						if (other === c || corner[c] < 0 === corner[other] < 0) continue;
						const at = crossing(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2), axis);
						const px = crossings[at];
						const py = crossings[at + 1];
						const pz = crossings[at + 2];
						const fx = crossings[at + 3];
						const fy = crossings[at + 4];
						const fz = crossings[at + 5];
						if (count === 0) first = at;
						met.push(at);
						agreed &&=
							fx * crossings[first + 3] + fy * crossings[first + 4] + fz * crossings[first + 5] >
							AGREE;
						sx += fx;
						sy += fy;
						sz += fz;
						const along = fx * px + fy * py + fz * pz;
						xx += fx * fx;
						xy += fx * fy;
						xz += fx * fz;
						yy += fy * fy;
						yz += fy * fz;
						zz += fz * fz;
						bx += fx * along;
						by += fy * along;
						bz += fz * along;
						mx += px;
						my += py;
						mz += pz;
						count++;
					}
				}
				mx /= count;
				my /= count;
				mz /= count;
				// Solved for how far the vertex is from the middle of the crossings.
				const rx = bx - ((xx - HOLD) * mx + xy * my + xz * mz);
				const ry = by - (xy * mx + (yy - HOLD) * my + yz * mz);
				const rz = bz - (xz * mx + yz * my + (zz - HOLD) * mz);
				const cxx = yy * zz - yz * yz;
				const cxy = xz * yz - xy * zz;
				const cxz = xy * yz - xz * yy;
				const cyy = xx * zz - xz * xz;
				const cyz = xy * xz - xx * yz;
				const czz = xx * yy - xy * xy;
				const determinant = xx * cxx + xy * cxy + xz * cxz;
				const moved = [
					mx + (cxx * rx + cxy * ry + cxz * rz) / determinant,
					my + (cxy * rx + cyy * ry + cyz * rz) / determinant,
					mz + (cxz * rx + cyz * ry + czz * rz) / determinant
				];

				const cube = i + cubes[0] * (j + cubes[1] * k);
				vertexOf[cube] = points.length / 3;
				groups.push(agreed ? [sx, sy, sz, sx, sy, sz, -1, -1, -1] : []);
				edged.push(agreed ? undefined : [...met]);
				const at = [i, j, k];
				// An edge of the solid may pass just outside a cube that both of its faces cross, and
				// the vertex follows it there. But planes that are nearly parallel meet far away, so
				// it goes no further than half a cube.
				for (let axis = 0; axis < 3; axis++) {
					const low = min[axis] + (at[axis] - 0.5) * cell;
					points.push(Math.min(Math.max(moved[axis], low), low + 2 * cell));
				}

				for (let axis = 0; axis < 3; axis++) {
					const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
					if (corner[0] < 0 === corner[1 << axis] < 0 || at[u] === 0 || at[v] === 0) continue;
					// The four cubes around the edge, in the order that turns about the way out of
					// the solid.
					const [next, last] = corner[0] < 0 ? [step[u], step[v]] : [step[v], step[u]];
					quads.push(cube, cube - next, cube - next - last, cube - last);
				}
			}
		}
	}

	// A quad that lies across an edge of the solid is folded along one of its diagonals, the one
	// whose middle is on the surface, and that is the diagonal it is cut into triangles along.
	//
	// The surface faces the way the distance grows. That is asked of the solid and not worked
	// out from the mesh, so a part is shaded as finely as it was described however coarsely it is
	// cut. At a vertex on an edge, each triangle lies on one of the faces that meet there, and
	// takes the way the surface faces at the crossing that best agrees with the way the triangle
	// itself faces. Those are gathered into groups that agree to within the crease angle, nine
	// numbers a group: the first of them, the sum of them all, and the vertices the group becomes,
	// one for each side of a box that a triangle may take its texture coordinates from.
	const corners: number[] = [];
	/** How far from the surface the middle of the line between two vertices is. */
	const off = (a: number, b: number) =>
		Math.abs(
			solid(
				(points[a] + points[b]) / 2,
				(points[a + 1] + points[b + 1]) / 2,
				(points[a + 2] + points[b + 2]) / 2
			)
		);
	for (let quad = 0; quad < quads.length; quad += 4) {
		const of = [0, 1, 2, 3].map((each) => vertexOf[quads[quad + each]] * 3);
		const folded = of.some((at) => edged[at / 3]);
		const from = folded && off(of[0], of[2]) > off(of[1], of[3]) ? 1 : 0;
		for (const [a, b, c] of [
			[of[from], of[from + 1], of[from + 2]],
			[of[from], of[from + 2], of[(from + 3) % 4]]
		]) {
			// The way the triangle faces: out of the solid, as its quad turns.
			const [ux, uy, uz] = [0, 1, 2].map((axis) => points[b + axis] - points[a + axis]);
			const [vx, vy, vz] = [0, 1, 2].map((axis) => points[c + axis] - points[a + axis]);
			const [tx, ty, tz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
			for (const at of [a, b, c]) {
				const around = groups[at / 3];
				const faces = edged[at / 3];
				let group = 0;
				if (!faces) {
					corners.push(at / 3, group);
					continue;
				}
				let face = faces[0];
				let most = -Infinity;
				for (const each of faces) {
					const agrees = crossings[each + 3] * tx + crossings[each + 4] * ty + crossings[each + 5] * tz;
					if (agrees > most) [face, most] = [each, agrees];
				}
				const [fx, fy, fz] = [crossings[face + 3], crossings[face + 4], crossings[face + 5]];
				while (
					group < around.length &&
					around[group] * fx + around[group + 1] * fy + around[group + 2] * fz < Math.cos(CREASE)
				) {
					group += 9;
				}
				if (group === around.length) around.push(fx, fy, fz, 0, 0, 0, -1, -1, -1);
				around[group + 3] += fx;
				around[group + 4] += fy;
				around[group + 5] += fz;
				corners.push(at / 3, group);
			}
		}
	}

	const positions: number[] = [];
	const normals: number[] = [];
	const uvs: number[] = [];
	const indices: number[] = [];
	for (let triangle = 0; triangle < corners.length; triangle += 6) {
		// The side of a box that the triangle most nearly faces: 0, 1 or 2, for x, y or z. All three
		// of its corners take their texture coordinates from that side, so none is smeared across it.
		let side = 0;
		if (tile) {
			const faces = [0, 1, 2].map((axis) =>
				Math.abs(
					[0, 2, 4].reduce(
						(sum, corner) => sum + groups[corners[triangle + corner]][corners[triangle + corner + 1] + 3 + axis],
						0
					)
				)
			);
			side = faces.indexOf(Math.max(...faces));
		}
		for (let corner = triangle; corner < triangle + 6; corner += 2) {
			const [point, group] = [corners[corner], corners[corner + 1]];
			const around = groups[point];
			if (around[group + 6 + side] < 0) {
				around[group + 6 + side] = positions.length / 3;
				const place = [points[point * 3], points[point * 3 + 1], points[point * 3 + 2]];
				const length = Math.hypot(around[group + 3], around[group + 4], around[group + 5]) || 1;
				positions.push(...place);
				normals.push(around[group + 3] / length, around[group + 4] / length, around[group + 5] / length);
				uvs.push(...(tile ? place.filter((_, axis) => axis !== side).map((metres) => metres / tile) : [0, 0]));
			}
			indices.push(around[group + 6 + side]);
		}
	}
	return { positions, normals, uvs, indices };
}
