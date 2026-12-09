import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { meshFrom, revolve, type ProfilePoint } from '#lib/webgpu/geometry.ts';
import { material } from '#lib/webgpu/materials.ts';
import { dataTexture, normalsFromHeights } from '#lib/webgpu/textures.ts';
import { around, capScrew, finishFor, lengthOf, stamped, TURN, washer, type Build } from './parts.ts';

/*
 * The brake disc: a drilled iron ring, screwed to the aluminium bell that carries it on the hub.
 */

/** The disc's friction ring, from its inner edge to its outer. */
const [RING_INNER, RING_OUTER] = [0.125, 0.205];
/** The band of the ring that a pad's lining rubs. */
export const PAD = [0.131, 0.203];
/** Where the faces of the disc's two plates lie along the axle, front to back. */
export const FACES = [0.012, 0.023, 0.037, 0.048];
/** The middle of the disc along the axle. */
export const MIDDLE = (FACES[0] + FACES[3]) / 2;
/** A face's texture goes once around the axle, and out from it this many times a metre. */
const FACE_REPEATS = 8;

/**
 * One friction plate of the brake disc: a ring drilled through, with a wall inside every hole.
 * `outside` is where the face that a pad rubs lies along the axle, and `inside` the face that
 * looks into the disc. The ring is cut into cells, and every third cell along a diagonal has a
 * hole at its centre, so the holes lie in rows that sweep back from the hub. A hole is
 * countersunk where it breaks the rubbed face, as a drilled disc's are, to keep it from
 * cracking there. Cells share the vertices on their edges, so the plate has no seams.
 */
