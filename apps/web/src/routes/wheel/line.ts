import { Curve3 } from '@babylonjs/core/Maths/math.path.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { revolve, type ProfilePoint } from '@mesotes/webgpu/geometry';
import { createSheet, letter, texelsOf } from '@mesotes/webgpu/lettering';
import { material } from '@mesotes/webgpu/materials';
import { chamfer, cut, fromAxis, join, meet, sculpt, slab, type Solid } from '@mesotes/webgpu/sculpt';
import { dataTexture, normalsFromHeights } from '@mesotes/webgpu/textures';
import { INLET } from './caliper.ts';
import {
	aim,
	along,
	boltHead,
	capNut,
	copies,
	GRAIN,
	LETTERS,
	nut,
	piece,
	spotFace,
	stamped,
	thread,
	tube,
	TURN,
	washer,
	witness,
	type Build
} from './parts.ts';
import { HOUSING_BACK, RETAINER, SCREWS } from './upright.ts';

/*
 * The brake line is built where it lies, about the axle, as the upright is: a braided steel hose
 * from a banjo bolted to the caliper to a union in a bracket on the upright. The car's own line
 * would go on from the union, which is capped.
 */

/** The hose, and the sleeve crimped over each of its ends: how far each reaches from its middle. */
const [HOSE, SLEEVE] = [0.0031, 0.0048];
/** A sleeve's length, and the neck of the fitting that goes into it. */
const [SLEEVE_LENGTH, NECK] = [0.017, 0.004];
/** The hole the fluid goes through, in the hose's fittings and in the union. */
const BORE = 0.0015;

/** The banjo's eye: its radius and half its thickness. A copper washer seals each of its faces. */
const [EYE, EYE_HALF, SEAL] = [0.008, 0.0045, 0.0012];
/** The bolt through the eye, and the hole it goes through, in the eye and in both washers. */
const [BOLT_THREAD, EYE_HOLE] = [{ radius: 0.005, pitch: 0.001 }, 0.0052];
/** The way the banjo's neck points, across the back of the caliper: up, and in toward the union. */
const NECK_TURN = 2;
/** Its sleeve begins this far from the middle of the eye. */
const NECK_LENGTH = 0.013;

/** The union's thread: how far from its axis its crests are. */
const UNION = 0.005;
/** The bracket's sheet is this thick. Its foot lies on the bearing's ring, under the first of the ring's screws. */
export const FOOT = 0.002;
const SCREW = [SCREWS * Math.cos(TURN / 12), SCREWS * Math.sin(TURN / 12)];
/** The top of the foot. */
const FOOT_TOP = HOUSING_BACK + RETAINER + FOOT;
/**
 * The union goes through a tab that stands on the foot, clear of the screw: where the tab is
 * behind the axle, and where the union's axis crosses it, up from the axle and along it.
 */
const [TAB, UNION_UP, UNION_BACK] = [SCREW[0] + 0.007, SCREW[1] + 0.018, FOOT_TOP + 0.0095];

/** How far a point is outside a rectangle with round corners, given from its middle. */
const roundedBox = (x: number, y: number, halfWidth: number, halfHeight: number, corner: number) => {
	const [over, up] = [Math.abs(x) - halfWidth + corner, Math.abs(y) - halfHeight + corner];
	return fromAxis(Math.max(over, 0), Math.max(up, 0)) + Math.min(Math.max(over, up), 0) - corner;
};

/** The banjo, lying with its eye about the z axis and its neck along x. */
const banjo: Solid = (x, y, z) => {
	const eye = chamfer(fromAxis(x, y) - EYE, slab(z, EYE_HALF), 0.0008);
	const neck = Math.max(fromAxis(y, z) - NECK, x - NECK_LENGTH - 0.002, -x);
	// The hole for the bolt, with the edge of each mouth broken.
	const hole = fromAxis(x, y) - EYE_HOLE - Math.max(Math.abs(z) - (EYE_HALF - 0.0006), 0);
	return cut(join(eye, neck, 0.0015), hole, 0);
};

