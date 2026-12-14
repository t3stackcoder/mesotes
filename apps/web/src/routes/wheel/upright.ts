import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { arc, drilled, lattice, meshFrom, revolve, type ProfilePoint } from '@mesotes/webgpu/geometry';
import { createSheet, letter, texelsOf } from '@mesotes/webgpu/lettering';
import { material } from '@mesotes/webgpu/materials';
import { chamfer, cut, fromAxis, join, meet, sculpt, slab, type Solid } from '@mesotes/webgpu/sculpt';
import { dataTexture, milled } from '@mesotes/webgpu/textures';
import { BEARING, SEAL, SEAL_BACK } from './axle.ts';
import { EAR_BACK, LUG_ALONG, LUG_BACK, LUG_OUT, PLACE } from './caliper.ts';
import {
	along,
	capScrew,
	copies,
	finishFor,
	flangeNut,
	flangeNutStroke,
	GRAIN,
	lengthOf,
	LETTERS,
	piece,
	PROUD,
	spotFace,
	squareCode,
	stamped,
	threadedEnd,
	TURN,
	washer,
	witness,
	type Build
} from './parts.ts';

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

/** The chamfers milled on the upright are this big: more than a cube of the coarsest it is cut from. */
const STEP = 0.0045;
/** The two joints of the suspension, which have an eye each, and how far from the axle they are. */
const JOINTS = [UPPER, LOWER];
const JOINT_OUT = Math.hypot(UPPER[0], UPPER[1]);
/**
 * The housing of the wheel's bearings, and the bore that the axle's nut is sunk in, inside the
 * ring that holds the bearings in: how far each reaches from the axle.
 */
const [HOUSING, NUT_BORE] = [0.062, 0.042];
/**
 * That ring, on the back of the housing: how thick it is, and how far from the axle its six
 * screws are. The first of them is a twelfth of a turn up from level, behind the axle.
 */
export const [RETAINER, SCREWS] = [0.003, (NUT_BORE + HOUSING) / 2];
/** The front of the housing, behind the axle's flange, and its back, which the ring lies on. */
const HOUSING_FRONT = 0.024;
export const HOUSING_BACK = EAR_BACK;
/** The hole in the solid for the bearings and the seal is this much bigger all round than the bore, whose own skin lies inside it. */
const LINED = 0.0005;
/**
 * The housing's back is sunk in the solid for the ring's screws, under the face they go in at:
 * how far past the middle of a screw the sinking's floor reaches, and how deep it is.
 */
const [WELL, WELL_DEPTH] = [0.0034, 0.009];
/**
 * The hole through each ear, for the caliper's bolt, and the wider one that is cut in the solid
 * where it is, which is too coarse to keep the hole itself. The hole is in the faces laid on the
 * ear (see createUpright).
 */
const [EAR_HOLE, EAR_WELL] = [0.0065, 0.0078];
/** Where the backs of the arms to the suspension lie along the axle, and the backs of their eyes. */
const [ARM_BACK, EYE_BACK] = [0.098, 0.105];
/** An eye's radius. */
const EYE = 0.021;
/** The arm to the steering: half its width at the housing and at its end, and where its back lies. */
const [STEERING_ROOT, STEERING_END, STEERING_BACK] = [0.024, 0.016, 0.094];
/** The pocket milled in the back of each of those arms: where it begins and ends, from the axle. */
const POCKET = [HOUSING + 0.017, JOINT_OUT - 0.031];

/**
 * How far a point is outside the outline of one of the upright's arms, seen along the axle. The
 * arm runs from the axle out to `end`, and narrows from one half-width to another.
 */
const armOutline = (x: number, y: number, end: number[], from: number, to: number) => {
	const part = Math.min(
		Math.max((x * end[0] + y * end[1]) / (end[0] * end[0] + end[1] * end[1]), 0),
		1
	);
	return fromAxis(x - part * end[0], y - part * end[1]) - (from + part * (to - from));
};

/**
 * The upright, milled from one block: the housing of the wheel's bearing, an arm up and an arm
 * down to the suspension with an eye at the end of each, an arm forward to the steering, and an
 * ear behind each of the caliper's lugs.
 */
