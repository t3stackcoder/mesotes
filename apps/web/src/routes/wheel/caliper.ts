import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Curve3 } from '@babylonjs/core/Maths/math.path.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { arc, lattice, meshFrom, revolve, sweep, type ProfilePoint } from '@mesotes/webgpu/geometry';
import { createSheet, heightsOf, letter, texelsOf } from '@mesotes/webgpu/lettering';
import { material } from '@mesotes/webgpu/materials';
import { chamfer, cut, fromAxis, join, meet, sculpt, slab, type Solid } from '@mesotes/webgpu/sculpt';
import { dataTexture, grain, mottle, normalsFromHeights } from '@mesotes/webgpu/textures';
import { FACES, MIDDLE, PAD } from './disc.ts';
import {
	aim,
	along,
	bare,
	boltHead,
	circle,
	copies,
	fastener,
	flangeNut,
	GRAIN,
	LETTERS,
	nut,
	OPENING,
	outline,
	patch,
	piece,
	PROUD,
	ringsOf,
	shade,
	socket,
	spotFace,
	stamped,
	SURFACES,
	threadedEnd,
	tube,
	TURN,
	turnedPart,
	UNBOLTING,
	underHead,
	washer,
	witness,
	type Build,
	type Move
} from './parts.ts';

/*
 * The caliper is built standing at the top of the disc: x runs along it, y out from the axle
 * through its middle, and z along the axle. It is turned to its place as a whole. Once there its
 * far end along x is the lower one, where the disc comes into it.
 */

/** The turn that takes the caliper to its place: a little below the level of the axle, behind it. */
export const PLACE = -0.17 - Math.PI / 2;
/** The two lugs that hold the caliper on: how far along it each is from its middle, and how far out. */
export const [LUG_ALONG, LUG_OUT] = [0.072, 0.116];
/** Where the back of a lug lies along the axle, and the back of the upright's ear that is bolted to it. */
export const [LUG_BACK, EAR_BACK] = [0.093, 0.108];
/** The back of a lug is faced for the upright's ear, this far out from its bolt. */
const LUG_FACE = 0.0138;
/**
 * A housing stands beside a lug and comes down onto its back in a fillet, whose foot would lie on
 * that face. So the casting is dished clear of it: from just outside the face, the dish rises as
 * the square of how far out it is, this steeply for each metre squared.
 */
const DISH = 320;

/**
 * A half of the caliper, by how far each of its levels is from the middle of the disc: its back,
 * which the pad is pushed out of, the wall cast between its pistons, the band machined along its
 * outer edge, and the crowns of the housings its pistons work in.
 */
const [HALF_BACK, WALL, BAND, CROWN] = [0.035, 0.056, 0.0625, 0.066];
/** The caliper's body, from the inside of its arc to the outside, and the angle it spans either side of its middle. */
const [BODY_INNER, BODY_OUTER, BODY_SPAN] = [0.153, 0.224, 0.53];
/** The band is the body from here out. */
const BAND_INNER = 0.193;
/** The chamfer a mill leaves along the edges of the faces it has cut. */
const BEVEL = 0.0025;
/** The bridge over the disc's edge is the body from here out. */
const BRIDGE = 0.209;
/** The two windows in the bridge that the pads are fitted through: how far along the caliper from its middle each is, and half its length. */
const [WINDOW, WINDOW_HALF] = [0.045, 0.029];
/** The two pins across the windows that hold the pads in: how far along the caliper, and how far from the axle. */
const [PIN_ALONG, PIN_OUT] = [0.056, 0.2135];
/** How far out from the axle that is, along the caliper's middle. */
const PIN_UP = Math.sqrt(PIN_OUT * PIN_OUT - PIN_ALONG * PIN_ALONG);

/**
 * The three pistons of a half, from the end the disc leaves by to the end it comes in at: where
 * each is, and how far its housing reaches from its middle. They grow along the disc's way, so
 * that a pad bears as hard at its trailing end as at its leading.
 */
const PISTON_OUT = 0.166;
/** Their bores, in millimetres, in the same order. */
const BORES = [38, 35, 32];
const PISTONS = [0.0245, 0.0228, 0.0212].map((housing, index) => ({
	x: PISTON_OUT * Math.sin((index - 1) * 0.36),
	y: PISTON_OUT * Math.cos((index - 1) * 0.36),
	housing
}));
/** A piston's nose is this much smaller than its bore, and bears on the pad by a rim this wide. */
const [NOSE_INSET, RIM] = [0.004, 0.003];
/** The rim is vented this many times around, and a vent is this angle either side of its middle. */
const [VENTS, VENT] = [8, 0.09];

/** The cap that closes each bore of the outer half is this much smaller than the bore's housing. */
const CAP_INSET = 0.008;
/**
 * The crowns of the inner half are as they were cast, and rise this far to their middles. The
 * middle one is faced flat for the banjo.
 */
const DOME = 0.0016;

/** An end of the body: how far along the caliper, and how far out, a point 1 from the axle on it is. */
const END = [Math.sin(BODY_SPAN), Math.cos(BODY_SPAN)];
/**
 * In each end of each half a port is drilled, in a boss that stands proud of the end: how far out
 * the port is, how far from the middle of the disc, the boss's radius and how far it stands.
 */
const [PORT_OUT, PORT_ALONG, PORT, PORT_PROUD] = [0.19, 0.0455, 0.008, 0.004];

/**
 * The casting is cut too coarsely to keep a small hole. So where one is drilled in it, the solid
 * has a wider well, and the face that is laid over the well has the hole itself (see `spotFace`).
 * A well's radius and its depth: for a pad's pin, a port, the banjo's bolt, and a lug's bolt.
 */
const WELLS = { pin: [0.0045, 0.009], port: [0.0045, 0.009], inlet: [0.0065, 0.011], lug: [0.0072, 0.021] };
/** How far a point is outside a well: it is `from` the well's axis, and `sunk` below the face the well is in. */
const well = (from: number, [radius, depth]: number[], sunk: number) => Math.max(from - radius, sunk - depth);