function drilledPlate(name: string, scene: Scene, outside: number, inside: number) {
	const [SECTORS, RINGS, HOLE, SINK, HOLE_SIDES] = [90, 6, 0.0028, 0.0009, 16];
	/** How much light reaches the face inside the disc, and the wall of a hole twice as deep as it is wide. */
	const [CAVITY, BORE] = [0.3, 0.12];
	/** The way out of the plate through the rubbed face. */
	const outward = Math.sign(outside - inside);
	const positions: number[] = [];
	const normals: number[] = [];
	const tangents: number[] = [];
	const uvs: number[] = [];
	const openness: number[] = [];
	const indices: number[] = [];
	const vertex = (position: number[], normal: number[], open: number) => {
		const radius = Math.hypot(position[0], position[1]);
		positions.push(...position);
		normals.push(...normal);
		// The texture goes around the axle.
		tangents.push(-position[1] / radius, position[0] / radius, 0, 1);
		uvs.push(Math.atan2(position[1], position[0]) / TURN + 0.5, radius * FACE_REPEATS);
		openness.push(open);
		return positions.length / 3 - 1;
	};
	// Two lattice steps to a cell: its corners, the middles of its edges, and its centre.
	const lattice = (column: number, row: number) => {
		const angle = (column / (2 * SECTORS)) * TURN;
		const radius = RING_INNER + (row / (2 * RINGS)) * (RING_OUTER - RING_INNER);
		return [Math.cos(angle), Math.sin(angle), radius];
	};
	/** A point `size` from the middle of the hole at the centre of a cell, and the direction from the middle to it. */
	const rim = (sector: number, ring: number, side: number, size: number) => {
		const [cos, sin, radius] = lattice(2 * sector + 1, 2 * ring + 1);
		const [x, y] = [Math.cos((side / HOLE_SIDES) * TURN), Math.sin((side / HOLE_SIDES) * TURN)];
		const out = [y * cos - x * sin, y * sin + x * cos];
		return [radius * cos + size * out[0], radius * sin + size * out[1], ...out];
	};
	const holes: [number, number][] = [];
	/** The eight lattice points around a cell's centre, in order about it. */
	const EDGE = [
		[2, 1],
		[2, 2],
		[1, 2],
		[0, 2],
		[0, 1],
		[0, 0],
		[1, 0],
		[2, 0]
	];

	for (const [along, open, mouth] of [
		[outside, 1, HOLE + SINK],
		[inside, CAVITY, HOLE]
	]) {
		const facing = along === outside ? outward : -outward;
		const face = positions.length / 3;
		for (let column = 0; column <= 2 * SECTORS; column++) {
			for (let row = 0; row <= 2 * RINGS; row++) {
				const [cos, sin, radius] = lattice(column, row);
				vertex([radius * cos, radius * sin, along], [0, 0, facing], open);
			}
		}
		const point = (column: number, row: number) => face + column * (2 * RINGS + 1) + row;

		for (let sector = 0; sector < SECTORS; sector++) {
			for (let ring = 0; ring < RINGS; ring++) {
				const edge = EDGE.map(([c, r]) => point(2 * sector + c, 2 * ring + r));
				if ((sector + ring) % 3 !== 0) {
					const centre = point(2 * sector + 1, 2 * ring + 1);
					edge.forEach((corner, k) => indices.push(centre, corner, edge[(k + 1) % 8]));
					continue;
				}
				// The hole's rim on this face, joined to the cell's edge by a fan from each edge point.
				if (along === outside) holes.push([sector, ring]);
				const points = Array.from({ length: HOLE_SIDES }, (_, side) => {
					const [x, y] = rim(sector, ring, side, mouth);
					return vertex([x, y, along], [0, 0, facing], open);
				});
				edge.forEach((corner, k) => {
					for (const side of [2 * k - 1, 2 * k]) {
						indices.push(
							corner,
							points[(side + HOLE_SIDES) % HOLE_SIDES],
							points[(side + 1) % HOLE_SIDES]
						);
					}
					indices.push(corner, points[(2 * k + 1) % HOLE_SIDES], edge[(k + 1) % 8]);
				});
			}
		}
	}

	// A wall is a band between two rings of as many points. A point is where it is, and then the
	// way the wall faces there.
	const wall = (near: number[][], far: number[][], open: number[]) => {
		const first = positions.length / 3;
		near.forEach((point, side) => {
			vertex(point.slice(0, 3), point.slice(3), open[0]);
			vertex(far[side].slice(0, 3), far[side].slice(3), open[1]);
		});
		for (let side = 0; side < near.length - 1; side++) {
			const at = first + side * 2;
			indices.push(at, at + 2, at + 3, at, at + 3, at + 1);
		}
	};
	for (const [row, away] of [
		[0, -1],
		[2 * RINGS, 1]
	]) {
		const edge = (along: number) =>
			Array.from({ length: 2 * SECTORS + 1 }, (_, column) => {
				const [cos, sin, radius] = lattice(column, row);
				return [radius * cos, radius * sin, along, away * cos, away * sin, 0];
			});
		wall(edge(outside), edge(inside), [1, 1]);
	}
	// The countersink is a cone from the face down to the bore, which runs on to the other face.
	const throat = outside - outward * SINK;
	for (const [sector, ring] of holes) {
		const round = (size: number, along: number, lean: number) =>
			Array.from({ length: HOLE_SIDES + 1 }, (_, side) => {
				const [x, y, outX, outY] = rim(sector, ring, side, size);
				const flat = Math.sqrt(1 - lean * lean);
				return [x, y, along, -outX * flat, -outY * flat, outward * lean];
			});
		wall(round(HOLE + SINK, outside, Math.SQRT1_2), round(HOLE, throat, Math.SQRT1_2), [1, 0.5]);
		wall(round(HOLE, throat, 0), round(HOLE, inside, 0), [BORE, BORE]);
	}

	return meshFrom(name, scene, positions, normals, uvs, indices, tangents, openness);
}

