import { arc, meshFrom, revolve } from '#lib/webgpu/geometry.ts';
import { createSheet, letter, texelsOf } from '#lib/webgpu/lettering.ts';
import { material } from '#lib/webgpu/materials.ts';
import { chamfer, cut, fromAxis, join, meet, sculpt, slab, type Solid } from '#lib/webgpu/sculpt.ts';
import { dataTexture, milled } from '#lib/webgpu/textures.ts';
import { EAR_BACK, LUG_ALONG, LUG_BACK, LUG_OUT, PLACE } from './caliper.ts';
import {
	capScrew,
	copies,
	flangeNut,
	flangeNutStroke,
	LETTERS,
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
/** The housing of the wheel's bearing, and the bore in its back that the axle's nut is sunk in: how far each reaches from the axle. */
const [BEARING, NUT_BORE] = [0.062, 0.042];
/**
 * The ring that holds the bearing in, on the back of the housing: how thick it is, and how far from
 * the axle its six screws are. The first of them is a twelfth of a turn up from level, behind the axle.
 */
export const [RETAINER, SCREWS] = [0.003, (NUT_BORE + BEARING) / 2];
/** The back of the housing, which the ring lies on. */
export const HOUSING_BACK = EAR_BACK;
/** Where the backs of the arms to the suspension lie along the axle, and the backs of their eyes. */
const [ARM_BACK, EYE_BACK] = [0.098, 0.105];
/** An eye's radius. */
const EYE = 0.021;
/** The arm to the steering: half its width at the housing and at its end, and where its back lies. */
const [STEERING_ROOT, STEERING_END, STEERING_BACK] = [0.024, 0.016, 0.094];
/** The pocket milled in the back of each of those arms: where it begins and ends, from the axle. */
const POCKET = [BEARING + 0.017, JOINT_OUT - 0.031];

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
	const housing = radius - BEARING;
	// A part of it, by its outline and where its two faces lie along the axle. The faces are
	// flat, and a chamfer runs along their edges.
	const milled = (outline: number, near: number, far: number) =>
		chamfer(outline, slab(z - (near + far) / 2, (far - near) / 2), STEP);
	// An arm is cut around its outline to its own depth. So it leaves the housing in a fillet, the
	// cutter's radius, as seen along the axle, and its faces meet the housing's wall squarely.
	const arm = (outline: number, near: number, far: number) =>
		milled(join(housing, outline, 0.008), near, far);

	let solid = milled(housing, 0.018, EAR_BACK);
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
	// The housing is bored out at the back, around the end of the axle and its nut.
	return chamfer(solid, Math.min(NUT_BORE - radius, z - 0.093), STEP);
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
	// The code: a square of cells, with two solid edges for the scanner to find it by.
	const [CELLS, CODE] = [12, 0.0088];
	const [cellWide, cellHigh] = [(CODE / CELLS / WIDTH) * width, (CODE / CELLS / HEIGHT) * height];
	const [left, top] = [(0.0095 / WIDTH) * width - (CELLS / 2) * cellWide, height / 2 - (CELLS / 2) * cellHigh];
	for (let cell = 0; cell < CELLS * CELLS; cell++) {
		const [column, row] = [cell % CELLS, Math.floor(cell / CELLS)];
		const dark = column === 0 || row === CELLS - 1 || (column * 7 + row * 13 + column * row) % 3 === 0;
		if (dark) context.fillRect(left + column * cellWide, top + row * cellHigh, cellWide + 0.5, cellHigh + 0.5);
	}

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
	block.material = material(scene, 'hard anodised', {
		colour: [0.1, 0.1, 0.108],
		metallic: 1,
		roughness: 0.42,
		normal: milled(scene, PASSES, 0.6)
	});

	// A steel ring on the back of the housing holds the bearing in, under six socket screws.
	const [inner, outer, bevel] = [NUT_BORE + 0.0025, BEARING - 0.0025, 0.0006];
	const retainer = revolve(
		'bearing retainer',
		scene,
		[
			[outer, HOUSING_BACK],
			[outer, HOUSING_BACK + RETAINER - bevel],
			[outer - bevel, HOUSING_BACK + RETAINER],
			[inner + bevel, HOUSING_BACK + RETAINER],
			[inner, HOUSING_BACK + RETAINER - bevel],
			[inner, HOUSING_BACK]
		],
		{ segments: quality.segments }
	);
	retainer.material = finish.plated;
	const [SCREW, SCREW_HEIGHT] = [0.005, 0.006];
	const screw = capScrew('bearing screw', scene, SCREW, SCREW_HEIGHT);
	screw.material = finish.black;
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
	// the washer onto the arm, on the side away from the axle. A joint is given by where it is,
	// where the back of its arm lies, and how far from the pin that face is flat.
	const [WASHER, WASHER_OUT, PIN, PIN_OUT, KEY] = [0.002, 0.0115, 0.014, 0.005, 0.002];
	const JOINT_NUT = { flat: 0.0075, height: 0.0095, bore: PIN_OUT, flange: 0.0105 };
	const jointWasher = washer('joint washer', scene, WASHER_OUT, WASHER);
	const jointNut = flangeNut('joint nut', scene, JOINT_NUT);
	const jointPin = threadedEnd('joint pin', scene, PIN_OUT, PIN, 0.0015, KEY);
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
	const stripes = joints.map(([, , flat], index) => {
		const stripe = witness(
			`joint stripe ${index + 1}`,
			scene,
			[
				// It begins clear of the socket's mouth.
				[KEY * 1.3, WASHER + PIN],
				[PIN_OUT - 0.0014, WASHER + PIN],
				[PIN_OUT + 0.0001, WASHER + PIN - 0.0012],
				[PIN_OUT + 0.0001, WASHER + JOINT_NUT.height],
				...flangeNutStroke(JOINT_NUT).map(([out, along]): [number, number] => [out, along + WASHER]),
				[WASHER_OUT - 0.0006, WASHER],
				[WASHER_OUT, WASHER - 0.0006],
				[WASHER_OUT, 0],
				[Math.max(flat, WASHER_OUT), 0],
				[Math.max(flat, WASHER_OUT) + 0.003, -0.003]
			],
			0.0024
		);
		stripe.material = finish.marker;
		return stripe;
	});
	const fastened = [jointWasher, jointNut, jointMark, jointPin].flatMap((part) =>
		copies(part, joints, (copy, [[x, y], back]) => {
			copy.position.set(x, y, back + (part === jointWasher ? 0 : WASHER));
			// A point of the nut is at angle 0, and the stripe runs down between two. The writing on
			// the nut breaks at angle 0, and the stripe crosses it there.
			const away = Math.atan2(y, x);
			if (part === jointNut) copy.rotation.z = away + TURN / 24;
			if (part === jointMark) copy.rotation.z = away;
		})
	);
	joints.forEach(([[x, y], back], index) => {
		stripes[index].position.set(x, y, back);
		stripes[index].rotation.z = Math.atan2(y, x);
	});

	return [block, retainer, ...screws, ...fastened, ...stripes, ...createPlate(build)];
}
