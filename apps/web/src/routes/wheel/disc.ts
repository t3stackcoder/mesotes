import type { Scene } from '@babylonjs/core/scene.js';
import { drilled, lattice, meshFrom, type ProfilePoint } from '@mesotes/webgpu/geometry';
import { material } from '@mesotes/webgpu/materials';
import { dataTexture, grain, normalsFromHeights } from '@mesotes/webgpu/textures';
import { FLANGE, HUB_BACK, PEG_COLLAR, PEGS, PILOT } from './axle.ts';
import { along, around, capScrew, finishFor, lengthOf, piece, stamped, TURN, washer, type Build } from './parts.ts';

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
/** A plate is cut into this many cells around the axle, and this many out from it (see `drilledPlate`). */
const [SECTORS, RINGS] = [90, 6];
/** A hole through a plate, and through the bell's brim over it: its radius. */
const HOLE = 0.0028;
/**
 * At the ring's inner edge, which is as it was cast, the corner of a plate's rubbed face is
 * broken by this much, and the corner of the face that looks into the disc is this round.
 */
const [BREAK, ROUND] = [0.0005, 0.0015];

/**
 * One friction plate of the brake disc: a ring drilled through, with a wall inside every hole.
 * `outside` is where the face that a pad rubs lies along the axle, and `inside` the face that
 * looks into the disc. The ring is cut into cells, and every third cell along a diagonal has a
 * hole at its centre, so the holes lie in rows that sweep back from the hub. A hole is
 * countersunk where it breaks the rubbed face, as a drilled disc's are, to keep it from
 * cracking there. Cells share the vertices on their edges, so the plate has no seams. The ring's
 * inner edge is not built here (see `createDisc`).
 */