/** The disc and its bell, about the axle. */
export function createDisc(build: Build) {
	const { scene, quality, finish } = build;
	// The pads keep the faces bright, and score them in fine rings, each a little higher or lower
	// than the next.
	const [ROWS, AROUND] = [512, 4];
	const rings = new Float32Array(ROWS * AROUND);
	for (let row = 0; row < ROWS; row++) rings.fill(Math.random(), row * AROUND, (row + 1) * AROUND);
	const scored = dataTexture(scene, normalsFromHeights(rings, AROUND, ROWS, 0.5), AROUND, ROWS);
	// The pads sweep a band of each face, a little short of its edges, and the iron outside the
	// band is as dull as it was cast: darker, and rougher. Each scored ring is a little lighter or
	// darker than the next. A row of a picture is a row of the scoring, and the first row is where
	// the face begins.
	const [CAST, RUBBED] = [0.7, 0.45];
	const tones = new Uint8Array(ROWS * AROUND * 4).fill(255);
	const rough = new Uint8Array(ROWS * AROUND * 4).fill(255);
	for (let row = 0; row < ROWS; row++) {
		const radius = RING_INNER + (row + 0.5) / ROWS / FACE_REPEATS;
		const swept = radius > PAD[0] && radius < PAD[1];
		const tone = swept ? 215 + 40 * rings[row * AROUND] : 120;
		for (let texel = row * AROUND; texel < (row + 1) * AROUND; texel++) {
			tones.fill(tone, texel * 4, texel * 4 + 3);
			if (swept) rough[texel * 4 + 1] = (255 * RUBBED) / CAST;
		}
	}
	const face = material(scene, 'disc face', {
		colour: [0.34, 0.34, 0.35],
		picture: dataTexture(scene, tones, AROUND, ROWS, true),
		metallic: 1,
		roughness: CAST,
		finish: dataTexture(scene, rough, AROUND, ROWS),
		normal: scored,
		brushed: 0.6,
		openness: true
	});

	const plates = [
		drilledPlate('disc front', scene, FACES[0], FACES[1]),
		drilledPlate('disc back', scene, FACES[3], FACES[2])
	];
	for (const plate of plates) plate.material = face;
	// The vanes between the plates are as they were cast: dark and rough.
	const vane = CreateBox('vane', { width: 0.076, height: 0.005, depth: 0.014 }, scene);
	vane.position.set(0.165, 0, 0.03);
	vane.bakeCurrentTransformIntoVertices();
	vane.material = material(scene, 'disc core', { colour: [0.05, 0.05, 0.055], metallic: 0, roughness: 0.85 });

	// The bell is a hat: its crown bolts to the hub, and the ring is screwed to its brim.
	const BRIM = [0.121, 0.14];
	const [BRIM_FACE, SCREWS] = [0.0075, 0.1315];
	const CROWN = 0.004;
	const bellProfile: ProfilePoint[] = [
		[0.07, CROWN],
		[0.113, CROWN],
		[BRIM[0], BRIM_FACE],
		[BRIM[1] - 0.001, BRIM_FACE],
		[BRIM[1], BRIM_FACE + 0.001],
		[BRIM[1], 0.012],
		[0.07, 0.012],
		[0.07, CROWN]
	];
	const bell = revolve('bell', scene, bellProfile, { segments: quality.segments });
	bell.material = finishFor(build, 'anodised', lengthOf(bellProfile));
	// What the disc is, and how thin it may wear, is etched around the crown by a laser, which
	// leaves black anodising pale. The mark is built looking up the axle, and the crown looks down it.
	const bellMark = stamped(build, 'bell mark', 'anodised', 'MESOTES   ·   410 x 36   ·   MIN TH 34.0 mm', [0.1065, 0.0945], -CROWN, {
		times: 3,
		height: 0.0042,
		tone: 9
	});
	bellMark.rotation.x = Math.PI;
	// Ten titanium screws through the brim, each on a steel washer.
	const WASHER = 0.001;
	const seat = washer('bell washer', scene, 0.0058, WASHER);
	seat.material = finish.stainless;
	const screw = capScrew('bell screw', scene, 0.0046, 0.0052);
	screw.material = finish.titanium;
	const screwed = [seat, screw].flatMap((part) => {
		// Both are built standing on a face that looks along the axle, and the brim looks the other way.
		part.rotation.x = Math.PI;
		part.position.set(SCREWS, 0, BRIM_FACE - (part === screw ? WASHER : 0));
		part.bakeCurrentTransformIntoVertices();
		return around(part, 10);
	});
	return [...plates, ...around(vane, 48), bell, bellMark, ...screwed];
}
