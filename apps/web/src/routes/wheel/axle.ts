import { arc, meshFrom, revolve, type ProfilePoint } from '@mesotes/webgpu/geometry';
import { letter, texelsOf } from '@mesotes/webgpu/lettering';
import { material } from '@mesotes/webgpu/materials';
import { LOCK_PITCH, NOSE, NUT_FOOT } from './playback.ts';
import { dataTexture, normalsFromHeights } from '@mesotes/webgpu/textures';
import {
	along,
	around,
	circle,
	copies,
	etched,
	fastener,
	finishFor,
	lengthOf,
	LETTERS,
	lockNut,
	lockNutStroke,
	patch,
	piece,
	ringsOf,
	PROUD,
	shade,
	socket,
	spotFace,
	squareCode,
	stamped,
	SURFACES,
	thread,
	TURN,
	turnedPart,
	washer,
	witness,
	written,
	type Build
} from './parts.ts';

/*
 * The stub axle the wheel turns on, and what it turns in: a hub forged in one piece with its
 * flange, two bearings in the upright with the spacers between them, and the seal before them.
 * The wheel is driven by five pegs in the flange, and held on by one nut on the axle's nose. A
 * nut on its tail draws it up into the bearings.
 *
 * What the wheel, the bell and the upright share with it is here: where each sits along the
 * axle, and how far from it.
 */

/** The journals the wheel's hub and the two bearings sit on: their radius. */
export const JOURNAL = 0.03;
/** Radius of the thread on the axle's nose. */
export const NOSE_THREAD = 0.028;
/** The back of the wheel's hub, which clamps the bell's crown to the flange. */
export const HUB_BACK = 0.004;
/** The pilot the bell's bore sits on: its radius. */
export const PILOT = 0.052;
/** Where the faces of the drive flange lie along the axle. */
export const FLANGE = [0.012, 0.021];
/**
 * The pegs that drive the wheel, pressed into the flange: how many, their radius, how far from
 * the axle they stand, the angle of the first, and where their noses are along the axle.
 */
export const PEGS = { count: 5, radius: 0.007, out: 0.068, first: Math.PI / 2, nose: -0.003 };
/** The collar a peg is pressed in up to: how far it reaches from the peg's middle, and how tall it and its chamfer are. */
export const PEG_COLLAR = [0.0082, 0.0018];
/** The two bearings: how far from the axle their outsides are, how wide each is, and where each begins along the axle. */
export const BEARING = { outer: 0.045, width: 0.016, at: [0.034, 0.077] };
/** The lip seal in the upright's front wall: how far from the axle its outside is, and where its back is along the axle. */
export const [SEAL, SEAL_BACK] = [0.04, BEARING.at[0] - 0.0005];
/** Where the bearings' journal ends at the tail's thread, and where the axle ends. */
export const [SHOULDER, END] = [0.093, 0.111];

/** The land the seal's lip runs on, and the thread on the tail: their radii. */
const [LAND, TAIL_THREAD] = [0.036, 0.022];
/** The axle is hollow, and a plug is screwed into each end of it, this far below the face. */
const [HOLLOW, RECESS] = [0.0125, 0.005];
/** The flange's lobes reach this far from the axle, and the corners of its faces are broken by this much. */
const [LOBE, BREAK] = [0.105, 0.0006];

