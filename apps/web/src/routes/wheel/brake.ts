import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { meshFrom, revolve, spline, sweep } from '#lib/webgpu/geometry.ts';
import { createSheet, letter, texelsOf } from '#lib/webgpu/lettering.ts';
import { material } from '#lib/webgpu/materials.ts';
import { chamfer, cut, fromAxis, join, meet, sculpt, slab, type Solid } from '#lib/webgpu/sculpt.ts';
import { dataTexture, grain, normalsFromHeights } from '#lib/webgpu/textures.ts';
import { around, LETTERS, stud, TURN, type Build } from './parts.ts';

/*
 * The brake: a drilled iron disc on an aluminium bell, which turns with the wheel, and what
 * doesn't: a six-piston caliper over the disc's edge, and the upright it is bolted to.
 */

/** The disc's friction ring, from its inner edge to its outer. */
const [RING_INNER, RING_OUTER] = [0.125, 0.205];
/** Where the faces of the disc's two plates lie along the axle, front to back. */
const FACES = [0.012, 0.023, 0.037, 0.048];

/**
 * One friction plate of the brake disc: a ring drilled through, with a wall inside every hole.
 * `outside` is where the face that a pad rubs lies along the axle, and `inside` the face that
 * looks into the disc. The ring is cut into cells, and every third cell along a diagonal has a
 * hole at its centre, so the holes lie in rows that sweep back from the hub. Cells share the
 * vertices on their edges, so the plate has no seams.
 */