const upright: Solid = (x, y, z) => {
	const radius = fromAxis(x, y);
	const housing = radius - HOUSING;
	// A part of it, by its outline and where its two faces lie along the axle. The faces are
	// flat, and a chamfer runs along their edges.
	const milled = (outline: number, near: number, far: number) =>
		chamfer(outline, slab(z - (near + far) / 2, (far - near) / 2), STEP);
	// An arm is cut around its outline to its own depth. So it leaves the housing in a fillet, the
	// cutter's radius, as seen along the axle, and its faces meet the housing's wall squarely.
	const arm = (outline: number, near: number, far: number) =>
		milled(join(housing, outline, 0.008), near, far);

	let solid = milled(housing, HOUSING_FRONT, EAR_BACK);
	let pockets = Infinity;
	for (const end of JOINTS) {
		const outline = armOutline(x, y, end, 0.034, 0.02);
		const eye = milled(fromAxis(x - end[0], y - end[1]) - EYE, 0.053, EYE_BACK);
		solid = Math.min(solid, arm(outline, 0.06, ARM_BACK), eye);
		// The pocket keeps a wall along the arm's edges, and the cutter leaves its corners round.
		const along = (x * end[0] + y * end[1]) / JOINT_OUT;
		const pocket = meet(
			outline + 0.01,
			slab(along - (POCKET[0] + POCKET[1]) / 2, (POCKET[1] - POCKET[0]) / 2),
			0.008
		);
		pockets = Math.min(pockets, Math.max(pocket, ARM_BACK - 0.016 - z));
	}
	solid = Math.min(solid, arm(armOutline(x, y, STEERING, STEERING_ROOT, STEERING_END), 0.07, STEERING_BACK));
	// The ears and the back of the housing are one flat plate.
	let plate = housing;
	for (const ear of EARS) plate = join(plate, armOutline(x, y, ear, 0.024, 0.017), 0.01);
	solid = Math.min(solid, Math.max(chamfer(plate, z - EAR_BACK, STEP), LUG_BACK - z));
	solid = cut(solid, pockets, 0);
	// The housing is bored from the back for the bearings, as far as a shoulder that the front
	// one is pressed up to, and on through its front wall for the seal. What a boring bar leaves is
	// finer than the cubes, so the bore has a skin of its own (see createUpright).
	solid = cut(
		solid,
		Math.min(Math.max(radius - BEARING.outer - LINED, BEARING.at[0] - LINED - z), radius - SEAL - LINED),
		0
	);
	// The hole for one of the ring's screws is finer than the cubes. So the housing's back is sunk,
	// from the bore out, under the ring's seat, which has the holes (see createUpright). The
	// sinking widens from its floor to the edge of the chamfer round the housing's back: a land
	// left between the two would be narrower than a cube, and come out as a ridge.
	const [brink, lean] = [HOUSING - STEP, (HOUSING - STEP - SCREWS - WELL) / WELL_DEPTH];
	const sunk = (radius - brink + lean * (HOUSING_BACK - z)) / Math.hypot(1, lean);
	solid = cut(solid, Math.max(sunk, HOUSING_BACK - WELL_DEPTH - z), 0);
	for (const [earX, earY] of EARS) solid = cut(solid, fromAxis(x - earX, y - earY) - EAR_WELL, 0);
	return solid;
};

/**
 * The maker's plate, riveted to the back of the steering arm: anodised aluminium, etched with
 * what the part is, and a code that a scanner reads the same from.
 */