export function createAxle(build: Build) {
	const { scene, quality, finish } = build;
	const { segments } = quality;
	const { blacked, ground, milled, turned, plated, rubber } = SURFACES;

	// Between the pegs the flange is scalloped: a cutter this big has gone in from its edge, and
	// left a lobe around each peg. A scallop is a tenth of a turn wide, as a lobe is.
	const CUTTER = 0.045;
	const cutterAt = LOBE * Math.cos(TURN / 20) + Math.sqrt(CUTTER ** 2 - (LOBE * Math.sin(TURN / 20)) ** 2);
	const flangeEdge = (angle: number) => {
		const pitch = TURN / PEGS.count;
		const from = angle - PEGS.first - pitch / 2;
		const across = cutterAt * Math.sin(from - Math.round(from / pitch) * pitch);
		if (Math.abs(across) >= CUTTER) return LOBE;
		return Math.min(LOBE, Math.sqrt(cutterAt * cutterAt - across * across) - Math.sqrt(CUTTER * CUTTER - across * across));
	};
	// The divisions around the forging: the corners of the scallops fall on them.
	const AROUND = 20 * Math.round(segments / 20);
	const [FRONT, BACK] = FLANGE;
	/** The face between the wheel's journal and the bell's pilot: the hub stops short of it. */
	const STEP = HUB_BACK + 0.0005;

	// One forging, from the plug in its nose to the shoulder its tail is turned down from. It is
	// blacked where it was turned, and bright where it was ground after: the journals, the pilot
	// and the seal's land. A groove is turned at every shoulder and where a thread runs out, for
	// the grinding wheel and the tool to run into, and the edge of every step is broken.
	const forging = turnedPart(
		build,
		'stub axle',
		[
			[
				blacked,
				ringsOf([
					[HOLLOW, NOSE + RECESS],
					// The mouth of the hollow is the centre the forging was turned between.
					[HOLLOW, NOSE + 0.0026],
					[HOLLOW + 0.0015, NOSE],
					[NOSE_THREAD - 0.0025, NOSE],
					...thread(NOSE_THREAD, NOSE + 0.0014, NUT_FOOT - 0.0036, LOCK_PITCH),
					[NOSE_THREAD - 0.0018, NUT_FOOT - 0.0031],
					[NOSE_THREAD - 0.0018, NUT_FOOT - 0.0014],
					[JOURNAL - 0.0012, NUT_FOOT - 0.0008],
					[JOURNAL, NUT_FOOT + 0.0004]
				])
			],
			[ground, ringsOf([[JOURNAL, HUB_BACK - 0.0022]])],
			[
				blacked,
				ringsOf([
					[JOURNAL - 0.0006, HUB_BACK - 0.0016],
					[JOURNAL - 0.0006, HUB_BACK - 0.0002],
					[JOURNAL + 0.0002, STEP],
					[PILOT - 0.0008, STEP],
					[PILOT, STEP + 0.0008]
				])
			],
			[ground, ringsOf([[PILOT, FRONT - 0.0018]])],
			[
				blacked,
				[
					...ringsOf([
						[PILOT - 0.0007, FRONT - 0.0012],
						[PILOT - 0.0007, FRONT],
						[0.08, FRONT]
					]),
					(angle) => [flangeEdge(angle) - BREAK, FRONT]
				]
			],
			// The scallops are milled, and the cutter's passes show around the flange's edge.
			[milled, [(angle) => [flangeEdge(angle), FRONT + BREAK], (angle) => [flangeEdge(angle), BACK - BREAK]]],
			[
				blacked,
				[
					(angle) => [flangeEdge(angle) - BREAK, BACK],
					// The flange runs into the seal's land in a fillet.
					...ringsOf([[0.08, BACK], ...arc([LAND + 0.004, BACK + 0.004], 0.004, -Math.PI / 2, -Math.PI, 5)])
				]
			],
			[ground, ringsOf([[LAND, BEARING.at[0] - 0.0004]])],
			[
				blacked,
				ringsOf([
					[LAND - 0.0004, BEARING.at[0]],
					[JOURNAL + 0.0008, BEARING.at[0]],
					[JOURNAL - 0.0006, BEARING.at[0] + 0.0006],
					[JOURNAL - 0.0006, BEARING.at[0] + 0.0018],
					[JOURNAL, BEARING.at[0] + 0.0024]
				])
			],
			[ground, ringsOf([[JOURNAL, SHOULDER - 0.0006]])],
			[
				blacked,
				ringsOf([
					[JOURNAL - 0.0006, SHOULDER],
					[TAIL_THREAD, SHOULDER]
				])
			]
		],
		AROUND
	);

	// The tail, behind the upright: a threaded end, turned bright. Its end is hollow as the nose is.
	const tailProfile: ProfilePoint[] = [
		[TAIL_THREAD, SHOULDER],
		...thread(TAIL_THREAD, SHOULDER, END - 0.0015, 0.002),
		[TAIL_THREAD - 0.0015, END],
		[HOLLOW + 0.001, END],
		[HOLLOW, END - 0.001],
		[HOLLOW, END - RECESS]
	];
	const tail = revolve('axle tail', scene, tailProfile, { segments });
	tail.material = finishFor(build, 'stainless', lengthOf(tailProfile));
	const plug = fastener('axle plug', scene, [circle(HOLLOW, 0), ...socket(0.005, 0, 0.006)]);
	plug.material = finish.black;
	const plugs = copies(plug, [END - RECESS, NOSE + RECESS], (copy, at) => {
		copy.position.z = at;
		if (at < 0) copy.rotation.x = Math.PI;
	});

	// Each thread and the torque for its nut are etched around the end it is on. The tail's is
	// dark on bright steel, and the nose's pale on black.
	const tailMark = stamped(build, 'axle mark', 'stainless', 'M44 x 2.0   ·   480 Nm', [TAIL_THREAD - 0.0024, HOLLOW + 0.0018], END, {
		height: 0.0022
	});
	const noseMark = etched(
		build,
		'axle nose mark',
		'black',
		'M56 x 2.0   ·   600 Nm',
		[
			[HOLLOW + 0.0035, NOSE],
			[NOSE_THREAD - 0.0045, NOSE]
		],
		{ height: 0.003, tone: 9 }
	);

	// What the forging is, is etched on the back of its flange, under a lobe: its maker and
	// number, the steel and the heat it was poured in, its own number, and that number again as a
	// code. The inspector's dot of paint is beside it.
	const [MARK, MARK_LENGTH] = [[0.075, 0.059], 0.084];
	const markAt = PEGS.first + Math.PI;
	const marked = patch(
		build,
		'axle flange mark',
		MARK.map((out): ProfilePoint => [out, BACK + PROUD]),
		MARK_LENGTH,
		markAt - MARK_LENGTH / (MARK[0] + MARK[1]),
		quality.textureSize / 2
	);
	const { context } = marked.sheet;
	context.fillStyle = shade(blacked.colour);
	context.fillRect(0, 0, marked.sheet.width, marked.sheet.height);
	context.fillStyle = shade(blacked.colour, 9);
	const etch = (text: string, v: number, capital: number, weight: number) =>
		letter(marked.sheet, text, { at: [0.57, v], height: capital, family: LETTERS, weight, spacing: 0.12 });
	etch('MESOTES', 0.2, 0.003, 900);
	etch('P/N  HUB-FL-0302     300M  VAR', 0.5, 0.0017, 600);
	etch('HT 4417     S/N  0147     24/26', 0.78, 0.0017, 600);
	squareCode(marked.sheet, [0.1, 0.5], 0.0105, 1);
	const etching = dataTexture(scene, texelsOf(marked.sheet), marked.sheet.width, marked.sheet.height, true);
	etching.uScale = marked.uScale;
	marked.mesh.material = material(scene, 'axle flange mark', { colour: [1, 1, 1], picture: etching, metallic: 1, roughness: blacked.roughness });
	const dot = revolve(
		'axle inspection dot',
		scene,
		[
			[0.0028, 2 * PROUD],
			[0, 2 * PROUD]
		],
		{ segments: 24 }
	);
	dot.position.set(0.052 * Math.cos(markAt + 0.5), 0.052 * Math.sin(markAt + 0.5), BACK);
	dot.material = material(scene, 'inspection paint', { colour: [0.02, 0.2, 0.09], metallic: 0, roughness: 0.4 });

	// The pegs, blacked, each pressed into the flange up to a collar, with its nose turned off.
	// The flange is faced bright around each for its collar to bed on.
	const PEG_HEIGHT = FRONT - PEGS.nose;
	const peg = revolve(
		'drive peg',
		scene,
		[
			[PEG_COLLAR[0], 0],
			[PEG_COLLAR[0], PEG_COLLAR[1] - 0.0012],
			[PEGS.radius, PEG_COLLAR[1]],
			[PEGS.radius, PEG_HEIGHT - 0.001],
			[PEGS.radius - 0.001, PEG_HEIGHT],
			[0, PEG_HEIGHT]
		],
		{ segments: 32 }
	);
	peg.material = finish.black;
	const pegSeat = spotFace('drive peg seat', scene, PEG_COLLAR[0] + 0.0022, PEG_COLLAR[0]);
	pegSeat.material = finish.ground;
	const pegs = [peg, pegSeat].flatMap((part) => {
		// Both are built standing on a face that looks along the axle, and the flange's front looks the other way.
		part.rotation.x = Math.PI;
		part.position.set(PEGS.out, 0, FRONT);
		part.bakeCurrentTransformIntoVertices();
		return around(part, PEGS.count, PEGS.first);
	});

	// A bearing: two ground races, and between them at each face a rubber seal, set back half a
	// millimetre, with a lip that runs on the inner race. Its balls are sealed in for life and
	// never seen. It is built from its front face back.
	const { outer: OUTER, width: WIDE } = BEARING;
	const [RACE_IN, RACE_OUT, CORNER, SET_BACK] = [0.0337, 0.0412, 0.0006, 0.0005];
	const sealFace: ProfilePoint[] = [
		[RACE_IN + 0.0001, SET_BACK + 0.0002],
		[RACE_IN + 0.0005, SET_BACK - 0.00025],
		[RACE_IN + 0.0009, SET_BACK - 0.00025],
		[RACE_IN + 0.0013, SET_BACK],
		[RACE_OUT - 0.001, SET_BACK],
		[RACE_OUT - 0.0006, SET_BACK - 0.0002],
		[RACE_OUT - 0.0001, SET_BACK - 0.0002]
	];
	const bearing = turnedPart(
		build,
		'wheel bearing',
		[
			[
				ground,
				ringsOf([
					[JOURNAL + CORNER, 0],
					[RACE_IN - 0.0003, 0],
					[RACE_IN, 0.0003]
				])
			],
			[rubber, ringsOf(sealFace)],
			[
				ground,
				ringsOf([
					[RACE_OUT + 0.0003, 0],
					[OUTER - CORNER, 0],
					[OUTER, CORNER],
					[OUTER, WIDE - CORNER],
					[OUTER - CORNER, WIDE],
					[RACE_OUT + 0.0003, WIDE]
				])
			],
			[rubber, ringsOf(sealFace.map(([out, along]): ProfilePoint => [out, WIDE - along]).reverse())],
			[
				ground,
				ringsOf([
					[RACE_IN, WIDE - 0.0003],
					[RACE_IN - 0.0003, WIDE],
					[JOURNAL + CORNER, WIDE],
					[JOURNAL, WIDE - CORNER],
					[JOURNAL, CORNER],
					[JOURNAL + CORNER, 0]
				])
			]
		],
		segments
	);
	// What it is and who made it are etched round the face of its outer race, and moulded in its seal.
	const bearingMark = etched(
		build,
		'wheel bearing mark',
		'ground',
		'MESOTES   71912 CD / P4A   DB   60 x 90 x 16',
		[
			[RACE_OUT + 0.0007, 0],
			[OUTER - 0.0008, 0]
		],
		{ height: 0.0014 }
	);
	const sealMark = written(
		build,
		'wheel bearing seal mark',
		rubber,
		'71912 - 2RZ   ·   MESOTES',
		[
			[RACE_IN + 0.0018, SET_BACK],
			[RACE_OUT - 0.0014, SET_BACK]
		],
		{ times: 3, height: 0.0016, tone: 1.6, relief: 0.15 }
	);
	// The two are a matched pair, set back to back: the rear one is the front one turned round, so
	// that each shows its marked face. A "V" is etched across the outsides of both, as a pair is
	// marked, which comes to a point at the back of the rear one when they are in their order.
	const [front, rear] = [0, 1].map((second) =>
		[bearing, bearingMark, sealMark].map((part) => {
			const copy = second ? part.createInstance(`${part.name} 2`) : part;
			copy.position.z = second ? BEARING.at[1] + WIDE : BEARING.at[0];
			if (second) copy.rotation.x = Math.PI;
			return copy;
		})
	);
	const pairMark = material(scene, 'bearing pair mark', {
		colour: ground.colour.map((part) => part * 0.2) as [number, number, number],
		metallic: 1,
		roughness: 0.5
	});
	const [VEE_AT, VEE_SPREAD, VEE_LINE] = [0.4, 0.36, 0.0005];
	const vees = BEARING.at.map((from, index) => {
		const [positions, normals, uvs, indices]: number[][] = [[], [], [], []];
		for (const arm of [-1, 1]) {
			const first = positions.length / 3;
			for (const z of [from + CORNER, from + WIDE - CORNER]) {
				// An arm is this far round from the middle of the mark, by how far it is from the point.
				const off = (arm * VEE_SPREAD * (BEARING.at[1] + WIDE - z)) / OUTER;
				for (const side of [-1, 1]) {
					const angle = VEE_AT + off + (side * VEE_LINE) / OUTER;
					positions.push((OUTER + PROUD) * Math.cos(angle), (OUTER + PROUD) * Math.sin(angle), z);
					normals.push(Math.cos(angle), Math.sin(angle), 0);
					uvs.push(0, 0);
				}
			}
			indices.push(first, first + 1, first + 3, first, first + 3, first + 2);
		}
		const vee = meshFrom(`bearing pair mark ${index + 1}`, scene, positions, normals, uvs, indices);
		vee.material = pairMark;
		return vee;
	});

	// Between the bearings, a spacer on the axle between their inner races and one in the upright
	// between their outer: tubes, turned, with their ends ground to length. Each says how long it is.
	const SPACER = [BEARING.at[0] + WIDE, BEARING.at[1]];
	const spacer = (name: string, inner: number, outer: number, length: string) => {
		const [from, to] = SPACER;
		const tube = turnedPart(
			build,
			name,
			[
				[
					ground,
					ringsOf([
						[inner + CORNER, from],
						[outer - CORNER, from]
					])
				],
				[
					turned,
					ringsOf([
						[outer, from + CORNER],
						[outer, to - CORNER],
						[outer - CORNER, to]
					])
				],
				[ground, ringsOf([[inner + CORNER, to]])],
				[
					turned,
					ringsOf([
						[inner, to - CORNER],
						[inner, from + CORNER],
						[inner + CORNER, from]
					])
				]
			],
			segments
		);
		const mark = etched(
			build,
			`${name} mark`,
			'stainless',
			length,
			[
				[outer, from + 0.008],
				[outer, from + 0.0125]
			],
			{ times: 3, height: 0.0024 }
		);
		return [tube, mark];
	};
	const innerSpacer = spacer('inner spacer', JOURNAL, RACE_IN - 0.0002, '27.000  IN');
	const outerSpacer = spacer('outer spacer', RACE_OUT + 0.0003, OUTER - 0.0001, '27.004  OUT');

	// The lip seal in the upright's front wall keeps the road out of the bearings: a pressed
	// steel case, and moulded into it a rubber face and a lip that runs on the axle's land, drawn
	// onto it by a coiled spring. It is built from its front face back.
	const SEAL_AT = SEAL_BACK - 0.008;
	const [SPRING, SPRING_WIRE] = [LAND + 0.0019, 0.0008];
	const lipSeal = turnedPart(
		build,
		'axle seal',
		[
			[
				rubber,
				ringsOf([
					[LAND + 0.0011, 0.0008],
					[LAND + 0.0015, 0.0002],
					[SEAL - 0.0007, 0.0002]
				])
			],
			[
				plated,
				ringsOf([
					[SEAL - 0.0004, 0],
					[SEAL - 0.0003, 0],
					[SEAL, 0.0004],
					[SEAL, 0.0076],
					[SEAL - 0.0004, 0.008],
					[SEAL - 0.0012, 0.008],
					[SEAL - 0.0012, 0.0016]
				])
			],
			[
				rubber,
				ringsOf([
					[SEAL - 0.0016, 0.0012],
					[LAND + 0.0018, 0.0012],
					[LAND + 0.0018, 0.0042],
					// The groove its spring lies in.
					[LAND + 0.0011, 0.0046],
					[LAND + 0.0008, 0.0052],
					[LAND + 0.0011, 0.0058],
					[LAND + 0.0016, 0.0062],
					[LAND + 0.0014, 0.0068],
					[LAND + 0.0006, 0.0068],
					[LAND, 0.0058],
					[LAND + 0.0011, 0.0008]
				])
			]
		],
		segments
	);
	const spring = revolve('axle seal spring', scene, arc([SPRING, 0.0052], SPRING_WIRE, 0, TURN, 8), { segments });
	// Its coils: a crest and a hollow to each, half a millimetre apart, all the way round.
	const COILS = 32;
	const coils = dataTexture(
		scene,
		normalsFromHeights(Float32Array.from({ length: COILS * 4 }, (_, texel) => texel % 2), COILS, 4, 0.7),
		COILS,
		4
	);
	coils.uScale = Math.round((TURN * SPRING) / 0.0005 / (COILS / 2));
	spring.material = material(scene, 'axle seal spring', { colour: turned.colour, metallic: 1, roughness: turned.roughness, normal: coils });
	// Its size is moulded in its face.
	const lipSealMark = written(
		build,
		'axle seal mark',
		rubber,
		'72 x 80 x 8   ·   FKM',
		[
			[LAND + 0.0017, 0.0002],
			[SEAL - 0.0009, 0.0002]
		],
		{ times: 4, height: 0.0011, tone: 1.6, relief: 0.15 }
	);
	const seal = [lipSeal, spring, lipSealMark];
	for (const part of seal) part.position.z = SEAL_AT;

	// On the tail's thread, a lock nut on a hardened washer, and across them a stripe of lacquer:
	// from the axle's end, over the nut, onto the washer. It is cut where it crosses from one to
	// the next, and each length stays on its own part. Its heights are from the shoulder the
	// washer lies on.
	const [AXLE_WASHER, WASHER_OUT] = [0.002, 0.0395];
	const AXLE_NUT = { flat: 0.0275, height: 0.0125, bore: TAIL_THREAD, flange: 0.0375 };
	const axleWasher = washer('axle washer', scene, WASHER_OUT, AXLE_WASHER, TAIL_THREAD + 0.0005);
	axleWasher.position.z = SHOULDER;
	axleWasher.material = finish.stainless;
	const axleNut = lockNut('axle nut', scene, AXLE_NUT);
	axleNut.position.z = SHOULDER + AXLE_WASHER;
	axleNut.material = finish.plated;
	const overNut = lockNutStroke(AXLE_NUT).map(([out, along]): ProfilePoint => [out, along + AXLE_WASHER]);
	const strokes: ProfilePoint[][] = [
		[
			[0.0162, END - SHOULDER],
			[TAIL_THREAD - 0.0015, END - SHOULDER],
			[TAIL_THREAD + 0.0002, END - SHOULDER - 0.0015],
			[TAIL_THREAD + 0.0002, AXLE_WASHER + AXLE_NUT.height]
		],
		[[TAIL_THREAD + 0.0002, AXLE_WASHER + AXLE_NUT.height], ...overNut],
		[overNut[overNut.length - 1], [WASHER_OUT - 0.0006, AXLE_WASHER], [WASHER_OUT, AXLE_WASHER - 0.0006], [WASHER_OUT, 0]]
	];
	// A point of the nut is at angle 0, and the stripe runs down between two. It crosses the
	// writing on the axle's end where that breaks, at angle 0.
	const STRIPE_TURN = -0.9;
	const [axleStripe, nutStripe, washerStripe] = strokes.map((stroke, index) => {
		const stripe = witness(`axle nut stripe ${index + 1}`, scene, stroke, 0.0034);
		stripe.position.z = SHOULDER;
		stripe.rotation.z = STRIPE_TURN;
		stripe.material = finish.marker;
		return stripe;
	});
	tailMark.rotation.z = STRIPE_TURN;
	axleNut.rotation.z = STRIPE_TURN + TURN / 24;

	return {
		// The forging, with what is pressed into it, etched on it and painted on it.
		axle: [piece([forging, tail, ...plugs, tailMark, noseMark, marked.mesh, dot, ...pegs, axleStripe])],
		// What the upright holds. The seal comes out of its front, and the bearings out of its
		// back with their spacers, in the order they went in.
		bearings: [
			piece(seal, along(-0.05), [0.68, 0.87]),
			piece([...front, vees[0]], along(0.115), [0.78, 1]),
			piece(outerSpacer, along(0.17), [0.75, 0.98]),
			piece(innerSpacer, along(0.225), [0.72, 0.96]),
			piece([...rear, vees[1]], along(0.27), [0.69, 0.94])
		],
		fastening: [
			piece([axleWasher, washerStripe], along(0.425), [0.41, 0.89]),
			piece([axleNut, nutStripe], along(0.47), [0.36, 0.87])
		]
	};
}