function drilledPlate(name: string, scene: Scene, outside: number, inside: number) {
	const [SECTORS, RINGS, HOLE, HOLE_SIDES] = [90, 6, 0.0028, 16];
	/** How much light reaches the face inside the disc, and the wall of a hole twice as deep as it is wide. */
	const [CAVITY, BORE] = [0.3, 0.12];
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
		uvs.push(Math.atan2(position[1], position[0]) / TURN + 0.5, radius * 8);
		openness.push(open);
		return positions.length / 3 - 1;
	};
	// Two lattice steps to a cell: its corners, the middles of its edges, and its centre.
	const lattice = (column: number, row: number) => {
		const angle = (column / (2 * SECTORS)) * TURN;
		const radius = RING_INNER + (row / (2 * RINGS)) * (RING_OUTER - RING_INNER);
		return [Math.cos(angle), Math.sin(angle), radius];
	};
	/** A point on the rim of the hole at the centre of a cell, and the direction from the centre to it. */
	const rim = (sector: number, ring: number, side: number) => {
		const [cos, sin, radius] = lattice(2 * sector + 1, 2 * ring + 1);
		const [x, y] = [Math.cos((side / HOLE_SIDES) * TURN), Math.sin((side / HOLE_SIDES) * TURN)];
		const out = [y * cos - x * sin, y * sin + x * cos];
		return [radius * cos + HOLE * out[0], radius * sin + HOLE * out[1], ...out];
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

	for (const [along, open] of [
		[outside, 1],
		[inside, CAVITY]
	]) {
		const facing = Math.sign(along - (outside + inside) / 2);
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
					const [x, y] = rim(sector, ring, side);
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

	// A wall is a band between the two faces. Each of its points comes with the way it faces.
	const wall = (ring: number[][], open: number) => {
		const first = positions.length / 3;
		for (const [x, y, nx, ny] of ring) {
			vertex([x, y, outside], [nx, ny, 0], open);
			vertex([x, y, inside], [nx, ny, 0], open);
		}
		for (let side = 0; side < ring.length - 1; side++) {
			const at = first + side * 2;
			indices.push(at, at + 2, at + 3, at, at + 3, at + 1);
		}
	};
	for (const [row, outward] of [
		[0, -1],
		[2 * RINGS, 1]
	]) {
		wall(
			Array.from({ length: 2 * SECTORS + 1 }, (_, column) => {
				const [cos, sin, radius] = lattice(column, row);
				return [radius * cos, radius * sin, outward * cos, outward * sin];
			}),
			1
		);
	}
	for (const [sector, ring] of holes) {
		wall(
			Array.from({ length: HOLE_SIDES + 1 }, (_, side) => {
				const [x, y, outX, outY] = rim(sector, ring, side);
				return [x, y, -outX, -outY];
			}),
			BORE
		);
	}

	return meshFrom(name, scene, positions, normals, uvs, indices, tangents, openness);
}

/** The disc and its bell, about the axle. */
function createDisc({ scene, quality }: Build, anodised: Mesh['material'], steel: Mesh['material']) {
	// The pads keep the faces bright, and score them in fine rings, each a little higher or lower
	// than the next.
	const [ROWS, AROUND] = [512, 4];
	const rings = new Float32Array(ROWS * AROUND);
	for (let row = 0; row < ROWS; row++) rings.fill(Math.random(), row * AROUND, (row + 1) * AROUND);
	const scored = dataTexture(scene, normalsFromHeights(rings, AROUND, ROWS, 0.5), AROUND, ROWS);
	const face = material(scene, 'disc face', {
		colour: [0.34, 0.34, 0.35],
		metallic: 1,
		roughness: 0.45,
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

	const bell = revolve(
		'bell',
		scene,
		[
			[0.07, 0.004],
			[0.118, 0.004],
			[0.14, 0.0085],
			[0.14, 0.012],
			[0.07, 0.012],
			[0.07, 0.004]
		],
		{ segments: quality.segments }
	);
	bell.material = anodised;
	// The ring floats on the bell on ten bobbins, each hollow at its middle.
	const bobbin = revolve(
		'bobbin',
		scene,
		[
			[0, 0.0052],
			[0.0028, 0.0052],
			[0.0034, 0.0038],
			[0.0056, 0.0034],
			[0.0065, 0.0044],
			[0.0065, 0.009]
		],
		{ segments: 24 }
	);
	bobbin.position.x = 0.132;
	bobbin.bakeCurrentTransformIntoVertices();
	bobbin.material = steel;
	return [...plates, ...around(vane, 48), bell, ...around(bobbin, 10)];
}

/*
 * The caliper is built standing at the top of the disc: x runs along it, y out from the axle
 * through its middle, and z along the axle. It is turned to its place as a whole.
 */

/** The turn that takes the caliper to its place: a little below the level of the axle, behind it. */
const PLACE = -0.17 - Math.PI / 2;
/** The two lugs that hold the caliper on: how far along it each is from its middle, and how far out. */
const [LUG_ALONG, LUG_OUT] = [0.072, 0.116];
/** Where the back of a lug lies along the axle, and the back of the upright's ear that is bolted to it. */
const [LUG_BACK, EAR_BACK] = [0.093, 0.108];

/** The middle of the disc along the axle, which the caliper's two halves stand either side of. */
const MIDDLE = (FACES[0] + FACES[3]) / 2;
/** A half of the caliper, from its back, which the pad is pushed out of, to its face: how far each is from the middle of the disc. */
const [HALF_BACK, HALF_FACE] = [0.035, 0.064];
/** The caliper's body, from the inside of its arc to the outside, and the angle it spans either side of its middle. */
const [BODY_INNER, BODY_OUTER, BODY_SPAN] = [0.153, 0.224, 0.53];
/** The chamfers milled on the body, and the step in its face, are this big: more than a cube of the coarsest it is cut from. */
const STEP = 0.0045;
/** The bridge over the disc's edge is the body from here out. */
const BRIDGE = 0.209;
/** The three pistons of a half: how far from the axle they are, the angle between one and the next, and the size of the housing cast around each. */
const [PISTON_OUT, PISTON_PITCH, HOUSING] = [0.17, 0.36, 0.0265];
/** The two windows in the bridge that the pads are fitted through: how far along the caliper from its middle each is, and half its length. */
const [WINDOW, WINDOW_HALF] = [0.045, 0.029];
/** The two pins across the windows that hold the pads in: how far along the caliper, and how far out. */
const [PIN_ALONG, PIN_OUT] = [0.056, 0.2135];

/** Where the ends of the body and the pistons beside the middle one lie: how far along the caliper, and how far out, for a point 1 from the axle and for the piston. */
const END = [Math.sin(BODY_SPAN), Math.cos(BODY_SPAN)];
const SIDE_PISTON = [PISTON_OUT * Math.sin(PISTON_PITCH), PISTON_OUT * Math.cos(PISTON_PITCH)];

/**
 * The caliper's body, cast in one piece and then machined: a half each side of the disc, lobed
 * along its inner edge where it is cast around its three pistons, and a bridge over the disc's
 * edge with two windows that the pads show through.
 */
const body: Solid = (x, y, z) => {
	const radius = fromAxis(x, y);
	const across = Math.abs(x);
	const out = Math.abs(z - MIDDLE);
	// From the side it is a length of a ring, with its ends cut along lines through the axle and
	// its outer corners cut off. The housings hang below the ring's inner edge.
	const ends = across * END[1] - y * END[0];
	const housings = Math.min(
		fromAxis(x, y - PISTON_OUT) - HOUSING,
		fromAxis(across - SIDE_PISTON[0], y - SIDE_PISTON[1]) - HOUSING
	);
	const outline = meet(
		chamfer(radius - BODY_OUTER, ends, 0.014),
		join(BODY_INNER - radius, housings, 0.007),
		0.004
	);
	// Each face is milled flat where the name goes, and stands a little lower around the pistons.
	// A chamfer is milled around all of it.
	const face = HALF_FACE - STEP + Math.min(Math.max(radius - 0.181, 0), STEP);
	const block = chamfer(outline, out - face, STEP);
	// The disc and the pads run in a slot between the halves, under the bridge, and the pads are
	// reached through the windows in it.
	const opening = Math.max(
		out - HALF_BACK,
		Math.min(radius - BRIDGE, slab(across - WINDOW, WINDOW_HALF))
	);
	const whole = cut(block, opening, 0);
	// The inner half carries the two lugs that bolt the caliper to the car.
	const lugs = meet(
		meet(slab(across - LUG_ALONG, 0.017), slab(y - 0.121, 0.027), 0.006),
		slab(z - (LUG_BACK - 0.0135), 0.0135),
		0
	);
	return join(whole, lugs, 0.006);
};

/** A part of a ring, square in section: a brake pad, or the plate behind it. */
const arcBlock = (
	name: string,
	{ scene, quality }: Build,
	[inner, outer]: number[],
	[near, far]: number[],
	span: number
) =>
	revolve(
		name,
		scene,
		[
			[inner, near],
			[outer, near],
			[outer, far],
			[inner, far],
			[inner, near]
		],
		{ segments: quality.segments, turn: span / TURN, from: Math.PI / 2 - span / 2 }
	);

/** The caliper, standing at the top of the disc. */
function createCaliper(build: Build, steel: Mesh['material']) {
	const { scene, quality } = build;

	const PAINT = Color3.FromInts(152, 14, 20);
	const paint = { metallic: 0, roughness: 0.45, clearCoat: 0.08 };
	const cast = sculpt(
		'caliper body',
		scene,
		body,
		[-0.118, 0.088, -0.046],
		[0.118, 0.234, 0.106],
		quality.sculptCell
	);
	cast.material = material(scene, 'caliper paint', {
		colour: PAINT.toLinearSpace(true).asArray(),
		...paint
	});

	// The maker's name is printed on a band of the same paint that lies on the outer face and
	// follows its arc, so that the letters have a sheet to themselves and are sharp. The sheet is
	// the band unrolled: a line written straight across it comes out along the arc. The band stops
	// short of the heads of the pins.
	const [NAME_INNER, NAME_OUTER, NAME_SPAN] = [0.189, 0.211, 0.46];
	const sheet = createSheet(
		quality.textureSize,
		quality.textureSize / 4,
		(v) => NAME_SPAN * (NAME_OUTER + v * (NAME_INNER - NAME_OUTER)),
		NAME_OUTER - NAME_INNER
	);
	sheet.context.fillStyle = PAINT.toHexString();
	sheet.context.fillRect(0, 0, sheet.width, sheet.height);
	sheet.context.fillStyle = 'rgb(204 204 200)';
	letter(sheet, 'MESOTES', {
		at: [0.5, 0.5],
		height: 0.0125,
		family: LETTERS,
		weight: 900,
		spacing: 0.14,
		lean: 0.16
	});
	// The band is a ladder laid along the arc. Its rungs are close, so that the letters bend and
	// do not kink.
	const RUNGS = 32;
	const [positions, normals, uvs, indices]: number[][] = [[], [], [], []];
	for (let rung = 0; rung <= RUNGS; rung++) {
		const u = rung / RUNGS;
		const angle = (u - 0.5) * NAME_SPAN;
		for (const [radius, v] of [
			[NAME_OUTER, 0],
			[NAME_INNER, 1]
		]) {
			positions.push(radius * Math.sin(angle), radius * Math.cos(angle), MIDDLE - HALF_FACE - 0.0002);
			normals.push(0, 0, -1);
			uvs.push(u, v);
		}
		const at = rung * 2;
		if (rung < RUNGS) indices.push(at, at + 2, at + 3, at, at + 3, at + 1);
	}
	const name = meshFrom('caliper name', scene, positions, normals, uvs, indices);
	name.material = material(scene, 'caliper name', {
		colour: [1, 1, 1],
		picture: dataTexture(scene, texelsOf(sheet), sheet.width, sheet.height, true),
		...paint
	});

	// The pads: friction material on a steel plate, one each side of the disc.
	const SPAN = 0.98;
	const friction = material(scene, 'friction', {
		colour: [0.035, 0.033, 0.03],
		metallic: 0,
		roughness: 0.9,
		normal: grain(scene, 128, 1.5)
	});
	const plate = material(scene, 'pad plate', { colour: [0.05, 0.05, 0.052], metallic: 1, roughness: 0.5 });
	// Each is given from the caliper to the disc, which it clears by half a millimetre.
	const pads = [
		[FACES[0] - 0.017, FACES[0] - 0.012, FACES[0] - 0.0005],
		[FACES[3] + 0.017, FACES[3] + 0.012, FACES[3] + 0.0005]
	].flatMap(([end, back, face], side) => {
		const between = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)];
		const lining = arcBlock(`pad ${side + 1}`, build, [0.131, 0.203], between(back, face), SPAN);
		lining.material = friction;
		const backing = arcBlock(`pad plate ${side + 1}`, build, [0.129, 0.205], between(end, back), SPAN + 0.03);
		backing.material = plate;
		return [lining, backing];
	});

	// A pin across each window holds the pads in, with a domed head at the front and the back.
	// Under it a sprung steel cross bears on the pads, to keep them from rattling.
	const pinned = [-1, 1].flatMap((side, index) => {
		// The way out from the axle where the pin is.
		const lean = Math.asin((side * PIN_ALONG) / PIN_OUT);
		const [outAlong, outOut] = [Math.sin(lean), Math.cos(lean)];

		const pin = stud(`pad pin ${index + 1}`, scene, 0, MIDDLE, [0.005, 2 * HALF_FACE]);
		const head = revolve(
			`pad pin head ${index + 1}`,
			scene,
			[
				[0, -0.0017],
				[0.0019, -0.0015],
				[0.0032, -0.0007],
				[0.0037, 0],
				[0.0037, 0.001]
			],
			{ segments: 20 }
		);
		head.position.z = MIDDLE - HALF_FACE;
		const tail = head.createInstance(`pad pin end ${index + 1}`);
		tail.rotation.x = Math.PI;
		tail.position.z = MIDDLE + HALF_FACE;
		for (const part of [pin, head, tail]) {
			part.position.x = PIN_OUT * outAlong;
			part.position.y = PIN_OUT * outOut;
		}

		const strip = CreateBox(
			`pad spring ${index + 1}`,
			{ width: 0.014, height: 0.0008, depth: 2 * HALF_BACK - 0.004 },
			scene
		);
		const bar = CreateBox(
			`pad spring bar ${index + 1}`,
			{ width: 2 * WINDOW_HALF - 0.004, height: 0.0008, depth: 0.009 },
			scene
		);
		const UNDER = PIN_OUT - 0.0038;
		for (const part of [strip, bar]) {
			part.rotation.z = -lean;
			part.position.set(UNDER * outAlong, UNDER * outOut, MIDDLE);
		}
		// The bar is as long as the window, and the pin is not at the window's middle.
		bar.position.x += side * (WINDOW - PIN_ALONG);
		return [pin, head, tail, strip, bar];
	});
	// A bolt through each of the upright's ears, into the lug before it, holds the caliper on.
	const bolts = [-LUG_ALONG, LUG_ALONG].flatMap((along, index) => {
		const head = stud(`caliper bolt ${index + 1}`, scene, 0, EAR_BACK + 0.0065, [0.019, 0.009], 6);
		const washer = stud(`caliper washer ${index + 1}`, scene, 0, EAR_BACK + 0.001, [0.024, 0.002]);
		for (const part of [head, washer]) part.position.set(along, LUG_OUT, 0);
		return [head, washer];
	});

	// What stands out of the caliper's two ends is built along the axle, laid along the caliper,
	// and then turned to its end. Out of the end that is uppermost once the caliper is in its
	// place, a bleed nipple for each half, under a rubber cap.
	const [endAcross, endOut] = END;
	const rubber = material(scene, 'cap rubber', { colour: [0.02, 0.02, 0.02], metallic: 0, roughness: 0.7 });
	const halves = [MIDDLE - (HALF_BACK + HALF_FACE) / 2, MIDDLE + (HALF_BACK + HALF_FACE) / 2];
	const bleeds = halves.flatMap((along, index) => {
		const nipple = revolve(
			`bleed nipple ${index + 1}`,
			scene,
			[
				[0.0028, -0.009],
				[0.0045, -0.009],
				[0.0045, -0.004],
				[0.006, -0.004],
				[0.006, 0.002]
			],
			{ segments: 6 }
		);
		const cap = revolve(
			`bleed cap ${index + 1}`,
			scene,
			[
				[0, -0.0185],
				[0.0034, -0.0185],
				[0.0042, -0.0175],
				[0.0042, -0.0085],
				[0.0028, -0.0085]
			],
			{ segments: 16 }
		);
		nipple.material = steel;
		cap.material = rubber;
		for (const part of [nipple, cap]) {
			part.rotation.y = Math.PI / 2;
			part.bakeCurrentTransformIntoVertices();
			part.rotation.z = BODY_SPAN;
			part.position.set(-0.196 * endAcross, 0.196 * endOut, along);
		}
		return [nipple, cap];
	});

	// Around the other end, a steel pipe takes the fluid from one half to the other, with a nut
	// where it enters each.
	const PIPE = 0.186;
	const foot = new Vector3(PIPE * endAcross, PIPE * endOut, MIDDLE);
	const outward = new Vector3(endOut, -endAcross, 0);
	const sideways = new Vector3(-endAcross, -endOut, 0);
	const reach = (HALF_BACK + HALF_FACE) / 2;
	// Its path, by how far out of the end it is and how far along the axle from the disc's middle.
	const path = spline(
		[
			[-0.004, -reach],
			[0.008, -reach],
			[0.0145, -reach + 0.0035],
			[0.017, -reach + 0.0115],
			[0.017, reach - 0.0115],
			[0.0145, reach - 0.0035],
			[0.008, reach],
			[-0.004, reach]
		],
		4
	);
	const pipe = sweep(
		'crossover pipe',
		scene,
		path.map(([out, along], index) => {
			const [before, after] = [path[Math.max(index - 1, 0)], path[Math.min(index + 1, path.length - 1)]];
			const heading = outward
				.scale(after[0] - before[0])
				.add(Vector3.Forward().scale(after[1] - before[1]))
				.normalize();
			return {
				centre: foot.add(outward.scale(out)).add(Vector3.Forward().scale(along)),
				across: sideways,
				up: Vector3.Cross(heading, sideways),
				width: 0.0024,
				depth: 0.0024
			};
		}),
		1
	);
	const unions = [-reach, reach].map((along, index) => {
		const union = stud(`pipe nut ${index + 1}`, scene, 0, 0, [0.011, 0.008], 6);
		union.rotation.y = Math.PI / 2;
		union.bakeCurrentTransformIntoVertices();
		union.rotation.z = -BODY_SPAN;
		union.position = foot.add(outward.scale(0.003)).add(Vector3.Forward().scale(along));
		return union;
	});
	for (const part of [...pinned, ...bolts, pipe, ...unions]) {
		if (!part.isAnInstance) part.material = steel;
	}

	return [cast, name, ...pads, ...pinned, ...bolts, ...bleeds, pipe, ...unions];
}

/*
 * The upright is built where it stands, about the axle: x runs back along the car and y up.
 */

/** Where the upright's ears are: the caliper's lugs, turned to its place. */
const EARS = [-LUG_ALONG, LUG_ALONG].map((along) => [
	along * Math.cos(PLACE) - LUG_OUT * Math.sin(PLACE),
	along * Math.sin(PLACE) + LUG_OUT * Math.cos(PLACE)
]);
/** Where its other arms end: at the suspension's upper joint and its lower, and at the steering's. */
const [UPPER, LOWER, STEERING] = [
	[-0.03, 0.175],
	[-0.03, -0.175],
	[-0.16, -0.05]
];

/** The two joints of the suspension, which have an eye each. */
const JOINTS = [UPPER, LOWER];

/**
 * An arm of the upright, from the axle out to `end`, from one half-width to another, between two
 * places along the axle.
 */
const arm = (
	x: number,
	y: number,
	z: number,
	end: number[],
	from: number,
	to: number,
	near: number,
	far: number
) => {
	const part = Math.min(
		Math.max((x * end[0] + y * end[1]) / (end[0] * end[0] + end[1] * end[1]), 0),
		1
	);
	const round = fromAxis(x - part * end[0], y - part * end[1]) - (from + part * (to - from));
	return meet(round, slab(z - (near + far) / 2, (far - near) / 2), 0.009);
};

/**
 * The upright, cast in one piece: the housing of the wheel's bearing, an arm up and an arm down
 * to the suspension with an eye at the end of each, an arm forward to the steering, and an ear
 * behind each of the caliper's lugs.
 */
const upright: Solid = (x, y, z) => {
	const radius = fromAxis(x, y);
	let solid = meet(radius - 0.058, slab(z - 0.059, 0.041), 0.009);
	for (const end of JOINTS) {
		const eye = meet(fromAxis(x - end[0], y - end[1]) - 0.021, slab(z - 0.079, 0.026), 0.009);
		solid = join(join(solid, arm(x, y, z, end, 0.034, 0.02, 0.06, 0.098), 0.012), eye, 0.008);
	}
	solid = join(solid, arm(x, y, z, STEERING, 0.024, 0.014, 0.07, 0.094), 0.012);
	for (const ear of EARS) {
		solid = join(solid, arm(x, y, z, ear, 0.024, 0.017, LUG_BACK, EAR_BACK), 0.01);
	}
	// The housing is bored out at the back, around the end of the axle and its nut.
	return cut(solid, meet(radius - 0.044, slab(z - 0.11, 0.017), 0.007), 0.007);
};

function createUpright({ scene, quality }: Build, steel: Mesh['material']) {
	// Its fillets are broad, so it is cut from larger cubes than the caliper is.
	const cast = sculpt(
		'upright',
		scene,
		upright,
		[-0.19, -0.21, 0.008],
		[0.16, 0.21, 0.118],
		quality.sculptCell * 2
	);
	cast.material = material(scene, 'cast aluminium', {
		colour: [0.42, 0.43, 0.44],
		metallic: 1,
		roughness: 0.55
	});
	// The nut on the pin of each joint, by where the joint is and where the back of its arm lies.
	const joints: [end: number[], back: number][] = [
		[UPPER, 0.105],
		[LOWER, 0.105],
		[STEERING, 0.094]
	];
	const nuts = joints.map(([[x, y], back], index) => {
		const nut = stud(`joint nut ${index + 1}`, scene, 0, back + 0.0035, [0.018, 0.007], 6);
		nut.position.set(x, y, 0);
		nut.material = steel;
		return nut;
	});
	return [cast, ...nuts];
}

/**
 * Builds the brake about the axle. `turning` is what goes round with the wheel. `fixed` is the
 * node of what stays still, and `held` its parts: the caliper's, and the upright's.
 */
export function createBrake(build: Build, anodised: Mesh['material'], steel: Mesh['material']) {
	const turning = createDisc(build, anodised, steel);
	const fixed = new TransformNode('fixed', build.scene);
	const caliper = new TransformNode('caliper', build.scene);
	caliper.parent = fixed;
	caliper.rotation.z = PLACE;
	const clamped = createCaliper(build, steel);
	for (const part of clamped) part.parent = caliper;
	const carrier = createUpright(build, steel);
	for (const part of carrier) part.parent = fixed;
	return { turning, fixed, held: [...clamped, ...carrier] };
}