/** Where the fluid comes into the caliper, in its place: the crown of the middle housing of its inner half. */
export const INLET = [
	-PISTON_OUT * Math.sin(PLACE),
	PISTON_OUT * Math.cos(PLACE),
	MIDDLE + CROWN
];

/**
 * The caliper's body, cast in one piece and then machined: a half each side of the disc, and a
 * bridge over the disc's edge with two windows that the pads show through. Each half is a wall
 * with the housings of its three pistons standing out of it, and a band along its outer edge.
 */
const body: Solid = (x, y, z) => {
	const radius = fromAxis(x, y);
	const across = Math.abs(x);
	const out = Math.abs(z - MIDDLE);
	// From the side it is a length of a ring, with its ends cut along lines through the axle and
	// its outer corners cut off. The casting swells past the ring's inner edge around each piston.
	const ends = across * END[1] - y * END[0];
	let housings = Infinity;
	let wells = Infinity;
	let rise = 0;
	PISTONS.forEach((piston, index) => {
		const from = fromAxis(x - piston.x, y - piston.y);
		housings = Math.min(housings, from - piston.housing);
		wells = Math.min(wells, from - 0.56 * (piston.housing - CAP_INSET));
		if (index !== 1) rise = Math.max(rise, DOME * (1 - (from / piston.housing) ** 2));
	});
	const outline = meet(
		chamfer(radius - BODY_OUTER, ends, 0.014),
		join(BODY_INNER - radius, housings - 0.004, 0.007),
		0.004
	);
	// The wall's edges are as they were cast, round. The band and the crowns are milled flat, with
	// a chamfer around each, and a housing leaves the wall in a fillet.
	const wall = meet(outline, out - WALL, 0.004);
	const band = chamfer(Math.max(outline, BAND_INNER - radius), out - BAND, BEVEL);
	const crowns = chamfer(housings, out - CROWN - (z > MIDDLE ? rise : 0), BEVEL);
	let solid = join(Math.min(wall, band), crowns, 0.004);
	// Under each cap of the outer half is the mouth of its bore, which the cap is screwed into.
	solid = cut(solid, Math.max(wells, z - (MIDDLE - CROWN + 0.008)), 0);
	solid = cut(solid, well(fromAxis(x, y - PISTON_OUT), WELLS.inlet, MIDDLE + CROWN - z), 0);
	solid = cut(solid, well(fromAxis(across - PIN_ALONG, y - PIN_UP), WELLS.pin, BAND - out), 0);

	const fromPort = fromAxis(across * END[0] + y * END[1] - PORT_OUT, out - PORT_ALONG);
	const port = Math.max(fromPort - PORT, ends - PORT_PROUD, -ends - 0.02);
	solid = cut(join(solid, port, 0.003), well(fromPort, WELLS.port, PORT_PROUD - ends), 0);

	// The disc and the pads run in a slot between the halves, under the bridge, and the pads are
	// reached through the windows in it.
	const opening = Math.max(
		out - HALF_BACK,
		Math.min(radius - BRIDGE, slab(across - WINDOW, WINDOW_HALF))
	);
	solid = cut(solid, opening, 0);

	// The inner half carries the two lugs that bolt the caliper to the car: a boss around each
	// bolt, and a neck from it up into the body.
	const neck = y - Math.min(Math.max(y, LUG_OUT), LUG_OUT + 0.04);
	const lugs = chamfer(
		fromAxis(across - LUG_ALONG, neck) - 0.0165,
		slab(z - (LUG_BACK - 0.013), 0.013),
		BEVEL
	);
	const fromBolt = fromAxis(across - LUG_ALONG, y - LUG_OUT);
	const past = Math.max(fromBolt - LUG_FACE - 0.0007, 0);
	const dish = (LUG_BACK + DISH * past * past - z) / Math.sqrt(1 + (2 * DISH * past) ** 2);
	solid = cut(join(solid, lugs, 0.006), dish, 0);
	return cut(solid, well(fromBolt, WELLS.lug, LUG_BACK - z), 0);
};

/**
 * A pad, from the wall of its half to the disc: its pistons stand this far out of the wall to
 * meet it, then come its shim and its steel plate, and the rest is its lining.
 */
const [NOSE, SHIM, PLATE] = [0.0022, 0.0005, 0.0045];
/** A pad's lining spans this angle, and its plate, from its inner edge to its outer, this either side of the caliper's middle. */
const SPAN = 0.98;
const [PLATE_INNER, PLATE_OUTER, PLATE_SPAN] = [0.129, 0.205, SPAN / 2 + 0.015];
/** The two eyes on a plate's outer edge, which the pins go through: an eye's radius, and its hole's. */
const [EYE, EYE_HOLE] = [0.0055, 0.0029];

/**
 * The steel plate of a pad, pressed from sheet, between two levels along the axle: a length of a
 * ring with round corners. Each end of it steps out into a tab, which is what it bears on the
 * caliper by as it brakes. On its outer edge are two eyes, each on a neck, for the pins that hold
 * the pad in.
 */
const padPlate = (near: number, far: number): Solid => (x, y, z) => {
	const radius = fromAxis(x, y);
	const across = Math.abs(x);
	/** How far round from the caliper's middle a point is, past an angle. */
	const past = (angle: number) => (Math.atan2(across, y) - angle) * radius;
	const body = meet(Math.max(PLATE_INNER - radius, radius - PLATE_OUTER), past(PLATE_SPAN), 0.003);
	const tabs = meet(Math.max(PLATE_INNER + 0.018 - radius, radius - PLATE_OUTER + 0.015), past(PLATE_SPAN + 0.015), 0.0015);
	const fromPin = fromAxis(across - PIN_ALONG, y - PIN_UP);
	const neck = Math.max(slab(across - PIN_ALONG, 0.0042), slab(y - PIN_UP + 0.008, 0.008));
	const outline = join(join(body, tabs, 0.002), Math.min(neck, fromPin - EYE), 0.0025);
	return Math.max(cut(outline, fromPin - EYE_HOLE, 0), slab(z - (near + far) / 2, (far - near) / 2));
};