function createPlate({ scene, quality, finish }: Build) {
	const [WIDTH, HEIGHT, CORNER, THICK] = [0.046, 0.013, 0.0015, 0.0005];
	// It lies along the arm, its middle this far out from the axle.
	const OUT = 0.113;
	const sheet = createSheet(quality.textureSize / 2, quality.textureSize / 8, () => WIDTH, HEIGHT);
	const { context, width, height } = sheet;
	context.fillStyle = 'rgb(196 198 202)';
	context.fillRect(0, 0, width, height);
	context.fillStyle = 'rgb(22 22 24)';
	const write = (text: string, u: number, v: number, capital: number, weight: number) =>
		letter(sheet, text, { at: [u, v], height: capital, family: LETTERS, weight, spacing: 0.12 });
	write('MESOTES', 0.62, 0.24, 0.0024, 900);
	write('P/N  UPR-FL-0302     7075-T6', 0.62, 0.55, 0.0013, 600);
	write('S/N  0147     MADE 24/26', 0.62, 0.8, 0.0013, 600);
	squareCode(sheet, [0.0095 / WIDTH, 0.5], 0.0088);

	// A rectangle with round corners, looking up the axle. It is read from that side, where x
	// runs to the left, so its picture's u grows toward -x.
	const [positions, normals, uvs, indices]: number[][] = [[0, 0, THICK], [0, 0, 1], [0.5, 0.5], []];
	const STEPS = 4;
	for (let point = 0; point < 4 * (STEPS + 1); point++) {
		const corner = Math.floor(point / (STEPS + 1));
		const angle = ((corner + (point % (STEPS + 1)) / STEPS) * Math.PI) / 2;
		const x = (corner === 0 || corner === 3 ? 1 : -1) * (WIDTH / 2 - CORNER) + CORNER * Math.cos(angle);
		const y = (corner < 2 ? 1 : -1) * (HEIGHT / 2 - CORNER) + CORNER * Math.sin(angle);
		positions.push(x, y, THICK);
		normals.push(0, 0, 1);
		uvs.push(0.5 - x / WIDTH, 0.5 - y / HEIGHT);
		indices.push(0, point + 1, ((point + 1) % (4 * (STEPS + 1))) + 1);
	}
	const plate = meshFrom('maker plate', scene, positions, normals, uvs, indices);
	plate.material = material(scene, 'maker plate', {
		colour: [1, 1, 1],
		picture: dataTexture(scene, texelsOf(sheet), width, height, true),
		metallic: 1,
		roughness: 0.36
	});
	// A rivet through each end of it.
	const rivet = revolve(
		'plate rivet',
		scene,
		arc([0, THICK], 0.0013, 0, Math.PI / 2, 4).map(([out, along]): [number, number] => [out, THICK + (along - THICK) * 0.45]),
		{ segments: 16 }
	);
	rivet.material = finish.stainless;
	const reach = Math.hypot(STEERING[0], STEERING[1]);
	const place = (out: number): [number, number, number] => [
		(STEERING[0] / reach) * out,
		(STEERING[1] / reach) * out,
		STEERING_BACK
	];
	// It reads outward along the arm, from behind the wheel.
	plate.rotation.z = Math.atan2(-STEERING[1], -STEERING[0]);
	plate.position.set(...place(OUT));
	const rivets = copies(rivet, [-1, 1], (copy, side) =>
		copy.position.set(...place(OUT + side * (WIDTH / 2 - 0.0026)))
	);
	return [plate, ...rivets];
}

/**
 * Builds the upright. `raised` is how far the first of the ring's screws stands off the ring, on
 * the foot of the brake line's bracket.
 */
