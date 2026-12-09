import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { arc, revolve, sweep, type ProfilePoint, type Station } from '#lib/webgpu/geometry.ts';
import { createSheet, letter, texelsOf } from '#lib/webgpu/lettering.ts';
import { carbonFibre, material } from '#lib/webgpu/materials.ts';
import { carbonWeave, dataTexture } from '#lib/webgpu/textures.ts';
import { around, circle, fastener, letteredBand, LETTERS, nut, thread, TURN, washer, type Build } from './parts.ts';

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
	const inside: ProfilePoint[] = [outside[outside.length - 1], [0.23, 0.03], [0.23, -0.06], flange[0]];
	/** A turned part's carbon, with the weave at its own size along the part's profile. */
	const turnedCarbon = (name: string, profile: ProfilePoint[]) => {
		const length = profile
			.slice(1)
			.reduce((sum, [radius, along], index) => sum + Math.hypot(radius - profile[index][0], along - profile[index][1]), 0);
		return carbonFibre(scene, name, weave, [(0.235 * TURN) / WEAVE, length / WEAVE], SATIN);
	};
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
	const hub = revolve(
		'hub',
		scene,
		[
			[0.03, -0.05],
			[0.056, -0.05],
			...arc([0.056, -0.04], 0.01, -Math.PI / 2, 0, 5),
			[0.066, -0.012],
			[0.084, -0.002],
			[0.084, 0.008],
			[0.03, 0.008],
			[0.03, -0.05]
		],
		{ segments }
	);
	hub.material = finish.anodised;
	// The axle, which closes the bore through the hub and the nut. Behind the upright it steps
	// down to a threaded end, drilled at the centre it was turned on, with a nut on it, on a washer.
	const [SHOULDER, AXLE_WASHER, AXLE_NUT] = [0.093, 0.002, 0.011];
	const axle = revolve(
		'axle',
		scene,
		[
			[0.03, -0.06],
			[0.03, SHOULDER],
			[0.022, SHOULDER],
			...thread(0.022, SHOULDER, 0.1095, 0.002),
			[0.0195, 0.111],
			[0.008, 0.111],
			[0.004, 0.107],
			[0, 0.107]
		],
		{ segments }
	);
	axle.material = finish.stainless;
	const axleWasher = washer('axle washer', scene, 0.037, AXLE_WASHER);
	axleWasher.position.z = SHOULDER;
	axleWasher.material = finish.stainless;
	const axleNut = nut('axle nut', scene, 0.031, AXLE_NUT, 0.022);
	axleNut.position.z = SHOULDER + AXLE_WASHER;
	axleNut.material = finish.plated;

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

	const parts: AbstractMesh[] = [
		barrel,
		bore,
		...around(spoke(1), 5, Math.PI / 2),
		...around(spoke(-1), 5, Math.PI / 2),
		hub,
		axle,
		axleWasher,
		axleNut,
		...nutParts,
		engraved.band,
		cap,
		...valve
	];
	return parts;
}
