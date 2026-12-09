import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Curve3 } from '@babylonjs/core/Maths/math.path.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { arc, revolve, sweep, type ProfilePoint, type Station } from '#lib/webgpu/geometry.ts';
import { createSheet, heightsOf, letter, texelsOf } from '#lib/webgpu/lettering.ts';
import { carbonFibre, material } from '#lib/webgpu/materials.ts';
import { carbonWeave, dataTexture, normalsFromHeights } from '#lib/webgpu/textures.ts';
import {
	around,
	circle,
	copies,
	fastener,
	finishFor,
	lengthOf,
	letteredBand,
	LETTERS,
	lockNut,
	lockNutStroke,
	nut,
	PROUD,
	socket,
	stamped,
	thread,
	tube,
	TURN,
	washer,
	witness,
	type Build
} from './parts.ts';

/*
 * The rim: a carbon fibre barrel and five pairs of spokes under a satin lacquer, on an aluminium
 * hub that a single nut holds to the axle.
 */

/** The radius at which the tyre's bead sits on the rim. */
const SEAT = 0.254;
/** One repeat of the carbon weave. */
const WEAVE = 0.012;
/** The lacquer's roughness: a satin, which shows the weave without mirroring the room. */
const SATIN = 0.24;

export function createRim(build: Build) {
	const { scene, quality, finish } = build;
	const { segments } = quality;
	const weave = carbonWeave(scene, quality.textureSize / 8);

	// The flange at each edge of the barrel, from the bore out to the seat the tyre's bead sits on:
	// a dished face, a step up to the lip, and the lip rolled over at its edge. The tyre leaves the
	// rim behind the lip, so the lip stands clear of it.
	const flange: ProfilePoint[] = [
		[0.234, -0.112],
		[0.2365, -0.1175],
		[0.2395, -0.1235],
		[0.259, -0.12],
		[0.2606, -0.1235],
		...arc([0.2675, -0.1195], 0.004, -Math.PI / 2, 0, 6),
		...arc([0.2695, -0.1135], 0.002, 0, Math.PI / 2, 3),
		[0.2555, -0.1115],
		[SEAT, -0.105]
	];
	// The barrel: a flange, the well the tyre is fitted through and the other flange, and then
	// back along the bore.
	const outside: ProfilePoint[] = [
		...flange,
		[SEAT, -0.085],
		[0.238, -0.06],
		[0.238, 0.03],
		[SEAT, 0.085],
		...flange.map(([radius, along]): ProfilePoint => [radius, -along]).reverse()
	];
	/** The bore of the barrel, between the flanges. */
	const BORE = 0.23;
	const inside: ProfilePoint[] = [outside[outside.length - 1], [BORE, 0.03], [BORE, -0.06], flange[0]];
	/** A turned part's carbon, with the weave at its own size along the part's profile. */
	const turnedCarbon = (name: string, profile: ProfilePoint[]) =>
		carbonFibre(scene, name, weave, [(0.235 * TURN) / WEAVE, lengthOf(profile) / WEAVE], SATIN);
	const barrel = revolve('barrel', scene, outside, { segments });
	barrel.material = turnedCarbon('barrel carbon', outside);
	// The bore is shut in by the wheel itself: the spokes, the disc and the upright stand between
	// it and most of the room. So it mirrors less of the room than the flanges do, and is not pale.
	const bore = revolve('bore', scene, inside, { segments });
	const boreCarbon = turnedCarbon('bore carbon', inside);
	boreCarbon.environmentIntensity = 0.35;
	bore.material = boreCarbon;

	// Five pairs of spokes, each dished from the hub out toward the lip. A spoke is given from 0,
	// inside the hub, to 1, where its middle meets the bore of the barrel. There it levels off and
	// runs on into the bevel of the flange, so that its end is buried in the barrel as its root is
	// in the hub.
	const BURIED = 1.04;
	const spokeCarbon = carbonFibre(scene, 'spoke carbon', weave, [0.078 / WEAVE, 0.218 / WEAVE], SATIN);
	const spoke = (side: number) => {
		const stations: Station[] = [];
		const STEPS = Math.ceil(segments / 6);
		const at = (t: number) => {
			const radius = 0.05 + 0.19 * t;
			const angle = side * (0.2 - 0.085 * t) * (1 - 0.35 * Math.sin(Math.PI * t));
			const dish = t ** 1.7 - 14 * Math.max(t - 0.9, 0) ** 2.2;
			return new Vector3(radius * Math.cos(angle), radius * Math.sin(angle), -0.036 - 0.077 * dish);
		};
		for (let step = 0; step <= STEPS; step++) {
			const t = (step / STEPS) * BURIED;
			const tangent = at(Math.min(t + 0.01, BURIED)).subtract(at(Math.max(t - 0.01, 0))).normalize();
			const across = Vector3.Cross(Vector3.Forward(), tangent).normalize();
			// Slim along its length, and flared where it grows out of the hub and into the barrel.
			const flare = 1 + 1.1 * (1 - t) ** 5 + 0.35 * t ** 8;
			stations.push({
				centre: at(t),
				across,
				up: Vector3.Cross(tangent, across),
				width: 0.0078 * flare,
				depth: 0.014 - 0.004 * t
			});
		}
		const bar = sweep(`spoke ${side}`, scene, stations, 0.3);
		bar.material = spokeCarbon;
		return bar;
	};

	// The hub the spokes grow from.
	const hubProfile: ProfilePoint[] = [
		[0.03, -0.05],
		[0.056, -0.05],
		...arc([0.056, -0.04], 0.01, -Math.PI / 2, 0, 5),
		[0.066, -0.012],
		[0.084, -0.002],
		[0.084, 0.008],
		[0.03, 0.008],
		[0.03, -0.05]
	];
	const hub = revolve('hub', scene, hubProfile, { segments });
	hub.material = finishFor(build, 'anodised', lengthOf(hubProfile));

	// The axle, which closes the bore through the hub and the nut. Behind the upright it steps
	// down to a threaded end. It is hollow, and a plug is screwed into its end, below the face.
	const [SHOULDER, END, THREAD] = [0.093, 0.111, 0.022];
	const [HOLLOW, RECESS] = [0.0125, 0.005];
	const axleProfile: ProfilePoint[] = [
		[0.03, -0.06],
		[0.03, SHOULDER],
		[THREAD, SHOULDER],
		...thread(THREAD, SHOULDER, END - 0.0015, 0.002),
		[THREAD - 0.0015, END],
		[HOLLOW + 0.001, END],
		[HOLLOW, END - 0.001],
		[HOLLOW, END - RECESS]
	];
	const axle = revolve('axle', scene, axleProfile, { segments });
	axle.material = finishFor(build, 'stainless', lengthOf(axleProfile));
	const axlePlug = fastener('axle plug', scene, [circle(HOLLOW, 0), ...socket(0.005, 0, 0.006)]);
	axlePlug.position.z = END - RECESS;
	axlePlug.material = finish.black;
	// Its thread and the torque for its nut are etched around its end.
	const axleMark = stamped(build, 'axle mark', 'stainless', 'M44 x 2.0   ·   480 Nm', [THREAD - 0.0024, HOLLOW + 0.0018], END, {
		height: 0.0022
	});

	// On the thread, a lock nut on a hardened washer, and across them all a stripe of lacquer:
	// from the axle's end, over the nut and the washer, onto the upright. Its heights are from the
	// shoulder the washer lies on.
	const [AXLE_WASHER, WASHER_OUT] = [0.002, 0.0395];
	const AXLE_NUT = { flat: 0.0275, height: 0.0125, bore: THREAD, flange: 0.0375 };
	const axleWasher = washer('axle washer', scene, WASHER_OUT, AXLE_WASHER);
	axleWasher.position.z = SHOULDER;
	axleWasher.material = finish.stainless;
	const axleNut = lockNut('axle nut', scene, AXLE_NUT);
	axleNut.position.z = SHOULDER + AXLE_WASHER;
	axleNut.material = finish.plated;
	const axleStripe = witness(
		'axle nut stripe',
		scene,
		[
			[0.0162, END - SHOULDER],
			[THREAD - 0.0015, END - SHOULDER],
			[THREAD + 0.0002, END - SHOULDER - 0.0015],
			[THREAD + 0.0002, AXLE_WASHER + AXLE_NUT.height],
			...lockNutStroke(AXLE_NUT).map(([out, along]): ProfilePoint => [out, along + AXLE_WASHER]),
			[WASHER_OUT - 0.0006, AXLE_WASHER],
			[WASHER_OUT, AXLE_WASHER - 0.0006],
			[WASHER_OUT, 0],
			[WASHER_OUT + 0.002, 0]
		],
		0.0034
	);
	axleStripe.position.z = SHOULDER;
	axleStripe.material = finish.marker;
	// A point of the nut is at angle 0, and the stripe runs down between two. It crosses the
	// writing on the axle's end where that breaks, at angle 0.
	const STRIPE_TURN = -0.9;
	axleMark.rotation.z = axleStripe.rotation.z = STRIPE_TURN;
	axleNut.rotation.z = STRIPE_TURN + TURN / 24;

	// The single nut that holds the wheel on, in titanium. It is built standing on the hub, and
	// then turned to face out of the wheel. Around its side twelve flutes are milled for the
	// socket that tightens it, each with a ball-ended cutter that runs out at both ends. The bevel
	// between its side and its face is engraved, and has a band to itself.
	const [FOOT, FACE] = [-0.046, -0.078];
	const [SIDE, FLUTES, CUTTER, FLUTE_DEPTH] = [0.041, 12, 0.004, 0.002];
	const BEVEL: [ProfilePoint, ProfilePoint] = [
		[0.034, FACE],
		[SIDE, FACE + 0.007]
	];
	/** How deep a flute is at an angle about the nut. */
	const fluted = (angle: number) => {
		const pitch = TURN / FLUTES;
		const from = (Math.abs((((angle % pitch) + pitch) % pitch) - pitch / 2) * SIDE) / CUTTER;
		return from < 1 ? Math.max(CUTTER * Math.sqrt(1 - from * from) - (CUTTER - FLUTE_DEPTH), 0) : 0;
	};
	/** A ring of the side, this far up it from the hub, where the flutes are `deep`, from 0 to 1. */
	const side = (up: number, deep: number) => (angle: number): [number, number] => [SIDE - deep * fluted(angle), up];
	// Across its face, between the flutes, twelve slots are milled for the clip that locks it, each
	// open to the bore. A slot's walls fall on the divisions around the nut.
	const [SLOT_DEPTH, SLOT_HALF] = [0.003, 0.19];
	const HEIGHT = FOOT - FACE;
	/** A ring of the face, on the floor of a slot where one is milled, and on the face elsewhere. */
	const slotted = (out: number, floor: number) => (angle: number): [number, number] => {
		const pitch = TURN / FLUTES;
		const from = Math.abs(angle - Math.round(angle / pitch) * pitch) / pitch;
		return from < SLOT_HALF ? [floor, HEIGHT - SLOT_DEPTH] : [out, HEIGHT];
	};
	const titanium = [0.42, 0.39, 0.36] as const;
	const nutParts = [
		fastener(
			'centre lock',
			scene,
			[
				circle(0.047, 0),
				circle(0.047, 0.004),
				circle(SIDE, 0.01),
				side(0.0105, 0),
				side(0.0115, 0.7),
				side(0.013, 1),
				side(0.0215, 1),
				side(0.023, 0.7),
				side(0.024, 0),
				circle(SIDE, 0.025)
			],
			24 * FLUTES
		),
		fastener(
			'centre lock face',
			scene,
			[
				circle(BEVEL[0][0], HEIGHT),
				circle(0.0328, HEIGHT),
				slotted(0.0323, 0.0323),
				// The bore falls away at one in two, and a slot's floor runs out onto it.
				slotted(0.02, 0.02 - SLOT_DEPTH / 2),
				circle(0.014, HEIGHT - 0.012)
			],
			24 * FLUTES
		)
	];
	for (const part of nutParts) {
		part.rotation.x = Math.PI;
		part.position.z = FOOT;
		part.material = finish.titanium;
	}

	const engraved = letteredBand(build, 'centre lock bevel', ...BEVEL);
	const { context } = engraved.sheet;
	const shade = (metal: readonly number[], by: number) =>
		`rgb(${metal.map((part) => Math.round(255 * (part * by) ** (1 / 2.2))).join(' ')})`;
	context.fillStyle = shade(titanium, 1);
	context.fillRect(0, 0, engraved.sheet.width, engraved.sheet.height);
	// A laser leaves the metal dark where it has written.
	context.fillStyle = shade(titanium, 0.12);
	for (const u of [0.25, 0.75]) {
		letter(engraved.sheet, 'MESOTES  ·  CENTRE LOCK  ·  600 Nm', {
			at: [u, 0.5],
			height: 0.0036,
			family: LETTERS,
			weight: 700,
			spacing: 0.2,
			turned: true
		});
	}
	engraved.band.material = material(scene, 'engraved titanium', {
		colour: [1, 1, 1],
		picture: dataTexture(scene, texelsOf(engraved.sheet), engraved.sheet.width, engraved.sheet.height, true),
		metallic: 1,
		roughness: 0.28,
		brushed: 0.5
	});

	// The clip that locks the nut: a ring of spring wire sprung into the bore, with an ear at
	// each end that lies in a slot and goes into the slot's end. It is given where it lies, from
	// one ear round to the other, as how far from the axle, the angle about it, and how far below
	// the nut's face.
	const [WIRE, RING, EAR] = [0.0011, 0.0163, TURN / FLUTES];
	const [LAID, SPRUNG] = [SLOT_DEPTH - WIRE, 0.0046];
	const clipped: number[][] = [
		[0.0328, EAR, LAID],
		[0.027, EAR, LAID],
		[0.021, EAR, LAID],
		[0.0182, EAR + 0.07, LAID + 0.0012],
		...Array.from({ length: 23 }, (_, step) => [RING, EAR + 0.26 + (step / 22) * (TURN - 2 * EAR - 0.52), SPRUNG]),
		[0.0182, -EAR - 0.07, LAID + 0.0012],
		[0.021, -EAR, LAID],
		[0.027, -EAR, LAID],
		[0.0328, -EAR, LAID]
	];
	const clip = tube(
		'centre lock clip',
		scene,
		Curve3.CreateCatmullRomSpline(
			clipped.map(([out, angle, below]) => new Vector3(out * Math.cos(angle), out * Math.sin(angle), FACE + below)),
			4
		).getPoints(),
		WIRE
	);
	// Its ears are in the two lowest slots.
	clip.rotation.z = -Math.PI / 2;
	clip.material = finish.stainless;

	// The cap in the nut's bore, with the maker's mark: a ring about a dot. Its picture runs from
	// the middle of the cap to its edge.
	const CAP = 0.0146;
	const mark = createSheet(4, 256, () => 1, 1);
	mark.context.fillStyle = 'rgb(20 20 22)';
	mark.context.fillRect(0, 0, 4, 256);
	mark.context.fillStyle = 'rgb(214 214 218)';
	for (const [from, to] of [
		[0, 0.0022],
		[0.0062, 0.0082]
	]) {
		mark.context.fillRect(0, (from / CAP) * 256, 4, ((to - from) / CAP) * 256);
	}
	const cap = revolve(
		'centre cap',
		scene,
		[
			[0, -0.0685],
			[CAP, -0.0685]
		],
		{ segments }
	);
	const marked = dataTexture(scene, texelsOf(mark), 4, 256, true);
	// The middle of the cap and its edge are not neighbours.
	marked.wrapV = Texture.CLAMP_ADDRESSMODE;
	cap.material = material(scene, 'centre cap', {
		colour: [1, 1, 1],
		picture: marked,
		metallic: 1,
		roughness: 0.22,
		clearCoat: 0.03
	});

	// The valve, through the barrel between two pairs of spokes, leaning out to be reached: a
	// rubber seat against the barrel, a nut that clamps it there, the threaded stem, and a knurled
	// cap. Each is built along the axle, pointing out of the wheel, and leant as the others are.
	const KNURLS = 20;
	const knurled = (up: number) => (angle: number): [number, number] => [
		0.0046 - 0.0004 * Math.abs(Math.sin((KNURLS * angle) / 2)),
		up
	];
	const valveNut = nut('valve nut', scene, 0.0055, 0.004, 0.0038);
	const valveCap = fastener(
		'valve cap',
		scene,
		[circle(0.0038, 0), circle(0.0046, 0.0008), knurled(0.0016), knurled(0.0105), circle(0.0038, 0.012), circle(0, 0.012)],
		4 * KNURLS
	);
	for (const [part, foot] of [
		[valveNut, -0.0028],
		[valveCap, -0.0215]
	] as const) {
		part.rotation.x = Math.PI;
		part.position.z = foot;
		part.bakeCurrentTransformIntoVertices();
	}
	const valveSeat = revolve(
		'valve seat',
		scene,
		[
			[0.0045, -0.0028],
			[0.0072, -0.0028],
			[0.0084, -0.0012],
			[0.0084, 0.002]
		],
		{ segments: 24 }
	);
	const valveStem = revolve('valve stem', scene, thread(0.0038, -0.0215, -0.0068, 0.0008), { segments: 24 });
	[valveSeat.material, valveNut.material, valveStem.material, valveCap.material] = [
		finish.rubber,
		finish.plated,
		finish.stainless,
		finish.anodised
	];
	const valve = [valveSeat, valveNut, valveStem, valveCap];
	for (const part of valve) {
		part.rotation.y = Math.PI / 3;
		part.position.set(0.2335, 0, -0.09);
		part.bakeCurrentTransformIntoVertices();
		part.rotation.z = Math.PI / 2 + TURN / 10;
	}

	/**
	 * A patch that lies on a face turned about the axle and looking in at it: `radius` from the
	 * axle, from `back` to `front` along it, and `length` around it from the angle `from`. With it,
	 * a sheet that covers it once, and the scale that lays a texture made from the sheet over it.
	 */
	const patch = (name: string, radius: number, [back, front]: number[], length: number, from: number, texels: number) => {
		const turn = length / (TURN * radius);
		const mesh = revolve(
			name,
			scene,
			[
				[radius, back],
				[radius, front]
			],
			{ segments, turn, from }
		);
		const sheet = createSheet(texels, Math.round((texels * (back - front)) / length), () => length, back - front);
		return { mesh, sheet, uScale: 1 / turn };
	};

	// Weights are stuck to the bore to balance the wheel with its tyre on: a strip of steel ones
	// on foam tape, five grams each, bent to the bore between two pairs of spokes. Each says what
	// it weighs.
	const [TAPE, WEIGHT, WEIGHT_LENGTH, WEIGHT_GAP, WEIGHTS] = [0.0008, 0.0036, 0.019, 0.0007, 4];
	const [WEIGHT_BACK, WEIGHT_FRONT, WEIGHT_EDGE] = [-0.041, -0.055, 0.0006];
	const crown = BORE - TAPE - WEIGHT;
	const weight = revolve(
		'balance weight',
		scene,
		[
			[BORE - TAPE, WEIGHT_FRONT],
			[BORE - TAPE, WEIGHT_BACK],
			[crown + WEIGHT_EDGE, WEIGHT_BACK],
			[crown, WEIGHT_BACK - WEIGHT_EDGE],
			[crown, WEIGHT_FRONT + WEIGHT_EDGE],
			[crown + WEIGHT_EDGE, WEIGHT_FRONT],
			[BORE - TAPE, WEIGHT_FRONT]
		],
		{ segments, turn: WEIGHT_LENGTH / (TURN * BORE) }
	);
	weight.material = finish.plated;
	const weighed = patch(
		'balance weight mark',
		crown - PROUD,
		[WEIGHT_BACK - WEIGHT_EDGE, WEIGHT_FRONT + WEIGHT_EDGE],
		(WEIGHT_LENGTH * crown) / BORE,
		0,
		quality.textureSize / 8
	);
	weighed.sheet.context.fillStyle = 'rgb(255 255 255)';
	letter(weighed.sheet, '5g', { at: [0.5, 0.5], height: 0.0052, family: LETTERS, weight: 800 });
	const pressed = dataTexture(
		scene,
		normalsFromHeights(heightsOf(weighed.sheet), weighed.sheet.width, weighed.sheet.height, -3),
		weighed.sheet.width,
		weighed.sheet.height
	);
	pressed.uScale = weighed.uScale;
	const marked5g = finish.plated.clone('balance weight mark');
	marked5g.bumpTexture = pressed;
	weighed.mesh.material = marked5g;
	const weightPitch = (WEIGHT_LENGTH + WEIGHT_GAP) / BORE;
	const weightsFrom = -Math.PI / 2 - (WEIGHTS * weightPitch) / 2;
	const weights = [weight, weighed.mesh].flatMap((part) =>
		copies(
			part,
			Array.from({ length: WEIGHTS }, (_, index) => weightsFrom + index * weightPitch),
			(copy, angle) => (copy.rotation.z = angle)
		)
	);
	const tape = revolve(
		'balance weight tape',
		scene,
		[
			[BORE, WEIGHT_FRONT],
			[BORE, WEIGHT_BACK],
			[BORE - TAPE, WEIGHT_BACK],
			[BORE - TAPE, WEIGHT_FRONT],
			[BORE, WEIGHT_FRONT]
		],
		{ segments, turn: (WEIGHTS * weightPitch - WEIGHT_GAP / BORE) / TURN, from: weightsFrom }
	);
	tape.material = finish.rubber;

	// The maker's label, stuck in the bore between the next two pairs of spokes: what the rim is,
	// what it may carry, and its number, which is also in the bars beside it.
	const LABEL = [0.058, 0.026];
	const labelled = patch('rim label', BORE - PROUD, [-0.022, -0.022 - LABEL[1]], LABEL[0], -Math.PI / 2 + TURN / 5 - LABEL[0] / BORE / 2, quality.textureSize / 2);
	const { context: label, width: labelWidth, height: labelHeight } = labelled.sheet;
	label.fillStyle = 'rgb(20 20 22)';
	label.fillRect(0, 0, labelWidth, labelHeight);
	label.fillStyle = 'rgb(222 222 216)';
	const say = (text: string, u: number, v: number, capital: number, weight: number) =>
		letter(labelled.sheet, text, { at: [u, v], height: capital, family: LETTERS, weight, spacing: 0.12 });
	say('MESOTES  CF-R20', 0.4, 0.2, 0.0034, 900);
	say('20 x 9.5J   ET 45   CENTRE LOCK', 0.4, 0.44, 0.0019, 600);
	say('MAX LOAD 775 kg   MAX 350 kPa', 0.4, 0.63, 0.0019, 600);
	say('S/N  CF20-0302-0147   24/26', 0.4, 0.82, 0.0019, 600);
	// The bars: each as wide as the number says, and a clear one after it.
	const BARS = '31121322112313211231221312113';
	let bar = 0.815 * labelWidth;
	for (const wide of BARS) {
		const across = (Number(wide) * 0.0006 * labelWidth) / LABEL[0];
		label.fillRect(bar, 0.12 * labelHeight, across, 0.76 * labelHeight);
		bar += across + (0.0006 * labelWidth) / LABEL[0];
	}
	const printed = dataTexture(scene, texelsOf(labelled.sheet), labelWidth, labelHeight, true);
	printed.uScale = labelled.uScale;
	labelled.mesh.material = material(scene, 'rim label', { colour: [1, 1, 1], picture: printed, metallic: 0, roughness: 0.5 });

	const parts: AbstractMesh[] = [
		barrel,
		bore,
		...around(spoke(1), 5, Math.PI / 2),
		...around(spoke(-1), 5, Math.PI / 2),
		hub,
		axle,
		axlePlug,
		axleMark,
		axleWasher,
		axleNut,
		axleStripe,
		...nutParts,
		engraved.band,
		clip,
		cap,
		...valve,
		...weights,
		tape,
		labelled.mesh
	];
	return parts;
}