/**
 * A pad's lining, which looks down the axle from `face` and is `thick`: a length of a ring,
 * moulded onto its plate. Each end of it is chamfered, so that it doesn't dig into the disc. A
 * slot across its middle lets it bend as it heats and not crack, and gives its dust a way out.
 * A groove along it shows how much of it is left: when the groove is gone, so is the pad.
 */
function padLining(name: string, { scene, quality }: Build, face: number, thick: number) {
	const [HALF, CHAMFER, FALL] = [SPAN / 2, 0.04, 0.005];
	const [SLOT, GROOVE, GROOVE_AT] = [0.012, 0.0016, (PAD[0] + PAD[1]) / 2];
	// The lining is a grid. Around it, there is a line at each edge of its slot and of its
	// chamfers, and enough between them to follow the curve. Out from the axle, there is one at
	// each edge of its groove. A line is where it is, and how far the lining is cut down there.
	type Line = [at: number, cut: number];
	const steps = Math.ceil(((HALF - CHAMFER - SLOT) / TURN) * quality.segments);
	const half: Line[] = [
		[SLOT, thick - 0.0015],
		...Array.from({ length: steps + 1 }, (_, step): Line => [SLOT + ((HALF - CHAMFER - SLOT) * step) / steps, 0]),
		[HALF, FALL],
		[HALF, thick]
	];
	const around = [...half.map(([angle, deep]): Line => [-angle, deep]).reverse(), ...half];
	const out: Line[] = [
		[PAD[0], thick],
		[PAD[0], 0],
		[GROOVE_AT - GROOVE, 0],
		[GROOVE_AT - GROOVE, 0.003],
		[GROOVE_AT + GROOVE, 0.003],
		[GROOVE_AT + GROOVE, 0],
		[PAD[1], 0],
		[PAD[1], thick]
	];
	return lattice(name, scene, around.length, out.length, (row, column) => {
		const [[angle, deep], [radius, sunk]] = [around[row], out[column]];
		return {
			position: [-radius * Math.sin(angle), radius * Math.cos(angle), face + Math.max(deep, sunk)],
			uv: [(angle * GROOVE_AT) / GRAIN, radius / GRAIN]
		};
	});
}

/** A part of a ring, square in section: a pad's shim. */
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

/**
 * A band laid on one of the body's faces, along its arc: from `inner` to `outer`, `span` radians
 * long. `facing` is -1 on the face the wheel shows and 1 on the face the car sees. What is drawn
 * on it reads from the side it faces: u runs along the arc, and v in from its outer edge.
 */
function arcBand(name: string, scene: Scene, [inner, outer]: number[], span: number, facing: number) {
	// The band is a ladder. Its rungs are close, so that letters on it bend and do not kink.
	const RUNGS = 32;
	const [positions, normals, tangents, uvs, indices]: number[][] = [[], [], [], [], []];
	for (let rung = 0; rung <= RUNGS; rung++) {
		const u = rung / RUNGS;
		const angle = -facing * (u - 0.5) * span;
		for (const [radius, v] of [
			[outer, 0],
			[inner, 1]
		]) {
			// It lies a hair proud of the band it is on.
			positions.push(radius * Math.sin(angle), radius * Math.cos(angle), MIDDLE + facing * (BAND + 0.0002));
			normals.push(0, 0, facing);
			tangents.push(-facing * Math.cos(angle), facing * Math.sin(angle), 0, 1);
			uvs.push(u, v);
		}
		const at = rung * 2;
		if (rung < RUNGS) indices.push(at, at + 2, at + 3, at, at + 3, at + 1);
	}
	return meshFrom(name, scene, positions, normals, uvs, indices, tangents);
}

/**
 * The pads are held by the pins, with a spring under each. So as the caliper opens, the pins are
 * drawn first, the springs come out through the windows after them, and the pads go last: in
 * toward the axle, where the disc was, and then apart.
 */
const [PINS, SPRINGS, PADS, FANNING]: Move['during'][] = [
	[OPENING[0] + 0.025, 0.8],
	[0.72, 0.95],
	[0.75, 0.92],
	[0.9, OPENING[1]]
];