function drilledPlate(name: string, scene: Scene, outside: number, inside: number) {
	const [SINK, HOLE_SIDES] = [0.0009, 16];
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
	// Two lattice steps to a cell: its corners, the middles of its edges, and its centre. A face
	// begins `inset` out from the ring's inner edge, whose corners are not sharp.
	const latticePoint = (column: number, row: number, inset = 0) => {
		const angle = (column / (2 * SECTORS)) * TURN;
		const radius = RING_INNER + (row === 0 ? inset : (row / (2 * RINGS)) * (RING_OUTER - RING_INNER));
		return [Math.cos(angle), Math.sin(angle), radius];
	};
	/** A point `size` from the middle of the hole at the centre of a cell, and the direction from the middle to it. */
	const rim = (sector: number, ring: number, side: number, size: number) => {
		const [cos, sin, radius] = latticePoint(2 * sector + 1, 2 * ring + 1);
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

	for (const [along, open, mouth, inset] of [
		[outside, 1, HOLE + SINK, BREAK],
		[inside, CAVITY, HOLE, ROUND]
	]) {
		const facing = along === outside ? outward : -outward;
		const face = positions.length / 3;
		for (let column = 0; column <= 2 * SECTORS; column++) {
			for (let row = 0; row <= 2 * RINGS; row++) {
				const [cos, sin, radius] = latticePoint(column, row, inset);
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
	// The ring's outer edge.
	const edge = (along: number) =>
		Array.from({ length: 2 * SECTORS + 1 }, (_, column) => {
			const [cos, sin, radius] = latticePoint(column, 2 * RINGS);
			return [radius * cos, radius * sin, along, cos, sin, 0];
		});
	wall(edge(outside), edge(inside), [1, 1]);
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
	// The vanes between the plates, and the ring's inner edge, are as they were cast: dark and
	// rough, in the grain of the mould's sand. `TILE` is one repeat of the grain.
	const TILE = 0.03;
	const cast = material(scene, 'disc core', {
		colour: [0.05, 0.05, 0.055],
		metallic: 0,
		roughness: 0.85,
		normal: grain(scene, 128, 1.2)
	});
	/** A quarter of a turn, in this many steps, from 0 to 1: how far along a round corner a step is, and how far it has turned in. */
	const STEPS = 4;
	const quarter = Array.from({ length: STEPS + 1 }, (_, step) => {
		const angle = (step / STEPS) * (Math.PI / 2);
		return [1 - Math.cos(angle), 1 - Math.sin(angle)];
	});
	/** How far along a profile each of its points is, in repeats of the grain. */
	const grained = (profile: ProfilePoint[]) => profile.map((_, point) => lengthOf(profile.slice(0, point + 1)) / TILE);

	// The inner edge of each plate, which looks in at the axle: from the face that a pad rubs,
	// where its corner is broken, to the face that looks into the disc, where its corner is round.
	// It is divided around the axle as the plate is, so that the two meet point for point.
	const innerEdges = [
		[FACES[1], FACES[0]],
		[FACES[2], FACES[3]]
	].map(([inside, outside], plate) => {
		const outward = Math.sign(outside - inside);
		const profile: ProfilePoint[] = [
			...quarter.map(([along, turned]): ProfilePoint => [RING_INNER + ROUND * turned, inside + outward * ROUND * along]),
			[RING_INNER, outside - outward * BREAK],
			[RING_INNER + BREAK, outside]
		];
		// A lattice looks in at the axle where its columns run forward along it.
		if (outward > 0) profile.reverse();
		const [down, repeats] = [grained(profile), Math.round((RING_INNER * TURN) / TILE)];
		const edge = lattice(
			`disc inner edge ${plate + 1}`,
			scene,
			2 * SECTORS,
			profile.length,
			(row, column) => {
				const [radius, z] = profile[column];
				const angle = (row / (2 * SECTORS)) * TURN;
				return {
					position: [radius * Math.cos(angle), radius * Math.sin(angle), z],
					uv: [(row / (2 * SECTORS)) * repeats, down[column]]
				};
			},
			true
		);
		edge.material = cast;
		return edge;
	});

	// A vane runs out from the axle between the plates, from `VANE[0]` to `VANE[1]`, and is
	// `THICK` to each side of the line down its middle. Its ends are round, and it runs into each
	// plate in a fillet, as the walls of a casting do.
	const [VANE, THICK, FILLET, END] = [[0.1285, 0.203], 0.0025, 0.0015, 8];
	/** A point of a vane's outline, seen along the axle, `reach` from the line down its middle: round its far end, and then its near one. */
	const outline = (row: number, reach: number) => {
		const far = Math.floor(row / (END + 1)) % 2 === 0;
		const angle = ((row % (END + 1)) / END + (far ? -0.5 : 0.5)) * Math.PI;
		return [(far ? VANE[1] - THICK : VANE[0] + THICK) + reach * Math.cos(angle), reach * Math.sin(angle)];
	};
	const OUTLINE = 2 * (END + 1);
	/** How far round the outline each of its points is, in repeats of the grain. */
	const girth = [0];
	for (let row = 1; row <= OUTLINE; row++) {
		const [[x, y], [beforeX, beforeY]] = [outline(row, THICK), outline(row - 1, THICK)];
		girth.push(girth[row - 1] + Math.hypot(x - beforeX, y - beforeY) / TILE);
	}
	/** From one plate to the other: how far the vane reaches from its middle, and where along the axle. */
	const foot = quarter.map(([along, turned]): ProfilePoint => [THICK + FILLET * turned, FACES[1] + FILLET * along]);
	const section = [...foot, ...foot.map(([reach, along]): ProfilePoint => [reach, FACES[1] + FACES[2] - along]).reverse()];
	const up = grained(section);
	const vane = lattice(
		'vane',
		scene,
		OUTLINE,
		section.length,
		(row, column) => {
			const [reach, z] = section[column];
			return { position: [...outline(row, reach), z] as [number, number, number], uv: [girth[row], up[column]] };
		},
		true
	);
	vane.material = cast;

	// The bell is a hat. Its crown sits on the axle's pilot, over the five pegs, and the wheel's
	// hub clamps it to the axle's flange. The ring is screwed to its brim, by ten screws that go
	// through the brim into every third hole of the ring's inmost row.
	const BRIM = [0.121, 0.14];
	const BRIM_FACE = 0.0075;
	const [SCREWS, FIRST_SCREW] = [RING_INNER + (RING_OUTER - RING_INNER) / (2 * RINGS), TURN / (2 * SECTORS)];
	const [CROWN, BACK] = [HUB_BACK, FLANGE[0]];
	// Where the back's two rows of holes part.
	const PARTING = 0.1;
	const bellProfile: ProfilePoint[] = [
		[PILOT, CROWN],
		[0.113, CROWN],
		[BRIM[0], BRIM_FACE],
		[BRIM[1] - 0.001, BRIM_FACE],
		[BRIM[1], BRIM_FACE + 0.001],
		[BRIM[1], BACK],
		[PARTING, BACK],
		[PILOT, BACK],
		[PILOT, CROWN]
	];
	// A peg's hole is countersunk at the back for the peg's collar, and a screw's is plain.
	const [PEG_HOLE, PEG_SINK] = [PEGS.radius + 0.0002, PEG_COLLAR[1]];
	const pegHoles = { count: PEGS.count, first: PEGS.first, radius: PEG_HOLE };
	const screwHoles = { count: 10, first: FIRST_SCREW, radius: HOLE };
	const bell = drilled(
		'bell',
		scene,
		bellProfile,
		{
			0: { ...pegHoles, at: PEGS.out - PILOT, depth: BACK - CROWN - PEG_SINK, sink: 0.0004 },
			2: { ...screwHoles, at: SCREWS - BRIM[0], depth: BACK - BRIM_FACE, sink: 0.0003 },
			5: { ...screwHoles, at: BRIM[1] - SCREWS, depth: 0 },
			6: { ...pegHoles, at: PARTING - PEGS.out, depth: 0, sink: PEG_SINK }
		},
		quality.segments
	);
	bell.material = finishFor(build, 'anodised', lengthOf(bellProfile), true);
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
	const seat = washer('bell washer', scene, 0.0058, WASHER, 0.0027);
	seat.material = finish.stainless;
	// A screw's plain grip is as long as the washer and the brim, and its thread goes on into the ring.
	const screw = capScrew('bell screw', scene, 0.0046, 0.0052, {
		radius: 0.0025,
		length: WASHER + BACK - BRIM_FACE + 0.008,
		pitch: 0.0008,
		grip: WASHER + BACK - BRIM_FACE - 0.0005
	});
	screw.material = finish.titanium;
	const [seats, screws] = [seat, screw].map((part) => {
		// Both are built standing on a face that looks along the axle, and the brim looks the other way.
		part.rotation.x = Math.PI;
		part.position.set(SCREWS, 0, BRIM_FACE - (part === screw ? WASHER : 0));
		part.bakeCurrentTransformIntoVertices();
		return around(part, 10, FIRST_SCREW);
	});
	return {
		disc: [piece([...plates, ...innerEdges, ...around(vane, 48)])],
		// The screws come out of the front of the brim, and their washers after them.
		bell: [
			piece([bell, bellMark]),
			piece(screws, along(-0.06), [0.34, 0.55]),
			piece(seats, along(-0.025), [0.405, 0.58])
		]
	};
}
