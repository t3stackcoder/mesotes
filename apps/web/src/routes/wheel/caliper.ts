import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Curve3 } from '@babylonjs/core/Maths/math.path.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { arc, meshFrom, revolve } from '#lib/webgpu/geometry.ts';
import { createSheet, heightsOf, letter, texelsOf } from '#lib/webgpu/lettering.ts';
import { material } from '#lib/webgpu/materials.ts';
import { chamfer, cut, fromAxis, join, meet, sculpt, slab, type Solid } from '#lib/webgpu/sculpt.ts';
import { dataTexture, grain, mottle, normalsFromHeights } from '#lib/webgpu/textures.ts';
import { FACES, MIDDLE, PAD } from './disc.ts';
import {
	aim,
	boltHead,
	circle,
	copies,
	fastener,
	flangeNut,
	LETTERS,
	nut,
	outline,
	socket,
	spotFace,
	stamped,
	threadedEnd,
	tube,
	TURN,
	washer,
	witness,
	type Build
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
/** The two pins across the windows that hold the pads in: how far along the caliper, and how far out. */
const [PIN_ALONG, PIN_OUT] = [0.056, 0.2135];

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
		wells = Math.min(wells, from - (piston.housing - CAP_INSET) / 2);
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
	// Under each cap of the outer half is the mouth of its bore, which the cap's socket is sunk in.
	solid = cut(solid, Math.max(wells, z - (MIDDLE - CROWN + 0.008)), 0);

	const port = Math.max(
		fromAxis(across * END[0] + y * END[1] - PORT_OUT, out - PORT_ALONG) - PORT,
		ends - PORT_PROUD,
		-ends - 0.02
	);
	solid = join(solid, port, 0.003);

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
	return join(solid, lugs, 0.006);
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
	const cast = sculpt(
		'caliper body',
		scene,
		body,
		[-0.12, 0.092, MIDDLE - CROWN - 0.006],
		[0.12, 0.232, MIDDLE + CROWN + 0.006],
		quality.sculptCell * 0.6,
		PEEL_TILE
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
	const [MARKS_SPAN, PROUD] = [0.36, 0.0005];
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
	const peelHeight = (PEEL_DEPTH * PEEL_TILE) / PEEL / PROUD;
	for (let texel = 0; texel < raised.length; texel++) {
		const v = (Math.floor(texel / marks.width) + 0.5) / marks.height;
		const x = (((texel % marks.width) + 0.5) / marks.width) * marks.across(v);
		const [column, row] = [x, v * marks.along].map((metres) => Math.floor((metres / PEEL_TILE) * PEEL) % PEEL);
		raised[texel] += peelHeight * bumps[row * PEEL + column];
	}
	const relief = dataTexture(
		scene,
		normalsFromHeights(raised, marks.width, marks.height, (PROUD / marks.along) * marks.height),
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
	// into its crown, with a socket for the key that tightens it.
	const caps = PISTONS.flatMap(({ x, y, housing }, index) => {
		const [radius, height] = [housing - CAP_INSET, 0.0024];
		const cap = fastener(`bore cap ${index + 1}`, scene, [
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
		for (const part of [cap, etched]) {
			part.rotation.x = Math.PI;
			part.position.set(x, y, MIDDLE - CROWN);
		}
		return [cap, etched];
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
		const lining = arcBlock(`pad ${side + 1}`, build, PAD, between(back, face), SPAN);
		lining.material = friction;
		const backing = arcBlock(`pad plate ${side + 1}`, build, [0.129, 0.205], between(end, back), SPAN + 0.03);
		backing.material = plate;
		return [lining, backing];
	});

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
	// The paint is faced off the band under each, so that it seats on metal.
	const headSeat = spotFace('pad pin head seat', scene, 0.0068, 0.0025);
	const nutSeat = spotFace('pad pin nut seat', scene, 0.0076, 0.003);
	for (const part of [pin, pinHead, pinNut, pinEnd]) part.material = finish.titanium;
	headSeat.material = nutSeat.material = finish.aluminium;
	const pins = [pin, pinHead, headMark, headSeat, pinNut, nutMark, pinEnd, nutSeat].flatMap((part) => {
		const front = part === pinHead || part === headMark || part === headSeat;
		return copies(part, pinned, (copy, { x, y }) => {
			copy.position.set(x, y, front ? MIDDLE - BAND : part === pin ? MIDDLE : MIDDLE + BAND);
			if (front) copy.rotation.x = Math.PI;
		});
	});
	// Under each pin a sprung steel cross bears on the pads, to keep them from rattling.
	const springs = pinned.flatMap(({ side, lean, x, y }, index) => {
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
		const under = 1 - 0.0038 / PIN_OUT;
		for (const part of [strip, bar]) {
			part.rotation.z = -lean;
			part.position.set(under * x, under * y, MIDDLE);
			part.material = finish.stainless;
		}
		// The bar is as long as the window, and the pin is not at the window's middle.
		bar.position.x += side * (WINDOW - PIN_ALONG);
		return [strip, bar];
	});

	// A titanium bolt through each of the upright's ears, into the lug before it, holds the
	// caliper on. Its head has twelve points, and stands on a washer.
	const MOUNT_WASHER = 0.0025;
	const mountWasher = washer('caliper washer', scene, 0.012, MOUNT_WASHER);
	const mountBolt = boltHead('caliper bolt', scene, {
		flat: 0.0066,
		height: 0.0095,
		flange: 0.0102,
		points: 12
	});
	mountWasher.material = mountBolt.material = finish.titanium;
	const mountMark = stamped(build, 'caliper bolt mark', 'titanium', 'MES  TI-6AL-4V', [0.0063, 0.004], 0.0095, {
		height: 0.001
	});
	// Once it is tightened it is striped with lacquer: over its head and down between two of its
	// points, over its flange and its washer, and down the chamfer of the ear it holds, on the
	// side away from the axle. Heights are from the ear's face.
	const up = (height: number) => MOUNT_WASHER + height;
	const mountStripe = witness(
		'caliper bolt stripe',
		scene,
		[
			[0.0041, up(0.0095)],
			[0.0066, up(0.0095)],
			[0.00705, up(0.0092)],
			[0.00705, up(0.00228)],
			[0.0084, up(0.00228)],
			[0.0102, up(0.00103)],
			[0.0102, up(0)],
			[0.01125, up(0)],
			[0.012, up(-0.00075)],
			[0.012, 0],
			[0.0125, 0],
			[0.016, -0.0035]
		],
		0.0022
	);
	mountStripe.material = finish.marker;
	const mounts = [mountWasher, mountBolt, mountMark, mountStripe].flatMap((part) =>
		copies(part, [-LUG_ALONG, LUG_ALONG], (copy, along) => {
			const raised = part === mountBolt || part === mountMark;
			copy.position.set(along, LUG_OUT, EAR_BACK + (raised ? MOUNT_WASHER : 0));
			// A corner of the head is at angle 0, and the stripe runs down between two. The writing
			// on the head breaks at angle 0, and the stripe crosses it there.
			const away = Math.atan2(LUG_OUT, along);
			copy.rotation.z = part === mountBolt ? away + TURN / 24 : away;
		})
	);

	// What is screwed into the ports is built along the axle and aimed out of its end of the
	// body. An end is given by which way along the caliper it lies.
	const ports = (end: number) => {
		const outward = new Vector3(end * END[1], -END[0], 0);
		const foot = new Vector3(end * END[0], END[1], 0).scale(PORT_OUT).add(outward.scale(PORT_PROUD));
		return { outward, at: [-1, 1].map((half) => foot.add(Vector3.Forward().scale(MIDDLE + half * PORT_ALONG))) };
	};

	// In the end that is uppermost once the caliper is in its place, a bleed screw for each half,
	// its nipple under a rubber cap.
	const upper = ports(-1);
	const [HEX, HEX_FOOT, HEX_TOP] = [0.005, 0.0012, 0.0062];
	const hex = outline(HEX);
	const bleedScrew = fastener('bleed screw', scene, [
		// A shoulder that seats in the port, six flats for the spanner, and the neck of the nipple.
		circle(0.0036, 0),
		circle(0.0036, HEX_FOOT),
		circle(HEX, HEX_FOOT),
		(angle) => [hex(angle), HEX_FOOT + (hex(angle) - HEX) * 0.7],
		(angle) => [hex(angle), HEX_TOP - (hex(angle) - HEX) * 0.7],
		circle(HEX, HEX_TOP),
		circle(0.0032, HEX_TOP),
		circle(0.0032, HEX_TOP + 0.0012)
	]);
	bleedScrew.material = finish.plated;
	// The cap is pressed on over the nipple: a rolled lip with a tab to pull it off by, and a
	// body that tapers to a round top.
	const LIP = HEX_TOP + 0.0009;
	const tab = (angle: number) => 0.0026 * Math.max(Math.cos(angle), 0) ** 16;
	const bleedCap = fastener('bleed cap', scene, [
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
	// Each port's boss is faced for what is screwed into it.
	const portSeat = spotFace('port seat', scene, PORT - 0.0008, 0.003);
	portSeat.material = finish.aluminium;
	const bleeds = [bleedScrew, bleedCap].flatMap((part) =>
		copies(part, upper.at, (copy, at) => {
			aim(copy, upper.outward);
			copy.position = at;
		})
	);

	// From the other end, a steel pipe takes the fluid from one half to the other, with a nut
	// where it enters each. It goes out around the edge of the disc, close under the bridge.
	const lower = ports(1);
	const pipeNut = nut('pipe nut', scene, 0.005, 0.008, 0.0024);
	pipeNut.material = finish.plated;
	const pipeNuts = copies(pipeNut, lower.at, (copy, at) => {
		aim(copy, lower.outward);
		copy.position = at;
	});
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

	return [cast, name, marked, ...caps, ...pads, ...pins, ...springs, ...mounts, ...bleeds, ...pipeNuts, ...portSeats, pipe];
}