/** The bracket, where it stands: a foot bent up into a tab, from one piece of sheet. */
const bracket: Solid = (x, y, z) => {
	const low = SCREW[1] - 0.008;
	const top = UNION_UP + 0.011;
	const foot = meet(
		roundedBox(x - (TAB - 0.007), y - (low + top) / 2, 0.008, (top - low) / 2, 0.003),
		slab(z - (FOOT_TOP - FOOT / 2), FOOT / 2),
		0
	);
	const height = UNION_BACK + 0.011 - (FOOT_TOP - FOOT);
	const tab = meet(
		roundedBox(y - UNION_UP, z - (FOOT_TOP - FOOT + height / 2), 0.011, height / 2, 0.004),
		slab(x - TAB, FOOT / 2),
		0
	);
	// The sheet is bent on a radius, and punched: its foot for the screw, and its tab for the union.
	const holes = Math.min(fromAxis(x - SCREW[0], y - SCREW[1]) - 0.0028, fromAxis(y - UNION_UP, z - UNION_BACK) - UNION + 0.0002);
	return cut(join(foot, tab, 0.002), holes, 0);
};

export function createLine(build: Build) {
	const { scene, quality, finish } = build;
	const neckWay = new Vector3(Math.cos(NECK_TURN), Math.sin(NECK_TURN), 0);
	const eyeAt = new Vector3(INLET[0], INLET[1], INLET[2] + SEAL + EYE_HALF);
	const union = new Vector3(TAB, UNION_UP, UNION_BACK);
	// The small parts are cut finer than the castings, by as much at every level of detail.
	const fine = quality.sculptCell / 5;

	// A hollow bolt holds the banjo to the caliper, between two copper washers.
	const eye = sculpt(
		'banjo',
		scene,
		banjo,
		[-EYE - 0.001, -EYE - 0.001, -EYE_HALF - 0.001],
		[NECK_LENGTH + 0.003, EYE + 0.001, EYE_HALF + 0.001],
		fine,
		GRAIN
	);
	eye.rotation.z = NECK_TURN;
	eye.position = eyeAt;
	eye.material = finish.plated;
	const seal = washer('banjo seal', scene, EYE - 0.0001, SEAL, EYE_HOLE);
	seal.material = finish.copper;
	const seals = copies(seal, [0, SEAL + 2 * EYE_HALF], (copy, along) =>
		copy.position.set(INLET[0], INLET[1], INLET[2] + along)
	);
	// The bolt is plain through the seals and the eye, and threaded into the caliper. It is drilled
	// up its end, for the fluid.
	const [BOLT, BOLT_HEIGHT, STACK] = [0.0064, 0.0062, 2 * (SEAL + EYE_HALF)];
	const bolt = boltHead(
		'banjo bolt',
		scene,
		{ flat: BOLT, height: BOLT_HEIGHT, flange: 0.0076 },
		{ ...BOLT_THREAD, length: STACK + 0.009, grip: STACK - 0.001, hollow: [0.002, 0.012] }
	);
	bolt.material = finish.titanium;
	const boltMark = stamped(build, 'banjo bolt mark', 'titanium', 'M10 x 1.0', [0.0062, 0.0039], BOLT_HEIGHT);
	// The stripe of lacquer that says it is tight: over the bolt's head and down one of its flats,
	// down the side of the banjo's eye, and onto the caliper, on the side away from the hose. It
	// is cut where it crosses from one part to the next, and each length stays on its own part:
	// the bolt, the upper seal, the eye, the lower seal, and the caliper.
	const strokes: ProfilePoint[][] = [
		[
			[0.0039, BOLT_HEIGHT],
			[BOLT, BOLT_HEIGHT],
			[BOLT, 0.0015],
			[0.00765, 0.0015],
			[0.00765, 0]
		],
		[
			[0.00765, 0],
			[EYE - 0.0001, 0],
			[EYE - 0.0001, -SEAL]
		],
		[
			[EYE - 0.0001, -SEAL],
			[EYE, -SEAL - 0.0008],
			[EYE, 0.0008 + SEAL - STACK],
			[EYE - 0.0001, SEAL - STACK]
		],
		[
			[EYE - 0.0001, SEAL - STACK],
			[EYE - 0.0001, -STACK]
		],
		[
			[EYE - 0.0001, -STACK],
			[EYE + 0.0042, -STACK]
		]
	];
	// A corner of the head is at angle 0, and the stripe lies over the middle of a flat. It
	// crosses the writing on the head where that breaks, at angle 0.
	const STRIPE_TURN = NECK_TURN + Math.PI;
	const [boltStripe, upperStripe, eyeStripe, lowerStripe, seatStripe] = strokes.map((stroke, length) => {
		const stripe = witness(`banjo bolt stripe ${length + 1}`, scene, stroke, 0.002);
		stripe.material = finish.marker;
		stripe.rotation.z = STRIPE_TURN;
		stripe.position.set(INLET[0], INLET[1], INLET[2] + STACK);
		return stripe;
	});
	bolt.rotation.z = STRIPE_TURN + Math.PI / 6;
	boltMark.rotation.z = STRIPE_TURN;
	for (const part of [bolt, boltMark]) part.position.set(INLET[0], INLET[1], INLET[2] + STACK);
	// The caliper's crown is faced for the lower seal, and tapped for the bolt.
	const seat = spotFace('banjo seat', scene, EYE + 0.0024, BOLT_THREAD.radius, { depth: 0.01, pitch: BOLT_THREAD.pitch });
	seat.position.set(INLET[0], INLET[1], INLET[2]);
	seat.material = finish.faced;

	// A sleeve is crimped over each end of the hose, in two bands, onto the neck of its fitting.
	// The neck ends in a flat seat, with the hole the fluid goes through.
	const sleeve = revolve(
		'hose sleeve',
		scene,
		[
			[0, -0.0005],
			[BORE, -0.001],
			[BORE, -0.003],
			[NECK, -0.003],
			[NECK, 0],
			[SLEEVE - 0.0006, 0],
			[SLEEVE, 0.0006],
			[SLEEVE, 0.004],
			[SLEEVE - 0.0003, 0.0045],
			[SLEEVE - 0.0003, 0.0065],
			[SLEEVE, 0.007],
			[SLEEVE, 0.0095],
			[SLEEVE - 0.0003, 0.01],
			[SLEEVE - 0.0003, 0.012],
			[SLEEVE, 0.0125],
			[SLEEVE, SLEEVE_LENGTH - 0.0006],
			[SLEEVE - 0.0006, SLEEVE_LENGTH],
			[HOSE, SLEEVE_LENGTH]
		],
		{ segments: 32 }
	);
	sleeve.material = finish.stainless;
	// The union's parts are strung along its axis, which runs back along the car: toward the
	// caliper, a shoulder against the tab, the hose's swivel nut and its sleeve.
	const toward = Vector3.Right();
	const onUnion = (reach: number) => union.add(toward.scale(reach));
	const [SHOULDER, SWIVEL] = [0.005, 0.009];
	const swivelAt = FOOT / 2 + SHOULDER + 0.0012;
	const sleeveAt = swivelAt + SWIVEL + 0.002;
	const sleeves = copies(
		sleeve,
		[
			{ at: eyeAt.add(neckWay.scale(NECK_LENGTH)), way: neckWay },
			{ at: onUnion(sleeveAt), way: toward }
		],
		(copy, { at, way }) => {
			aim(copy, way);
			copy.position = at;
		}
	);

	// The hose leaves the banjo across the back of the caliper, passes under the caliper's upper
	// bolt and comes in to the union along its axis, rising behind the upright as it goes.
	const leave = (reach: number) => eyeAt.add(neckWay.scale(reach));
	const path = Curve3.CreateCatmullRomSpline(
		[
			leave(NECK_LENGTH + SLEEVE_LENGTH - 0.004),
			leave(NECK_LENGTH + SLEEVE_LENGTH + 0.006),
			new Vector3(0.131, 0.029, 0.112),
			new Vector3(0.112, 0.0405, 0.1195),
			new Vector3(0.097, 0.0437, 0.1222),
			onUnion(sleeveAt + SLEEVE_LENGTH + 0.001),
			onUnion(sleeveAt + SLEEVE_LENGTH - 0.004)
		],
		8
	).getPoints();
	const hose = tube('brake hose', scene, path, HOSE);
	// The braid: bands of fine wire wound opposite ways around the hose, each passing over the
	// other and under it in turn. A band is flat across its wires and falls away at its edges,
	// where it is in the shadow of the band over it.
	const BRAID = 128;
	const WIRES = 7;
	const heights = new Float32Array(BRAID * BRAID);
	const tones = new Uint8Array(BRAID * BRAID * 4).fill(255);
	for (let texel = 0; texel < BRAID * BRAID; texel++) {
		const [u, v] = [((texel % BRAID) + 0.5) / BRAID, (Math.floor(texel / BRAID) + 0.5) / BRAID];
		const [one, other] = [u + v, u - v + 1];
		const [across, lengthwise] = (Math.floor(one) + Math.floor(other)) % 2 ? [other % 1, one % 1] : [one % 1, other % 1];
		const crown = Math.sin(Math.PI * across) ** 0.4 * (0.7 + 0.3 * Math.sin(Math.PI * lengthwise));
		heights[texel] = crown + 0.12 * Math.abs(Math.sin(Math.PI * WIRES * across));
		tones.fill(255 * (0.25 + 0.75 * crown * crown) ** (1 / 2.2), texel * 4, texel * 4 + 3);
	}
	const braid = dataTexture(scene, normalsFromHeights(heights, BRAID, BRAID, 10), BRAID, BRAID);
	const shade = dataTexture(scene, tones, BRAID, BRAID, true);
	// Six crossings around the hose, and as many along it as keep them square.
	let length = 0;
	const reached = path.map((point, index) => (length += Vector3.Distance(point, path[index && index - 1])));
	for (const texture of [braid, shade]) {
		[texture.uScale, texture.vScale] = [6, Math.round((6 * length) / (TURN * HOSE))];
	}
	hose.material = material(scene, 'braided steel', {
		colour: [0.56, 0.57, 0.58],
		picture: shade,
		metallic: 1,
		roughness: 0.36,
		normal: braid
	});

	// A sleeve of black plastic is shrunk onto the hose near the union, and says what the hose is
	// and when it was made, as the law asks of a brake hose. It says it on two sides.
	const [LABEL_FROM, LABEL_TO, LABEL] = [0.038, 0.013, HOSE + 0.0004];
	const labelled = reached.flatMap((along, index) =>
		along > length - LABEL_FROM && along < length - LABEL_TO ? [index] : []
	);
	const label = tube('hose label', scene, labelled.map((index) => path[index]), LABEL);
	const size = quality.textureSize / 4;
	const sheet = createSheet(size, size, () => reached[labelled[labelled.length - 1]] - reached[labelled[0]], TURN * LABEL);
	sheet.context.fillStyle = 'rgb(28 28 30)';
	sheet.context.fillRect(0, 0, size, size);
	sheet.context.fillStyle = 'rgb(226 226 220)';
	['MESOTES 600-03', 'DOT  1/8 HL  24/26'].forEach((line, index) => {
		for (const side of [0, 0.5]) {
			letter(sheet, line, { at: [0.5, side + 0.03 + index * 0.16], height: 0.0015, family: LETTERS, weight: 700, spacing: 0.12 });
		}
	});
	const print = dataTexture(scene, texelsOf(sheet), size, size, true);
	// It is written across the sheet and read along the hose, a quarter turn from the way a
	// tube's texture runs.
	print.wAng = -Math.PI / 2;
	label.material = material(scene, 'hose label', { colour: [1, 1, 1], picture: print, metallic: 0, roughness: 0.42 });

	// The bracket, and the union through its tab: a threaded body with a shoulder, a nut behind
	// the tab to lock it there, and a cap on the end the car's line would be screwed to.
	const stand = sculpt(
		'line bracket',
		scene,
		bracket,
		[TAB - 0.016, SCREW[1] - 0.009, FOOT_TOP - FOOT - 0.001],
		[TAB + 0.002, UNION_UP + 0.012, UNION_BACK + 0.012],
		fine,
		GRAIN
	);
	stand.material = finish.plated;
	// Each end of the body is a cone that a fitting seats on, about the hole the fluid goes through.
	const [JAM, BARE] = [0.0045, 0.003];
	const [capEnd, hoseEnd] = [-FOOT / 2 - JAM - BARE - 0.002, swivelAt + 0.002];
	const body = revolve(
		'union',
		scene,
		[
			[0, capEnd + 0.0045],
			[BORE, capEnd + 0.004],
			[BORE, capEnd - 0.0015],
			[BORE + 0.0004, capEnd - 0.0015],
			...thread(UNION, capEnd, hoseEnd, 0.001),
			[BORE + 0.0004, hoseEnd + 0.0015],
			[BORE, hoseEnd + 0.0015],
			[BORE, hoseEnd - 0.004],
			[0, hoseEnd - 0.0045]
		],
		{ segments: 32 }
	);
	const shoulder = nut('union shoulder', scene, 0.0065, SHOULDER, UNION);
	// The hose's nut is screwed onto the union, and the neck of the hose's fitting comes through it.
	const swivel = nut('hose nut', scene, 0.006, SWIVEL, NECK + 0.0001, UNION);
	const jam = nut('union nut', scene, 0.0065, JAM, UNION);
	const cap = capNut('union cap', scene, { flat: 0.006, height: 0.0095 }, UNION, 0.0075, 0.001);
	const strung: [part: typeof body, reach: number, way: Vector3, finish: typeof finish.plated][] = [
		[body, 0, toward, finish.stainless],
		[shoulder, FOOT / 2, toward, finish.plated],
		[swivel, swivelAt, toward, finish.stainless],
		[jam, -FOOT / 2, toward.negate(), finish.plated],
		[cap, -FOOT / 2 - JAM - BARE, toward.negate(), finish.anodised]
	];
	for (const [part, reach, way, plating] of strung) {
		aim(part, way);
		part.position = onUnion(reach);
		part.material = plating;
	}

	// The bracket comes off the bearing's ring behind the upright, and the union's parts leave its
	// tab along the union's axis, each its own way.
	const OFF = 0.325;
	const apart = (reach: number) => new Vector3(reach, 0, OFF);
	return {
		// What stays on the caliper: the hose with its fittings, which lifts off the crown, the seal
		// under the banjo and the one over it, and the bolt through them all.
		hose: [
			piece([seat, seatStripe]),
			piece([seals[0], lowerStripe], along(0.011), [0.8, 0.98]),
			piece([eye, eyeStripe, ...sleeves, hose, label, swivel], along(0.022), [0.77, 0.96]),
			piece([seals[1], upperStripe], along(0.036), [0.74, 0.94]),
			piece([bolt, boltMark, boltStripe], along(0.07), [0.67, 0.91])
		],
		union: [
			piece([stand], along(OFF), [0.6, 0.92]),
			piece([body, shoulder], apart(0.03), [0.6, 0.92]),
			piece([jam], apart(-0.02), [0.6, 0.92]),
			piece([cap], apart(-0.045), [0.6, 0.92])
		]
	};
}
