import { revolve } from '#lib/webgpu/geometry.ts';
import { material } from '#lib/webgpu/materials.ts';
import { chamfer, cut, fromAxis, join, meet, sculpt, slab, type Solid } from '#lib/webgpu/sculpt.ts';
import { EAR_BACK, LUG_ALONG, LUG_BACK, LUG_OUT, PLACE } from './caliper.ts';
import { capScrew, copies, nut, threadedEnd, TURN, washer, type Build } from './parts.ts';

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
		const eye = milled(fromAxis(x - end[0], y - end[1]) - 0.021, 0.053, EYE_BACK);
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
	solid = Math.min(solid, arm(armOutline(x, y, STEERING, 0.024, 0.016), 0.07, 0.094));
	// The ears and the back of the housing are one flat plate.
	let plate = housing;
	for (const ear of EARS) plate = join(plate, armOutline(x, y, ear, 0.024, 0.017), 0.01);
	solid = Math.min(solid, Math.max(chamfer(plate, z - EAR_BACK, STEP), LUG_BACK - z));
	solid = cut(solid, pockets, 0);
	// The housing is bored out at the back, around the end of the axle and its nut.
	return chamfer(solid, Math.min(NUT_BORE - radius, z - 0.093), STEP);
};

/**
 * Builds the upright. `raised` is how far the first of the ring's screws stands off the ring, on
 * the foot of the brake line's bracket.
 */
export function createUpright({ scene, quality, finish }: Build, raised: number) {
	const block = sculpt(
		'upright',
		scene,
		upright,
		[-0.19, -0.21, 0.008],
		[0.16, 0.21, 0.118],
		quality.sculptCell
	);
	// Hard anodised: far darker than bare aluminium, and not as bright.
	block.material = material(scene, 'hard anodised', {
		colour: [0.1, 0.1, 0.108],
		metallic: 1,
		roughness: 0.42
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
	const screw = capScrew('bearing screw', scene, 0.005, 0.006);
	screw.material = finish.black;
	const screws = copies(screw, [0, 1, 2, 3, 4, 5], (copy, index) => {
		const angle = TURN / 12 + (index * TURN) / 6;
		copy.position.set(
			SCREWS * Math.cos(angle),
			SCREWS * Math.sin(angle),
			HOUSING_BACK + RETAINER + (index === 0 ? raised : 0)
		);
	});

	// On the pin of each joint, a washer and a nut, with the pin's threaded end through it. A joint
	// is given by where it is, and where the back of its arm lies.
	const WASHER = 0.002;
	const fastening = [
		washer('joint washer', scene, 0.0115, WASHER),
		nut('joint nut', scene, 0.008, 0.0085, 0.005),
		threadedEnd('joint pin', scene, 0.005, 0.0125, 0.0015)
	];
	[fastening[0].material, fastening[1].material, fastening[2].material] = [
		finish.stainless,
		finish.plated,
		finish.stainless
	];
	const joints: [end: number[], back: number][] = [
		[UPPER, EYE_BACK],
		[LOWER, EYE_BACK],
		[STEERING, 0.094]
	];
	const fastened = fastening.flatMap((part, layer) =>
		copies(part, joints, (copy, [[x, y], back]) => copy.position.set(x, y, back + (layer ? WASHER : 0)))
	);
	return [block, retainer, ...screws, ...fastened];
}