/** The caliper, standing at the top of the disc. */
export function createCaliper(build: Build) {
	const { scene, quality, finish } = build;

	// Paint is never flat. As it dries it draws up into low bumps a millimetre or two across, its
	// orange peel, which is what breaks up the softboxes mirrored in it.
	const [PEEL, PEEL_TILE, PEEL_DEPTH] = [128, 0.024, 0.3];
	const bumps = mottle(PEEL, 16);
	const peel = dataTexture(scene, normalsFromHeights(bumps, PEEL, PEEL, PEEL_DEPTH), PEEL, PEEL);
	const PAINT = Color3.FromInts(152, 14, 20);
	const paint = { metallic: 0, roughness: 0.45, clearCoat: 0.1 };
	/** The peel, for a band whose texture coordinates go once over it. */
	const peelOver = (width: number, height: number) => {
		const over = peel.clone();
		[over.uScale, over.vScale] = [width / PEEL_TILE, height / PEEL_TILE];
		return over;
	};

	// The casting is cut finer than the upright is: its housings are round, and their chamfers small.
	// Its shadow is cut as the upright is.
	const cast = sculpt(
		'caliper body',
		scene,
		body,
		[-0.12, 0.092, MIDDLE - CROWN - 0.006],
		[0.12, 0.232, MIDDLE + CROWN + 0.006],
		quality.sculptCell * 0.6,
		PEEL_TILE,
		quality.sculptCell
	);
	cast.material = material(scene, 'caliper paint', {
		colour: PAINT.toLinearSpace(true).asArray(),
		...paint,
		peel
	});

	// The maker's name is printed on the outer half's band, between the heads of the pins. It has
	// a sheet to itself, so that the letters are sharp: the sheet is a band of the same paint,
	// unrolled, and a line written straight across it comes out along the arc.
	const NAME = [0.1965, 0.2145];
	const NAME_SPAN = 0.4;
	const sheet = createSheet(
		quality.textureSize,
		quality.textureSize / 4,
		(v) => NAME_SPAN * (NAME[1] + v * (NAME[0] - NAME[1])),
		NAME[1] - NAME[0]
	);
	sheet.context.fillStyle = PAINT.toHexString();
	sheet.context.fillRect(0, 0, sheet.width, sheet.height);
	sheet.context.fillStyle = 'rgb(204 204 200)';
	letter(sheet, 'MESOTES', {
		at: [0.5, 0.5],
		height: 0.0105,
		family: LETTERS,
		weight: 900,
		spacing: 0.14,
		lean: 0.16
	});
	const name = arcBand('caliper name', scene, NAME, NAME_SPAN, -1);
	name.material = material(scene, 'caliper name', {
		colour: [1, 1, 1],
		picture: dataTexture(scene, texelsOf(sheet), sheet.width, sheet.height, true),
		...paint,
		peel: peelOver(NAME_SPAN * sheet.across(0.5), sheet.along)
	});

	// The foundry's marks stand out of the inner half's band, under the paint, in two lines: the
	// pattern's number, and under it the bores and which side of the car the caliper is for.
	const MARKS = [0.198, 0.212];
	const [MARKS_SPAN, RAISED] = [0.36, 0.0005];
	const marks = createSheet(
		quality.textureSize / 2,
		quality.textureSize / 8,
		(v) => MARKS_SPAN * (MARKS[1] + v * (MARKS[0] - MARKS[1])),
		MARKS[1] - MARKS[0]
	);
	marks.context.fillStyle = 'rgb(255 255 255)';
	for (const [line, v] of [
		['MB6 · 20.4126.03', 0.29],
		[`${BORES.join(' · ')} · L`, 0.71]
	] as const) {
		letter(marks, line, { at: [0.5, v], height: 0.0042, family: LETTERS, weight: 800, spacing: 0.12 });
	}
	const raised = heightsOf(marks);
	// The paint over them has its peel, as it has everywhere else. A height of 1 is the marks' own.
	const peelHeight = (PEEL_DEPTH * PEEL_TILE) / PEEL / RAISED;
	for (let texel = 0; texel < raised.length; texel++) {
		const v = (Math.floor(texel / marks.width) + 0.5) / marks.height;
		const x = (((texel % marks.width) + 0.5) / marks.width) * marks.across(v);
		const [column, row] = [x, v * marks.along].map((metres) => Math.floor((metres / PEEL_TILE) * PEEL) % PEEL);
		raised[texel] += peelHeight * bumps[row * PEEL + column];
	}
	const relief = dataTexture(
		scene,
		normalsFromHeights(raised, marks.width, marks.height, (RAISED / marks.along) * marks.height),
		marks.width,
		marks.height
	);
	const marked = arcBand('caliper marks', scene, MARKS, MARKS_SPAN, 1);
	marked.material = material(scene, 'caliper marks', {
		colour: PAINT.toLinearSpace(true).asArray(),
		...paint,
		normal: relief,
		peel: relief
	});

	// Each bore of the outer half was cut from outside, and is closed by a titanium cap screwed
	// into its crown, with a socket for the key that tightens it. The cap's thread is short and
	// wide, and the socket is sunk into it. The crown is faced under the cap, and tapped.
	const capped = PISTONS.map(({ x, y, housing }, index) => {
		const [radius, height] = [housing - CAP_INSET, 0.0024];
		const stub = { radius: 0.45 * radius, length: 0.006, pitch: 0.0015 };
		const seat = spotFace(`bore cap seat ${index + 1}`, scene, radius - 0.0003, stub.radius, { depth: 0.0075, pitch: stub.pitch });
		seat.material = finish.faced;
		const cap = fastener(`bore cap ${index + 1}`, scene, [
			...underHead(stub),
			circle(radius, 0),
			circle(radius, height - 0.0005),
			circle(radius - 0.0005, height),
			// A step is turned in its face.
			circle(radius * 0.76, height),
			circle(radius * 0.72, height - 0.0007),
			...socket(radius * 0.3, height - 0.0007, 0.0045)
		]);
		cap.material = finish.titanium;
		// Etched around it: its bore, and the torque it is tightened to.
		const etched = stamped(
			build,
			`bore cap mark ${index + 1}`,
			'titanium',
			`${BORES[index]} MM  ·  45 Nm`,
			[radius - 0.0009, radius * 0.79],
			height
		);
		for (const part of [seat, cap, etched]) {
			part.rotation.x = Math.PI;
			part.position.set(x, y, MIDDLE - CROWN);
		}
		return { seat, cap: [cap, etched] };
	});

	// Each bore's piston stands out of the wall of its half as far as the pad: a steel nose with
	// a sunk face, and vents cut across its rim, which keep the pad's heat from the fluid. A rubber
	// boot round it closes the mouth of the bore, inside the ring where the mouth was faced.
	const pistons = PISTONS.flatMap(({ x, y }, index) => {
		const bore = BORES[index] / 2000;
		const nose = bore - NOSE_INSET;
		const top = (angle: number) => NOSE - (Math.cos(VENTS * angle) > Math.cos(VENTS * VENT) ? 0.0012 : 0);
		const piston = turnedPart(
			build,
			`piston ${index + 1}`,
			[
				[
					SURFACES.bare,
					ringsOf([
						[bore + 0.001, PROUD],
						[bore + 0.0002, PROUD]
					])
				],
				[
					SURFACES.rubber,
					ringsOf([
						[bore + 0.0002, 0.0006],
						[bore - 0.0008, 0.001],
						[bore - 0.0018, 0.0007],
						[bore - 0.0026, 0.0003],
						[nose + 0.0009, 0.0005],
						[nose + 0.0004, 0.0012],
						[nose, 0.0012]
					])
				],
				[
					SURFACES.turned,
					[
						circle(nose, NOSE - 0.0016),
						(angle) => [nose, top(angle) - 0.0003],
						(angle) => [nose - 0.0003, top(angle)],
						(angle) => [nose - RIM, top(angle)],
						...ringsOf([
							[nose - RIM - 0.0002, 0.0006],
							[0.0016, 0.0006],
							[0, 0.0002]
						])
					]
				]
			],
			96
		);
		return copies(piston, [-1, 1], (copy, half) => {
			copy.position.set(x, y, MIDDLE + half * HALF_BACK);
			if (half > 0) copy.rotation.x = Math.PI;
		});
	});

	// The pads: friction material moulded onto a steel plate, one each side of the disc, which
	// each clears by half a millimetre. The one behind the disc is built, and the one before it is
	// the same, turned about.
	const friction = material(scene, 'friction', {
		colour: [0.035, 0.033, 0.03],
		metallic: 0,
		roughness: 0.9,
		normal: grain(scene, 128, 1.5)
	});
	// From the wall of the inner half: the back of the shim, the back of the plate, and its front.
	const [shimBack, plateBack, plateFront] = [NOSE, NOSE + SHIM, NOSE + SHIM + PLATE].map((far) => MIDDLE + HALF_BACK - far);
	const face = FACES[3] + 0.0005;
	const lining = padLining('pad lining', build, face, plateFront - face);
	lining.material = friction;
	// The plate is coated black, and the coating has a little of the peel that the caliper's paint has.
	const PLATE_COLOUR: [number, number, number] = [0.05, 0.05, 0.052];
	const plate = sculpt(
		'pad plate',
		scene,
		padPlate(plateFront, plateBack),
		[-0.105, 0.11, plateFront - 0.001],
		[0.105, PIN_UP + EYE + 0.002, plateBack + 0.001],
		quality.sculptCell * 0.3,
		PEEL_TILE,
		quality.sculptCell
	);
	plate.material = material(scene, 'pad plate', { colour: PLATE_COLOUR, metallic: 1, roughness: 0.5, normal: peel });
	// A shim of stainless sheet lies between the plate and the pistons, to keep the pad from squealing.
	const [SHIM_INNER, SHIM_OUTER, SHIM_SPAN] = [0.1445, 0.1875, 0.94];
	const shim = arcBlock('pad shim', build, [SHIM_INNER, SHIM_OUTER], [plateBack, shimBack], SHIM_SPAN);
	shim.material = finish.stainless;
	// Sheet is rolled and not turned, so its back has no lines. It is as a shim comes off a car:
	// etched with what it is, and rubbed dark where the rim of each piston has borne on it, in a
	// ring broken at the rim's vents. The pistons differ, so the pad before the disc, which is
	// this one turned about, has its rings the other way round.
	const sheetMetal = bare('stainless');
	const shimBacks = [1, -1].map((way) => {
		const called = way > 0 ? 'pad shim back' : 'outer pad shim back';
		const { mesh, sheet, uScale } = patch(
			build,
			called,
			[SHIM_OUTER, SHIM_INNER].map((radius) => [radius, shimBack + PROUD]),
			(SHIM_SPAN * (SHIM_INNER + SHIM_OUTER)) / 2,
			Math.PI / 2 - SHIM_SPAN / 2,
			quality.textureSize / 2
		);
		const { context, width, height } = sheet;
		/** Where on the sheet a point of the pad is. */
		const onSheet = (x: number, y: number) => [
			((Math.atan2(y, x) - Math.PI / 2) / SHIM_SPAN + 0.5) * width,
			((SHIM_OUTER - fromAxis(x, y)) / (SHIM_OUTER - SHIM_INNER)) * height
		];
		context.fillStyle = shade(sheetMetal.colour);
		context.fillRect(0, 0, width, height);
		context.fillStyle = shade(sheetMetal.colour, 0.25);
		letter(sheet, 'MESOTES  RC8-S   ·   0.5 mm   ·   24E30', { at: [0.5, 0.1], height: 0.0022, family: LETTERS, weight: 600, spacing: 0.12 });
		// Wear has no hard edge, so a ring is laid down three times, each fainter and this much wider.
		context.fillStyle = shade(sheetMetal.colour, 0.3);
		for (const [spread, strength] of [
			[0.0008, 0.12],
			[0.0004, 0.2],
			[0, 0.35]
		]) {
			context.globalAlpha = strength;
			PISTONS.forEach(({ x, y }, index) => {
				const rim = BORES[index] / 2000 - NOSE_INSET;
				for (let vent = 0; vent < VENTS; vent++) {
					// A length of the ring, from one vent to the next: along its outer edge, and back along its inner.
					const [from, to] = [vent * (TURN / VENTS) + VENT - spread / rim, (vent + 1) * (TURN / VENTS) - VENT + spread / rim];
					const edge = (radius: number) =>
						Array.from({ length: 13 }, (_, step) => {
							const angle = from + ((to - from) * step) / 12;
							return onSheet(way * x + radius * Math.cos(angle), y + radius * Math.sin(angle));
						});
					context.beginPath();
					for (const [u, v] of [...edge(rim + spread), ...edge(rim - RIM - spread).reverse()]) context.lineTo(u, v);
					context.fill();
				}
			});
		}
		context.globalAlpha = 1;
		const picture = dataTexture(scene, texelsOf(sheet), width, height, true);
		picture.uScale = uScale;
		mesh.material = material(scene, called, { colour: [1, 1, 1], picture, metallic: 1, roughness: sheetMetal.roughness });
		return mesh;
	});
	// Printed on the back of the plate, above the shim: its maker and compound, and under them how
	// well it grips cold and hot, the batch it was pressed in, and how thin its lining may wear.
	const [PRINT, PRINT_LONG] = [[0.2025, 0.1905], 0.075];
	const printed = patch(
		build,
		'pad print',
		PRINT.map((radius) => [radius, plateBack + PROUD]),
		PRINT_LONG,
		Math.PI / 2 - PRINT_LONG / (PRINT[0] + PRINT[1]),
		quality.textureSize / 2
	);
	printed.sheet.context.fillStyle = shade(PLATE_COLOUR);
	printed.sheet.context.fillRect(0, 0, printed.sheet.width, printed.sheet.height);
	printed.sheet.context.fillStyle = 'rgb(206 206 198)';
	for (const [line, v, height, weight] of [
		['MESOTES  RC8-R', 0.3, 0.0034, 900],
		['FF   ·   24F17   ·   MIN 2.0 mm', 0.74, 0.0024, 600]
	] as const) {
		letter(printed.sheet, line, { at: [0.5, v], height, family: LETTERS, weight, spacing: 0.12 });
	}
	const [print, printPeel] = [
		dataTexture(scene, texelsOf(printed.sheet), printed.sheet.width, printed.sheet.height, true),
		peelOver(PRINT_LONG, PRINT[0] - PRINT[1])
	];
	print.uScale = printed.uScale;
	printPeel.uScale *= printed.uScale;
	printed.mesh.material = material(scene, 'pad print', { colour: [1, 1, 1], picture: print, metallic: 1, roughness: 0.5, normal: printPeel });
	const innerPad = [lining, plate, shim, printed.mesh];
	const pads = [
		[...innerPad.map((part) => part.createInstance(`outer ${part.name}`)), shimBacks[1]],
		[...innerPad, shimBacks[0]]
	];
	for (const turned of pads[0]) {
		turned.rotation.y = Math.PI;
		turned.position.z = 2 * MIDDLE;
	}

	// A pin across each window holds the pads in: a titanium bolt, as those that hold the caliper on
	// are. Its twelve-point head stands on the outer half's band, and a flange nut on its threaded
	// end at the inner half's. The way out from the axle where a pin is leans along the caliper.
	const pinned = [-1, 1].map((side) => {
		const lean = Math.asin((side * PIN_ALONG) / PIN_OUT);
		return { side, lean, x: PIN_OUT * Math.sin(lean), y: PIN_OUT * Math.cos(lean) };
	});
	const pin = revolve(
		'pad pin',
		scene,
		[
			[0.0025, -BAND],
			[0.0025, BAND]
		],
		{ segments: 16 }
	);
	const PIN_HEAD = 0.005;
	const PIN_NUT = { flat: 0.0049, height: 0.0052, bore: 0.003, flange: 0.007 };
	const pinHead = boltHead('pad pin head', scene, { flat: 0.0042, height: PIN_HEAD, flange: 0.0062, points: 12 });
	const pinNut = flangeNut('pad pin nut', scene, PIN_NUT);
	const pinEnd = threadedEnd('pad pin end', scene, PIN_NUT.bore, 0.0078, 0.001);
	// Stamped around the head are its maker and its metal, and around the nut's face its thread as well.
	const headMark = stamped(build, 'pad pin head mark', 'titanium', 'MES  TI-6AL-4V', [0.004, 0.0025], PIN_HEAD, {
		height: 0.00062
	});
	const nutMark = stamped(
		build,
		'pad pin nut mark',
		'titanium',
		'MES  TI  M6 x 1.0',
		[PIN_NUT.flat - 0.0002, PIN_NUT.bore + 0.0004],
		PIN_NUT.height
	);
	// The paint is faced off the band under each, so that it seats on metal, around the hole the pin goes through.
	const PIN_HOLE = { depth: WELLS.pin[1] - 0.001 };
	const headSeat = spotFace('pad pin head seat', scene, 0.0068, 0.0031, PIN_HOLE);
	const nutSeat = spotFace('pad pin nut seat', scene, 0.0076, 0.0031, PIN_HOLE);
	for (const part of [pin, pinHead, pinNut, pinEnd]) part.material = finish.titanium;
	headSeat.material = nutSeat.material = finish.faced;
	const [pinBolts, pinNuts, pinSeats] = [
		[pin, pinHead, headMark, pinEnd],
		[pinNut, nutMark],
		[headSeat, nutSeat]
	].map((parts) =>
		parts.flatMap((part) => {
			const front = part === pinHead || part === headMark || part === headSeat;
			return copies(part, pinned, (copy, { x, y }) => {
				copy.position.set(x, y, front ? MIDDLE - BAND : part === pin ? MIDDLE : MIDDLE + BAND);
				if (front) copy.rotation.x = Math.PI;
			});
		})
	);
	// Under each pin a sprung steel cross bears on the pads, to keep them from rattling: two
	// leaves of sheet, riveted at their middle. The upper one lies along the pin, under it. Each
	// of its ends is forked about a pad's eye, and bent down onto the top of the pad's plate. The
	// lower one lies along the window, and its ends are turned down. A spring is built about the
	// place under the pin's middle, with the pin along z and the way out from the axle up.
	const [UNDER, SHEET] = [0.0038, 0.0008];
	/** A leaf, along a path, flat across it: half its width at each point of the path. */
	const leaf = (name: string, path: number[][], across: Vector3, widths: number[]) => {
		const points = path.map(([x, y, z]) => new Vector3(x, y, z));
		return sweep(
			name,
			scene,
			points.map((centre, index) => {
				const heading = points[Math.min(index + 1, points.length - 1)].subtract(points[Math.max(index - 1, 0)]).normalize();
				return { centre, across, up: Vector3.Cross(heading, across), width: widths[index], depth: SHEET / 2 };
			}),
			1,
			true
		);
	};
	// The upper leaf reaches to just short of the pads' plates, and a prong goes on from each
	// corner of it, down onto the plate's edge, with its toe turned up.
	const [REACH, WIDE, PRONG] = [HALF_BACK - NOSE - SHIM - PLATE - 0.0013, 0.007, 0.0016];
	const onPlate = PLATE_OUTER - PIN_OUT + UNDER + SHEET / 2;
	const springs = pinned.map(({ side, lean, x, y }, index) => {
		const upper = leaf(
			'pad spring',
			[-REACH, 0.006 - REACH, 0, REACH - 0.006, REACH].map((z) => [0, 0, z]),
			Vector3.Right(),
			[WIDE + 0.0022, WIDE, WIDE, WIDE, WIDE + 0.0022]
		);
		const prongs = [-1, 1].flatMap((end) =>
			[-1, 1].map((edge) =>
				leaf(
					'pad spring prong',
					[
						[0, -0.002],
						[0, 0],
						[-0.0012, 0.0018],
						[-0.0032, 0.0028],
						[onPlate, 0.0036],
						[onPlate + 0.0003, 0.0052]
					].map(([up, on]) => [edge * (WIDE + 0.0022 - PRONG), up, end * (REACH + on)]),
					Vector3.Right(),
					Array.from({ length: 6 }, () => PRONG)
				)
			)
		);
		// The lower leaf is as long as the window, and the pin is not at the window's middle.
		const middle = side * (WINDOW - PIN_ALONG);
		const lower = leaf(
			'pad spring bar',
			[
				[-WINDOW_HALF + 0.002, -0.0014],
				[-WINDOW_HALF + 0.0045, 0],
				[0, 0],
				[WINDOW_HALF - 0.0045, 0],
				[WINDOW_HALF - 0.002, -0.0014]
			].map(([along, up]) => [middle + along, up - SHEET, 0]),
			Vector3.Forward(),
			Array.from({ length: 5 }, () => 0.0045)
		);
		const rivet = revolve(
			'pad spring rivet',
			scene,
			arc([0, 0], 0.0016, 0, Math.PI / 2, 4).map(([out, along]): ProfilePoint => [out, along * 0.3]),
			{ segments: 16 }
		);
		aim(rivet, Vector3.Up());
		rivet.position.y = SHEET / 2;
		const spring = Mesh.MergeMeshes([upper, ...prongs, lower, rivet], true)!;
		spring.name = `pad spring ${index + 1}`;
		spring.rotation.z = -lean;
		spring.position.set(x * (1 - UNDER / PIN_OUT), y * (1 - UNDER / PIN_OUT), MIDDLE);
		spring.material = finish.stainless;
		// It comes out through its window, once the pin over it is drawn.
		return piece([spring], new Vector3(Math.sin(lean), Math.cos(lean), 0).scale(0.05), SPRINGS);
	});

	// A titanium bolt through each of the upright's ears, into the lug before it, holds the
	// caliper on. Its head has twelve points, and stands on a washer. Its shank is plain through
	// the washer and the ear, and threaded into the lug, whose back is faced for the ear and tapped.
	const [MOUNT_WASHER, MOUNT] = [0.0025, { radius: 0.006, pitch: 0.00175 }];
	const through = MOUNT_WASHER + EAR_BACK - LUG_BACK;
	const mountWasher = washer('caliper washer', scene, 0.012, MOUNT_WASHER, MOUNT.radius + 0.0003);
	const mountBolt = boltHead(
		'caliper bolt',
		scene,
		{ flat: 0.0066, height: 0.0095, flange: 0.0102, points: 12 },
		{ ...MOUNT, length: through + 0.018, grip: through - 0.0015 }
	);
	mountWasher.material = mountBolt.material = finish.titanium;
	const lugFace = spotFace('lug face', scene, LUG_FACE, MOUNT.radius, { depth: WELLS.lug[1] - 0.001, pitch: MOUNT.pitch });
	lugFace.material = finish.faced;
	const lugFaces = copies(lugFace, [-LUG_ALONG, LUG_ALONG], (copy, lug) => copy.position.set(lug, LUG_OUT, LUG_BACK));
	const mountMark = stamped(build, 'caliper bolt mark', 'titanium', 'MES  TI-6AL-4V', [0.0063, 0.004], 0.0095, {
		height: 0.001
	});
	// Once it is tightened it is striped with lacquer: over its head and down between two of its
	// points, over its flange and its washer, and down the chamfer of the ear it holds, on the
	// side away from the axle. The stripe is cut where it crosses from one part to the next, and
	// each length stays on its own part. Heights are from the ear's face.
	const up = (height: number) => MOUNT_WASHER + height;
	const [boltStripe, washerStripe, earStripe] = [
		[
			[0.0041, up(0.0095)],
			[0.0066, up(0.0095)],
			[0.00705, up(0.0092)],
			[0.00705, up(0.00228)],
			[0.0084, up(0.00228)],
			[0.0102, up(0.00103)],
			[0.0102, up(0)]
		],
		[
			[0.0102, up(0)],
			[0.01125, up(0)],
			[0.012, up(-0.00075)],
			[0.012, 0]
		],
		[
			[0.012, 0],
			[0.0125, 0],
			[0.016, -0.0035]
		]
	].map((stroke, length) => {
		const stripe = witness(`caliper bolt stripe ${length + 1}`, scene, stroke as ProfilePoint[], 0.0022);
		stripe.material = finish.marker;
		return stripe;
	});
	const [mountWashers, mountBolts, earStripes] = [[mountWasher, washerStripe], [mountBolt, mountMark, boltStripe], [earStripe]].map((parts) =>
		parts.flatMap((part) =>
			copies(part, [-LUG_ALONG, LUG_ALONG], (copy, lug) => {
				const raised = part === mountBolt || part === mountMark;
				copy.position.set(lug, LUG_OUT, EAR_BACK + (raised ? MOUNT_WASHER : 0));
				// A corner of the head is at angle 0, and the stripe runs down between two. The writing
				// on the head breaks at angle 0, and the stripe crosses it there.
				const away = Math.atan2(LUG_OUT, lug);
				copy.rotation.z = part === mountBolt ? away + TURN / 24 : away;
			})
		)
	);

	// What is screwed into the ports is built along the axle and aimed out of its end of the
	// body. An end is given by which way along the caliper it lies. This is the thread it has.
	const PORT_THREAD = { radius: 0.003, length: 0.007, pitch: 0.001 };
	const ports = (end: number) => {
		const outward = new Vector3(end * END[1], -END[0], 0);
		const foot = new Vector3(end * END[0], END[1], 0).scale(PORT_OUT).add(outward.scale(PORT_PROUD));
		return { outward, at: [-1, 1].map((half) => foot.add(Vector3.Forward().scale(MIDDLE + half * PORT_ALONG))) };
	};

	// In the end that is uppermost once the caliper is in its place, a bleed screw for each half,
	// its nipple under a rubber cap.
	const upper = ports(-1);
	const [HEX, HEX_FOOT, HEX_TOP] = [0.005, 0.0012, 0.0062];
	const NIPPLE = HEX_TOP + 0.0064;
	const hex = outline(HEX);
	const bleedScrew = fastener('bleed screw', scene, [
		// Its thread, a shoulder that seats in the port, six flats for the spanner, and the nipple
		// a tube is pushed over to bleed the brake: a neck, a barb, and the hole the fluid leaves by.
		...underHead(PORT_THREAD),
		circle(0.0036, 0),
		circle(0.0036, HEX_FOOT),
		circle(HEX, HEX_FOOT),
		(angle) => [hex(angle), HEX_FOOT + (hex(angle) - HEX) * 0.7],
		(angle) => [hex(angle), HEX_TOP - (hex(angle) - HEX) * 0.7],
		circle(HEX, HEX_TOP),
		circle(0.0032, HEX_TOP),
		circle(0.0032, HEX_TOP + 0.0012),
		circle(0.0023, HEX_TOP + 0.0019),
		circle(0.0023, HEX_TOP + 0.004),
		circle(0.0029, HEX_TOP + 0.0046),
		circle(0.0029, NIPPLE - 0.0006),
		circle(0.0024, NIPPLE),
		circle(0.0011, NIPPLE),
		circle(0.0011, NIPPLE - 0.003),
		circle(0, NIPPLE - 0.0033)
	]);
	bleedScrew.material = finish.plated;
	// The cap is pressed on over the nipple: a rolled lip with a tab to pull it off by, and a
	// body that tapers to a round top. It is hollow, for the nipple.
	const LIP = HEX_TOP + 0.0009;
	const tab = (angle: number) => 0.0026 * Math.max(Math.cos(angle), 0) ** 16;
	const bleedCap = fastener('bleed cap', scene, [
		circle(0, LIP + 0.0068),
		circle(0.003, LIP + 0.0064),
		circle(0.003, LIP - 0.0006),
		circle(0.0046, LIP - 0.0006),
		(angle) => [0.005 + tab(angle), LIP],
		(angle) => [0.005 + tab(angle), LIP + 0.0005],
		circle(0.0043, LIP + 0.0012),
		circle(0.0039, LIP + 0.0068),
		...arc([0.0025, LIP + 0.0068], 0.0014, 0, Math.PI / 2, 4)
			.slice(1)
			.map(([out, along]) => circle(out, along)),
		circle(0, LIP + 0.0082)
	]);
	bleedCap.material = finish.rubber;
	// Each port's boss is faced for what is screwed into it, and tapped.
	const portSeat = spotFace('port seat', scene, PORT - 0.0008, PORT_THREAD.radius, {
		depth: WELLS.port[1] - 0.001,
		pitch: PORT_THREAD.pitch
	});
	portSeat.material = finish.faced;
	const [bleedScrews, bleedCaps] = [bleedScrew, bleedCap].map((part) =>
		copies(part, upper.at, (copy, at) => {
			aim(copy, upper.outward);
			copy.position = at;
		})
	);

	// From the other end, a steel pipe takes the fluid from one half to the other, with a nut
	// where it enters each: the pipe goes through the nut, and the nut's own thread into the port.
	// It goes out around the edge of the disc, close under the bridge.
	const lower = ports(1);
	const pipeNut = nut('pipe nut', scene, 0.005, 0.008, 0.0024);
	const pipeThread = threadedEnd('pipe nut thread', scene, PORT_THREAD.radius, PORT_THREAD.length, PORT_THREAD.pitch);
	pipeNut.material = pipeThread.material = finish.plated;
	const pipeNuts = [pipeNut, pipeThread].flatMap((part) =>
		copies(part, lower.at, (copy, at) => {
			aim(copy, part === pipeNut ? lower.outward : lower.outward.negate());
			copy.position = at;
		})
	);
	const portSeats = copies(
		portSeat,
		[upper, lower].flatMap(({ outward, at }) => at.map((foot) => ({ outward, foot }))),
		(copy, { outward, foot }) => {
			aim(copy, outward);
			copy.position = foot;
		}
	);
	const outFromAxle = new Vector3(END[0], END[1], 0);
	// Its path up to the middle of the disc: how far out of the port's boss, how far out from the
	// axle, and how far along the axle from the port. The rest mirrors it.
	const rise = [
		[-0.002, PORT_OUT, 0],
		[0.011, PORT_OUT, 0],
		[0.017, PORT_OUT + 0.003, 0.0015],
		[0.02, PORT_OUT + 0.013, 0.006],
		[0.02, PORT_OUT + 0.0225, 0.016],
		[0.02, PORT_OUT + 0.0245, 0.028],
		[0.02, PORT_OUT + 0.0245, PORT_ALONG]
	];
	const path = [...rise, ...rise.slice(0, -1).reverse().map(([proud, out, along]) => [proud, out, 2 * PORT_ALONG - along])];
	const pipe = tube(
		'crossover pipe',
		scene,
		Curve3.CreateCatmullRomSpline(
			path.map(([proud, out, along]) =>
				outFromAxle
					.scale(out)
					.add(lower.outward.scale(PORT_PROUD + proud))
					.add(Vector3.Forward().scale(MIDDLE - PORT_ALONG + along))
			),
			6
		).getPoints(),
		0.0024
	);
	pipe.material = finish.stainless;

	return {
		caliper: [
			piece([cast, name, marked, ...capped.map(({ seat }) => seat), ...pistons, ...pinSeats, ...portSeats, ...lugFaces]),
			piece(capped.flatMap(({ cap }) => cap), along(-0.04), [0.71, 0.92]),
			piece(pinBolts, along(-0.15), PINS),
			piece(pinNuts, along(0.03), [0.56, 0.7]),
			...springs,
			// A pad goes in toward the axle, where the disc was, and then away from the other.
			...pads.map((pad, side) => ({
				meshes: pad,
				moves: [
					{ by: new Vector3(0, -0.126, 0), during: PADS },
					{ by: along(side ? 0.09 : -0.078), during: FANNING }
				]
			})),
			piece(bleedScrews, upper.outward.scale(0.025), [0.73, 0.94]),
			piece(bleedCaps, upper.outward.scale(0.05), [0.65, 0.88]),
			piece([pipe, ...pipeNuts], lower.outward.scale(0.04), [0.76, 0.96])
		],
		// The bolts that hold it to the upright back out before it can lift off the disc, and leave
		// the end of each stripe on the ear.
		mounts: [piece(earStripes), piece(mountWashers, along(0.025), [0.25, 0.33]), piece(mountBolts, along(0.07), UNBOLTING)]
	};
}