export function createUpright(build: Build, raised: number) {
	const { scene, quality, finish } = build;
	// A mill crossed every face of it in passes this far apart, and the anodising shows them.
	const [PASS, PASSES] = [0.0006, 64];
	const block = sculpt(
		'upright',
		scene,
		upright,
		[-0.19, -0.21, 0.008],
		[0.16, 0.21, 0.118],
		quality.sculptCell,
		PASS * PASSES
	);
	// Hard anodised: far darker than bare aluminium, and not as bright.
	const anodised = { colour: [0.1, 0.1, 0.108] as [number, number, number], metallic: 1, roughness: 0.42 };
	block.material = material(scene, 'hard anodised', { ...anodised, normal: milled(scene, PASSES, 0.6) });
	/**
	 * The same where a boring bar or a facing cutter has been, and not a mill: turned about the
	 * axle, in fine lines, on a face whose profile is `length` metres long. It is darker down a hole.
	 */
	const bored = (length: number) => {
		const lines = finish.lines.clone();
		lines.vScale = length / GRAIN;
		return material(scene, `bored ${length}`, { ...anodised, normal: lines, openness: true });
	};

	// A steel ring on the back of the housing holds the bearings in, under six socket screws. A
	// spigot on it goes down the bore as far as the rear bearing's outer race, and bears on it.
	// Its top is the first side of its profile, and its foot the eighth.
	const [outer, bevel] = [HOUSING - 0.0025, 0.0006];
	const [top, spigot] = [HOUSING_BACK + RETAINER, BEARING.at[1] + BEARING.width];
	const ring: ProfilePoint[] = [
		[outer - bevel, top],
		[NUT_BORE + bevel, top],
		[NUT_BORE, top - bevel],
		[NUT_BORE, spigot + bevel],
		[NUT_BORE + bevel, spigot],
		[BEARING.outer - bevel, spigot],
		[BEARING.outer, spigot + bevel],
		[BEARING.outer, HOUSING_BACK],
		[outer, HOUSING_BACK],
		[outer, top - bevel],
		[outer - bevel, top]
	];
	const screwHoles = { count: 6, first: TURN / 12, radius: 0.0027 };
	const retainer = drilled(
		'bearing retainer',
		scene,
		ring,
		{
			0: { ...screwHoles, at: outer - bevel - SCREWS, depth: RETAINER },
			7: { ...screwHoles, at: SCREWS - BEARING.outer, depth: 0 }
		},
		quality.segments
	);
	retainer.material = finishFor(build, 'plated', lengthOf(ring), true);
	// The housing is faced for the ring, and tapped for its screws. The face lies over the
	// sinking in the solid, and the holes go down into it. It ends at the chamfer round the
	// housing's back, and just covers the edge of it.
	const [FACED, BREAK] = [HOUSING - STEP + 0.0002, 0.0006];
	const seated: ProfilePoint[] = [
		[FACED, HOUSING_BACK + PROUD],
		[BEARING.outer + BREAK, HOUSING_BACK + PROUD]
	];
	// The bore, from that face to the front of the housing: the bearings' bore, the shoulder the
	// front bearing is pressed up to, a lip that the seal is pressed up to from the front, the
	// seal's bore, and the face round its mouth. Both of its mouths are broken. It is darker the
	// further down it is, as a hole this wide and half this deep would be.
	const LIP = SEAL - 0.0015;
	const lined: ProfilePoint[] = [
		seated[1],
		[BEARING.outer, HOUSING_BACK - BREAK],
		[BEARING.outer, BEARING.at[0]],
		[LIP, BEARING.at[0]],
		[LIP, SEAL_BACK],
		[SEAL, SEAL_BACK],
		[SEAL, HOUSING_FRONT + BREAK],
		[SEAL + BREAK, HOUSING_FRONT - PROUD],
		[SEAL + 0.007, HOUSING_FRONT - PROUD]
	];
	const deep = (HOUSING_BACK - HOUSING_FRONT) / 2;
	const shut = SEAL / Math.hypot(SEAL, deep);
	const bore = lattice(
		'upright bore',
		scene,
		quality.segments,
		lined.length,
		(row, column) => {
			const [radius, z] = lined[column];
			const angle = (row / quality.segments) * TURN;
			const down = Math.max(Math.min(z - HOUSING_FRONT, HOUSING_BACK - z), 0);
			return {
				position: [radius * Math.cos(angle), radius * Math.sin(angle), z],
				uv: [row / quality.segments, lengthOf(lined.slice(0, column + 1)) / lengthOf(lined)],
				openness: 1 + ((shut - 1) * down) / deep
			};
		},
		true
	);
	bore.material = bored(lengthOf(lined));
	const seat = drilled(
		'bearing retainer seat',
		scene,
		seated,
		{ 0: { ...screwHoles, radius: 0.0025, at: FACED - SCREWS, depth: WELL_DEPTH - 0.001, floor: true, sink: 0.0004 } },
		quality.segments
	);
	seat.material = bored(lengthOf(seated));
	// Each ear is faced bare where it is bolted: on its back, under the washer of the caliper's
	// bolt, and on its front, where the caliper's lug is drawn up to it. The hole through it is
	// with the face on its back.
	const earSeat = spotFace('ear seat', scene, 0.0118, EAR_HOLE, { depth: EAR_BACK - LUG_BACK, through: true });
	const earFace = spotFace('ear face', scene, 0.0138, EAR_HOLE);
	[earSeat.material, earFace.material] = [finish.faced, finish.aluminium];
	const earFaces = [earSeat, earFace].flatMap((part) =>
		copies(part, EARS, (copy, [x, y]) => {
			copy.position.set(x, y, part === earSeat ? EAR_BACK : LUG_BACK);
			if (part === earFace) copy.rotation.x = Math.PI;
		})
	);
	const [SCREW, SCREW_HEIGHT] = [0.005, 0.006];
	const screw = capScrew('bearing screw', scene, SCREW, SCREW_HEIGHT, { radius: 0.0025, length: RETAINER + 0.0075, pitch: 0.0008 });
	screw.material = finish.plated;
	// Its grade is stamped around its socket.
	const grade = stamped(build, 'bearing screw mark', 'black', '12.9', [SCREW * 0.88, SCREW * 0.66], SCREW_HEIGHT, {
		times: 3
	});
	const screws = [screw, grade].flatMap((part) =>
		copies(part, [0, 1, 2, 3, 4, 5], (copy, index) => {
			const angle = TURN / 12 + (index * TURN) / 6;
			copy.position.set(
				SCREWS * Math.cos(angle),
				SCREWS * Math.sin(angle),
				HOUSING_BACK + RETAINER + (index === 0 ? raised : 0)
			);
		})
	);

	// On the pin of each joint, a washer and a flange nut, with the pin's threaded end through it,
	// all of titanium, as the caliper's bolts are. The pin has a socket in its end for the key that
	// holds it while the nut is tightened. A stripe of lacquer runs from the pin over the nut and
	// the washer onto the arm, on the side away from the axle. It is cut where it crosses from one
	// part to the next, and each length stays on its own part. A joint is given by where it is,
	// where the back of its arm lies, and how far from the pin that face is flat.
	const [WASHER, WASHER_OUT, PIN, PIN_OUT, KEY] = [0.002, 0.0115, 0.014, 0.005, 0.002];
	const JOINT_NUT = { flat: 0.0075, height: 0.0095, bore: PIN_OUT, flange: 0.0105 };
	const jointWasher = washer('joint washer', scene, WASHER_OUT, WASHER, PIN_OUT + 0.0003);
	const jointNut = flangeNut('joint nut', scene, JOINT_NUT);
	// The pin stands out of the arm's own face, through the washer.
	const jointPin = threadedEnd('joint pin', scene, PIN_OUT, WASHER + PIN, 0.0015, KEY);
	jointWasher.material = jointNut.material = jointPin.material = finish.titanium;
	// The nut's maker, metal and thread are stamped around its face.
	const jointMark = stamped(
		build,
		'joint nut mark',
		'titanium',
		'MES  TI  M10 x 1.5',
		[JOINT_NUT.flat - 0.0002, PIN_OUT + 0.0007],
		JOINT_NUT.height
	);
	const joints: [end: number[], back: number, flat: number][] = [
		[UPPER, EYE_BACK, EYE - STEP],
		[LOWER, EYE_BACK, EYE - STEP],
		[STEERING, STEERING_BACK, STEERING_END - STEP]
	];
	const stripe = (name: string, stroke: ProfilePoint[]) => {
		const length = witness(`joint stripe on ${name}`, scene, stroke, 0.0024);
		length.material = finish.marker;
		return length;
	};
	const overNut = flangeNutStroke(JOINT_NUT).map(([out, along]): ProfilePoint => [out, along + WASHER]);
	const pinStripe = stripe('pin', [
		// It begins clear of the socket's mouth.
		[KEY * 1.3, WASHER + PIN],
		[PIN_OUT - 0.0014, WASHER + PIN],
		[PIN_OUT + 0.0001, WASHER + PIN - 0.0012],
		[PIN_OUT + 0.0001, WASHER + JOINT_NUT.height]
	]);
	const nutStripe = stripe('nut', [[PIN_OUT + 0.0001, WASHER + JOINT_NUT.height], ...overNut]);
	const washerStripe = stripe('washer', [
		overNut[overNut.length - 1],
		[WASHER_OUT - 0.0006, WASHER],
		[WASHER_OUT, WASHER - 0.0006],
		[WASHER_OUT, 0]
	]);
	const armStripes = joints.map(([, , flat], index) =>
		stripe(`arm ${index + 1}`, [
			[WASHER_OUT, 0],
			[Math.max(flat, WASHER_OUT), 0],
			[Math.max(flat, WASHER_OUT) + 0.003, -0.003]
		])
	);
	/** Sets a part of a joint where the joint is, with angle 0 on the side away from the axle, where the stripe is. */
	const atJoint = (part: AbstractMesh, [[x, y], back]: (typeof joints)[number]) => {
		part.position.set(x, y, back);
		part.rotation.z = Math.atan2(y, x);
	};
	const [jointWashers, jointNuts, jointPins] = [
		[jointWasher, washerStripe],
		[jointNut, jointMark, nutStripe],
		[jointPin, pinStripe]
	].map((parts) =>
		parts.flatMap((part) =>
			copies(part, joints, (copy, joint) => {
				atJoint(copy, joint);
				if (part === jointNut || part === jointMark) copy.position.z += WASHER;
				// A point of the nut is at angle 0, and the stripe runs down between two. The writing on
				// the nut breaks at angle 0, and the stripe crosses it there. The pin is as it was fitted.
				if (part === jointNut) copy.rotation.z += TURN / 24;
				if (part === jointPin) copy.rotation.z = 0;
			})
		)
	);
	armStripes.forEach((length, index) => atJoint(length, joints[index]));

	return {
		// The upright, with its plate and the pins of its joints. Each joint's washer and nut back off its pin.
		upright: [
			piece([block, seat, bore, ...earFaces, ...createPlate(build), ...jointPins, ...armStripes]),
			piece(jointWashers, along(0.03), [0.64, 0.82]),
			piece(jointNuts, along(0.055), [0.57, 0.79])
		],
		// The screws free the retaining ring before the rear bearing leaves the housing.
		retainer: [
			piece([retainer], along(0.305), [0.61, 0.93]),
			piece(screws, along(0.37), [0.53, 0.9])
		]
	};
}
