import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { arc, lattice, spline, type ProfilePoint } from '@mesotes/webgpu/geometry';
import { createSheet, heightsOf, letter, texelsOf, type Lettering } from '@mesotes/webgpu/lettering';
import { material } from '@mesotes/webgpu/materials';
import { dataTexture, grain, normalsFromHeights, turned } from '@mesotes/webgpu/textures';
import { LETTERS, piece, TURN, type Build } from './parts.ts';

/*
 * A 265/35 R20 track tyre, with a tread that is cut and not painted on: three grooves around it,
 * slots across its shoulders, and a bar in each groove that shows when it is worn out.
 */

/** The tyre's radius where nothing presses on it. */
export const TYRE_RADIUS = 0.347;
/**
 * How far the tyre is pressed in where it stands on the ground. The wheel is off the car and
 * carries its own weight and no more, so this is slight: enough to stand the tyre on a footprint
 * and not on a line.
 */
const SQUASH = 0.003;
/** The height of the axle above the ground. */
export const AXLE_HEIGHT = TYRE_RADIUS - SQUASH;

/**
 * From the bead on its seat, out from behind the rim's lip, to the crest of the rib that keeps a
 * kerb off the rim. The rib overhangs the lip, and the groove between them is in its shadow.
 */
const BEAD: ProfilePoint[] = [
	[0.256, -0.1],
	[0.2655, -0.1118],
	[0.2735, -0.1122],
	...arc([0.2815, -0.1288], 0.003, -2.855, -1.257, 6)
];
/** The rest of half the tyre's section, from the rib to the middle of the tread. */
const SECTION: ProfilePoint[] = [
	BEAD[BEAD.length - 1],
	[0.2885, -0.1298],
	[0.303, -0.1325],
	[0.318, -0.1305],
	[0.33, -0.1255],
	[0.3385, -0.119],
	[0.3432, -0.1105],
	[0.3455, -0.095],
	[0.3467, -0.05],
	[TYRE_RADIUS, 0]
];
/**
 * The bead, where the rim holds it: from the heel, where the sidewall leaves the rim's flange,
 * round it and along the seat to the toe.
 */
const BEAD_SEAT: ProfilePoint[] = [
	BEAD[1],
	[0.2585, -0.1113],
	[0.2556, -0.1104],
	[0.2549, -0.1075],
	[0.2543, -0.1045],
	[0.2544, -0.0945],
	[0.2549, -0.0931],
	[0.2558, -0.0926]
];
/**
 * The inside of half the tyre, from the bead's toe to under the middle of the tread. The tyre is
 * thickest at its bead and under its shoulder, and thinnest where its sidewall bends most.
 */
const LINER: ProfilePoint[] = [
	[0.262, -0.0965],
	[0.27, -0.1045],
	[0.28, -0.1135],
	[0.292, -0.1215],
	[0.305, -0.1255],
	[0.318, -0.1235],
	[0.327, -0.1175],
	[0.3315, -0.108],
	[0.3328, -0.095],
	[0.3336, -0.05],
	[0.334, 0]
];
/** The point of the section where the mould's sidewall plate met its tread ring, and the point where the tyre is widest. */
const [PARTING, WIDEST] = [4, 2];
const STEPS = 12;
/** That half of the section as a smooth line, with `STEPS` points to each stretch of it. */
const HALF = spline(SECTION, STEPS);

/**
 * The radius of the tyre's face at a place along the axle from the middle of the tread, and 0
 * beside the tyre: the outline that the ground under the wheel sees.
 */
export function outlineAt(along: number) {
	const across = -Math.abs(along);
	if (across < HALF[WIDEST * STEPS][1]) return 0;
	// The line's last point is the middle of the tread, give or take what arithmetic loses.
	const next = HALF.findIndex(([, at], point) => point > WIDEST * STEPS && at >= across - 1e-9);
	const [[lowRadius, low], [highRadius, high]] = [HALF[next - 1], HALF[next]];
	return lowRadius + ((across - low) / (high - low)) * (highRadius - lowRadius);
}
/** How far the parting line's ridge reaches over the edge of the tread. */
const RIDGE = 0.0012;
const RUBBER: [number, number, number] = [0.016, 0.016, 0.0167];
/** The roughness of rubber as it leaves its mould: smooth, with a dull sheen. */
const MOULDED = 0.62;

/** The radius at which the tyre comes out from behind the rim's lip. The rim holds it still below there. */
const [LIP] = BEAD[2];
/** The footprint's edge is rounded: the tyre leaves the ground over this much of its height. */
const EDGE = 0.0005;
/** The tyre is this much wider at the middle of its footprint, where its sidewalls bow out: a millimetre each side. */
const BOW = 0.0075;

/** How far the tyre's face is lifted where it would stand `below` the ground: onto it, and smoothly from nothing. */
const lifted = (below: number) => (below >= EDGE ? below : below <= -EDGE ? 0 : (below + EDGE) ** 2 / (4 * EDGE));

/**
 * Where a point of the tyre is once the wheel stands on the ground, which lies under the axle,
 * the way -y points. `face` is the radius of the tyre's uncut face at the point: the point's own
 * radius, unless it is down a cut in the tread.
 */
function standing([x, y, z]: number[], face: number): [number, number, number] {
	const radius = Math.hypot(x, y);
	const down = -y / radius;
	// The face is pressed flat against the ground, and what is cut into it goes up with it.
	const lift = lifted(face * down - AXLE_HEIGHT);
	// Over the footprint the sidewalls have less height to stand in, and bow outward: most
	// halfway up them, and not at all at the rim or at the tread's crown.
	const pressed = lifted(TYRE_RADIUS * down - AXLE_HEIGHT) / SQUASH;
	const up = Math.min(Math.max((radius - LIP) / (TYRE_RADIUS - LIP), 0), 1);
	return [x, y + lift, z * (1 + BOW * pressed * Math.sin(Math.PI * up))];
}

/** The lengths along a profile to each of its points, the last of them the whole length. */
const lengthsAlong = (profile: ProfilePoint[]) => {
	let length = 0;
	return profile.map(([radius, along], index) => {
		const before = profile[Math.max(index - 1, 0)];
		return (length += Math.hypot(radius - before[0], along - before[1]));
	});
};

/**
 * The two sidewalls, from the bead up to the parting line, with everything a tyre says about
 * itself raised on them. The inner one is the outer one's shape turned about, and says of itself
 * that it is the inner one. Both stand on the ground.
 */
function createSidewall({ scene, quality }: Build, base: ProfilePoint[]) {
	// The parting line is a ridge, and the sidewall ends under the edge of the tread, so that the
	// two meet without a gap however coarsely either is drawn.
	const [end, before] = [base[base.length - 1], base[base.length - 2]];
	const run = Math.hypot(end[0] - before[0], end[1] - before[1]);
	const [forward, out] = [
		[(end[0] - before[0]) / run, (end[1] - before[1]) / run],
		[(end[1] - before[1]) / run, -(end[0] - before[0]) / run]
	];
	const ridge = (along: number, proud: number): ProfilePoint => [
		end[0] + forward[0] * along + out[0] * proud,
		end[1] + forward[1] * along + out[1] * proud
	];
	const profile = [...base, ridge(0, 0.0006), ridge(RIDGE, 0.0006), ridge(RIDGE, -0.002)];

	const lengths = lengthsAlong(profile);
	const length = lengths[lengths.length - 1];
	/** How far up the profile, from 0 to 1, the sidewall has this radius. */
	const up = (radius: number) => {
		const next = profile.findIndex((point) => point[0] >= radius);
		const [low, high] = [profile[next - 1], profile[next]];
		const part = (radius - low[0]) / (high[0] - low[0]);
		return (lengths[next - 1] + part * (lengths[next] - lengths[next - 1])) / length;
	};
	const radiusAt = (v: number) => {
		const next = Math.max(lengths.findIndex((along) => along >= v * length), 1);
		const part = (v * length - lengths[next - 1]) / (lengths[next] - lengths[next - 1]);
		return profile[next - 1][0] + part * (profile[next][0] - profile[next - 1][0]);
	};

	// The lettering is written once and goes round twice, so it can be read from either side.
	const REPEATS = 2;
	/** The rubber of the sidewall that faces this way on the car, with its lettering moulded in. */
	const moulded = (side: 'OUTSIDE' | 'INSIDE') => {
		const sheet = createSheet(
			quality.textureSize * 2,
			quality.textureSize / 4,
			(v) => (TURN * radiusAt(v)) / REPEATS,
			length
		);
		const { context, width, height } = sheet;
		// A height of 1 is this far proud of the sidewall, and the shades of grey are parts of it.
		const PROUD = 0.0008;
		const grey = (level: number) => `rgb(${level * 255} ${level * 255} ${level * 255})`;
		const texels = (metres: number) => (metres / length) * height;
		// The texture runs the other way to the reading eye, so everything is written turned about.
		const write = (text: string, u: number, radius: number, style: Partial<Lettering> = {}) =>
			letter(sheet, text, {
				at: [u, up(radius)],
				height: 0.003,
				family: LETTERS,
				weight: 600,
				turned: true,
				...style
			});
		const ring = (radius: number, thickness: number) =>
			context.fillRect(0, up(radius) * height - texels(thickness) / 2, width, texels(thickness));

		// The maker's name, in letters filled with fine ribs as a mould cuts them.
		context.fillStyle = grey(1);
		write('MESOTES', 0.25, 0.2995, { height: 0.02, weight: 900, spacing: 0.16, lean: 0.16 });
		context.globalCompositeOperation = 'source-atop';
		context.fillStyle = grey(0.72);
		for (let rib = 0; rib < width; rib += 6) context.fillRect(rib, 0, 2, height);
		context.globalCompositeOperation = 'source-over';

		context.fillStyle = grey(0.8);
		write('APEX RS', 0.75, 0.3048, { height: 0.0105, weight: 800, spacing: 0.12, lean: 0.16 });
		write('265/35 ZR20 (99Y)', 0.75, 0.2925, { height: 0.0078, weight: 700, spacing: 0.08 });
		for (const u of [0, 1]) {
			write(side, u, 0.2995, { height: 0.006, weight: 800, spacing: 0.3 });
			// The week a tyre was made is moulded into the side that faces out, where it can be read.
			write(side === 'OUTSIDE' ? 'DOT M3S0 T35 2426' : 'DOT M3S0 T35', u, 0.3165);
		}
		write('RADIAL  TUBELESS', 0.5, 0.2995, { height: 0.005, weight: 700, spacing: 0.25 });

		context.fillStyle = grey(0.5);
		write('MAX LOAD 775 kg (1709 LBS)   MAX PRESS 350 kPa (51 PSI)', 0.25, 0.3165);
		write('TREAD 2 POLYESTER + 2 STEEL + 1 POLYAMIDE   SIDEWALL 2 POLYESTER', 0.75, 0.3165);
		write('TREADWEAR 180   TRACTION A   TEMPERATURE A', 0.5, 0.3165);
		for (const [radius, thickness] of [
			[0.3125, 0.0006],
			[0.3205, 0.0008]
		]) {
			ring(radius, thickness);
		}

		// A band of fine ribs under the shoulder, and in it the marks that point at the wear bars.
		const RIBS = 480;
		const [top, bottom] = [up(0.3275) * height, up(0.3222) * height];
		context.fillStyle = grey(0.4);
		for (let rib = 0; rib < RIBS; rib++) {
			context.fillRect((rib / RIBS) * width, bottom, width / RIBS / 2, top - bottom);
		}
		context.fillStyle = grey(0.9);
		for (const u of [1 / 6, 3 / 6, 5 / 6]) {
			const half = (0.003 / sheet.across(up(0.325))) * width;
			context.clearRect(u * width - half * 1.6, bottom, half * 3.2, top - bottom);
			context.beginPath();
			context.moveTo(u * width - half, bottom);
			context.lineTo(u * width + half, bottom);
			context.lineTo(u * width, top);
			context.fill();
		}

		const heights = heightsOf(sheet);
		// Use the clean mould, before the rubber grain. The albedo multiplier is
		// linear, with white reserved for lettering at full height.
		const lift = 1.32;
		const tones = new Uint8Array(width * height).fill(255);
		for (let y = 0; y < height; y += 2) {
			for (let x = 0; x < width; x += 2) {
				const i = y * width + x;
				const raised = (heights[i] + heights[i + 1] + heights[i + width] + heights[i + width + 1]) / 4;
				const at = y * width + 2 * x;
				tones.fill(Math.round(255 * (1 + (lift - 1) * raised) / lift), at, at + 3);
			}
		}
		const lettering = dataTexture(scene, tones, width / 2, height / 2);
		lettering.uScale = REPEATS;
		// Rubber is never quite smooth.
		for (let texel = 0; texel < heights.length; texel++) heights[texel] += Math.random() * 0.02;
		const relief = dataTexture(
			scene,
			normalsFromHeights(heights, width, height, texels(PROUD)),
			width,
			height
		);
		relief.uScale = REPEATS;
		return material(scene, `${side.toLowerCase()} sidewall rubber`, {
			colour: [RUBBER[0] * lift, RUBBER[1] * lift, RUBBER[2] * lift],
			picture: lettering,
			metallic: 0,
			roughness: MOULDED,
			mirrors: 0.5,
			normal: relief
		});
	};

	return (['OUTSIDE', 'INSIDE'] as const).map((side) => {
		const turned = side === 'OUTSIDE' ? 1 : -1;
		const sidewall = lattice(
			`${side.toLowerCase()} sidewall`,
			scene,
			quality.segments,
			profile.length,
			(row, column) => {
				const angle = (row / quality.segments) * TURN;
				const [radius, along] = profile[column];
				return {
					position: standing([radius * Math.cos(angle), turned * radius * Math.sin(angle), turned * along], radius),
					uv: [row / quality.segments, lengths[column] / length]
				};
			},
			true
		);
		sidewall.material = moulded(side);
		return sidewall;
	});
}

/** The grooves that run around the tread: where each is, measured across from the middle, and how wide. */
const GROOVES = [
	[-0.046, 0.01],
	[0.002, 0.0125],
	[0.05, 0.0125]
];
const GROOVE_DEPTH = 0.0065;
/** How far a groove's wall leans back from its foot to its lip. */
const DRAFT = 0.0012;
/** A wear bar stands this far below the tread's face: the least tread the law allows. */
const WEAR_BAR = 0.0016;
/** Where the tread's face ends and its shoulders begin, measured across from the middle. */
const SHOULDER = 0.108;
/**
 * A wall has a row or a column of points just under its lip, this part of the way down it. Without
 * one a wall would fade from the light of the tread's face to the dark of the cut's floor, where it
 * is truly as dark, and as smooth, as the floor from just under its lip.
 */
const UNDER = 0.15;
/** The roughness of the tread's face where the road has scrubbed it dull, and how far its streaks differ from that. */
const [SCRUBBED, STREAKED] = [0.78, 0.07];

/** A point along a slot: where it is across the tread, how deep the slot is there, and half its width. */
type Knot = [across: number, depth: number, half: number];

/** A slot's depth and half its width at a place across the tread, if it reaches there. */
function slotAt(slots: Knot[][], across: number) {
	for (const knots of slots) {
		for (let knot = 1; knot < knots.length; knot++) {
			const [from, to] = [knots[knot - 1], knots[knot]];
			if (across < from[0] - 1e-9 || across > to[0] + 1e-9) continue;
			const part = (across - from[0]) / (to[0] - from[0]);
			return { depth: from[1] + part * (to[1] - from[1]), half: from[2] + part * (to[2] - from[2]) };
		}
	}
}

/**
 * The tread, from one parting line over the crown to the other. Its lattice has a column at
 * every edge that runs around the tyre, and a row at every edge that runs across it, so each
 * groove and slot has true walls and the mesh spends nothing on the flat between them.
 */
function createTread({ scene }: Build, half: ProfilePoint[]) {
	const band = [...half, ...half.slice(0, -1).reverse().map(([radius, along]): ProfilePoint => [radius, -along])];
	const lengths = lengthsAlong(band);
	const middle = lengths[lengths.length - 1] / 2;
	/** The tread's uncut surface at a distance across from its middle, and the way it faces. */
	const surface = (across: number) => {
		const along = across + middle;
		const next = Math.min(Math.max(lengths.findIndex((length) => length >= along), 1), band.length - 1);
		const [from, to] = [band[next - 1], band[next]];
		const run = lengths[next] - lengths[next - 1];
		const part = (along - lengths[next - 1]) / run;
		return {
			radius: from[0] + part * (to[0] - from[0]),
			along: from[1] + part * (to[1] - from[1]),
			out: [(to[1] - from[1]) / run, -(to[0] - from[0]) / run]
		};
	};

	// The slots, in two sets that alternate around the tyre. The long ones cross each shoulder,
	// from the sidewall to short of the first groove on the outside and into the last groove on
	// the inside. The short ones notch the shoulders between them, and the two middle ribs.
	const edge = middle - 0.003;
	// A slot ends short of the tread's edge, in a wall this long that is steep enough to be in shadow.
	const END = 0.0015;
	const lip = (groove: number, side: number) => GROOVES[groove][0] + (side * GROOVES[groove][1]) / 2;
	const long: Knot[][] = [
		[
			[-edge, 0, 0.003],
			[-edge + END, 0.003, 0.003],
			[-SHOULDER, 0.0055, 0.0028],
			[-0.078, 0.0055, 0.002],
			[-0.066, 0, 0.0012]
		],
		[
			[lip(2, 1), 0.0055, 0.0022],
			[SHOULDER, 0.0055, 0.0026],
			[edge - END, 0.003, 0.0028],
			[edge, 0, 0.0028]
		]
	];
	const short: Knot[][] = [
		[
			[-edge, 0, 0.0025],
			[-edge + END, 0.0028, 0.0025],
			[-SHOULDER, 0.0045, 0.0022],
			[-0.097, 0, 0.001]
		],
		[
			[lip(0, 1), 0.004, 0.0016],
			[lip(0, 1) + 0.014, 0, 0.0007]
		],
		[
			[lip(2, -1) - 0.014, 0, 0.0007],
			[lip(2, -1), 0.004, 0.0016]
		],
		[
			[0.097, 0, 0.001],
			[SHOULDER, 0.0045, 0.0022],
			[edge - END, 0.0028, 0.0025],
			[edge, 0, 0.0025]
		]
	];

	// A column wherever a groove's wall or a slot changes, and enough between to follow the curve.
	const columns = [
		...GROOVES.flatMap(([centre, width]) =>
			[-1, 1].flatMap((side) => [0, UNDER, 1].map((below) => centre + side * (width / 2 - below * DRAFT)))
		),
		...[...long, ...short].flat().map(([across]) => across)
	];
	// The first and the last lie under the sidewalls' ridges.
	const start = middle - RIDGE;
	columns.push(-start, start);
	for (let across = -start; across <= start; ) {
		if (!columns.some((column) => Math.abs(column - across) < 0.002)) columns.push(across);
		across += Math.abs(across) > 0.104 ? 0.003 : 0.012;
	}
	columns.sort((a, b) => a - b);

	/**
	 * The groove at a place across the tread: how deep it is cut there, down its wall or on its
	 * floor, how deep its floor is, and half its width. All are 0 on the tread's face.
	 */
	const grooveAt = (across: number) => {
		for (const [centre, width] of GROOVES) {
			const down = (width / 2 - Math.abs(across - centre)) / DRAFT;
			if (down > 1e-6) return { depth: GROOVE_DEPTH * Math.min(down, 1), floor: GROOVE_DEPTH, half: width / 2 };
		}
		return { depth: 0, floor: 0, half: 0 };
	};

	// The blocks come in three lengths, in no order, as a real tread's do: blocks all of one
	// length would strike the road in one note.
	const PITCHES = 64;
	const stretch = Array.from({ length: PITCHES }, (_, pitch) => 1 + 0.12 * ((((pitch * 7919) % 13) % 3) - 1));
	const whole = stretch.reduce((sum, each) => sum + each, 0);
	const starts = [0];
	for (const each of stretch) starts.push(starts[starts.length - 1] + (each / whole) * TURN);

	// Twelve rows to a block. Each of a slot's two walls has a row at its lip, one just under the
	// lip, and one at its foot: each is some part of the way down the wall. Short slots sit where
	// the block begins and long ones halfway along it.
	const WALLS = [-1, 1].flatMap((side) => (side < 0 ? [0, UNDER, 1] : [1, UNDER, 0]).map((below) => [side, below]));
	const ROWS = ([[short, 0], [long, 0.5]] as [set: Knot[][], place: number][]).flatMap(([set, place]) =>
		WALLS.map(([side, below]) => ({ set, place, side, below }))
	);
	/** How far a slot's wall leans back, half the width of a slot that isn't there, and half the length of a wear bar. */
	const [LEAN, SHUT, BAR] = [0.0008, 0.002, 0.005];
	/** The slots cross the tread's face at a slant, and run straight down its shoulders. */
	const SLANT = Math.tan(Math.PI / 15);

	// What is true of a column all the way around the tyre.
	const down = columns.map((across) => ({
		across,
		...surface(across),
		groove: grooveAt(across),
		long: slotAt(long, across),
		short: slotAt(short, across),
		slant: SLANT * Math.min(Math.max(across, -SHOULDER), SHOULDER)
	}));

	const tread = lattice(
		'tread',
		scene,
		PITCHES * ROWS.length,
		columns.length,
		(row, column) => {
			const { across, radius, along, out, groove, slant, ...slots } = down[column];
			// The row past the last is the first again, a turn on.
			const block = Math.floor(row / ROWS.length);
			const [pitch, turns] = [block % PITCHES, Math.floor(block / PITCHES)];
			const { set, place, side, below } = ROWS[row % ROWS.length];
			const slot = set === long ? slots.long : slots.short;

			// How deep the foot of the wall is here, how deep the floor of the cut it stands in, and
			// half that cut's width.
			let { depth, floor, half } = groove;
			const slotted = slot !== undefined && slot.depth > depth;
			if (below && slotted) [depth, floor, half] = [slot.depth, slot.depth, slot.half];
			// Every eighth long slot's place in a groove is a wear bar, which rises from the groove's floor.
			if (below && set === long && groove.depth && pitch % 8 === 0) depth = Math.min(depth, GROOVE_DEPTH - WEAR_BAR);
			const sunk = groove.depth + below * (depth - groove.depth);

			// A slot's lip stands back from its wall by as much as the row under it is below it, so
			// the edge of a slot is a narrow bevel, as a mould leaves it, and not a knife's.
			const eased = !below && slotted ? UNDER * (slot.depth - groove.depth) : 0;
			const sideways =
				side * (Math.max((slot?.half ?? (groove.depth ? BAR : SHUT)) - below * LEAN, 0.0004) + eased);
			const angle =
				turns * TURN +
				starts[pitch] +
				place * (starts[pitch + 1] - starts[pitch]) +
				(sideways + slant) / TYRE_RADIUS;
			const cut = radius - sunk * out[0];
			return {
				position: standing([cut * Math.cos(angle), cut * Math.sin(angle), along - sunk * out[1]], radius),
				uv: [angle / TURN, (across + middle) / (2 * middle)],
				// The foot of a cut sees the sky through its mouth and nothing else, and so does its
				// wall from just under the lip.
				openness: floor > 0 ? half / Math.hypot(half, floor) : 1
			};
		},
		true
	);

	// The road scrubs the tread's face dull, in streaks that run around the tyre, each a little
	// duller or brighter than the next. The shoulders never meet the road and nor does the inside
	// of a cut, so they keep the sheen of the mould. The finish is a picture of how rough the tread
	// is: along it by how open a point is, and down it by the point's place across the tread.
	const [OPEN, ACROSS, STREAK] = [16, 256, 0.004];
	const ease = (part: number) => {
		const within = Math.min(Math.max(part, 0), 1);
		return within * within * (3 - 2 * within);
	};
	const streaks = Float32Array.from({ length: Math.ceil((2 * middle) / STREAK) + 1 }, Math.random);
	const rough = new Uint8Array(OPEN * ACROSS * 4).fill(255);
	for (let row = 0; row < ACROSS; row++) {
		const across = ((row + 0.5) / ACROSS) * 2 * middle;
		const [streak, part] = [Math.floor(across / STREAK), (across / STREAK) % 1];
		const scrubbed = SCRUBBED + STREAKED * (2 * (streaks[streak] + part * (streaks[streak + 1] - streaks[streak])) - 1);
		const face = MOULDED + ease((SHOULDER + 0.004 - Math.abs(across - middle)) / 0.008) * (scrubbed - MOULDED);
		for (let column = 0; column < OPEN; column++) {
			// A point less open than the shallowest cut's floor is inside a cut.
			const shown = ease(((column + 0.5) / OPEN - 0.75) / 0.15);
			rough[(row * OPEN + column) * 4 + 1] = 255 * (MOULDED + shown * (face - MOULDED));
		}
	}
	const finish = dataTexture(scene, rough, OPEN, ACROSS);
	finish.wrapU = finish.wrapV = Texture.CLAMP_ADDRESSMODE;
	finish.coordinatesIndex = 1;

	const fine = grain(scene, 256, 0.6);
	[fine.uScale, fine.vScale] = [(TURN * TYRE_RADIUS) / 0.03, (2 * middle) / 0.03];
	const rubber = material(scene, 'tread rubber', {
		colour: RUBBER,
		metallic: 0,
		mirrors: 0.5,
		// The finish says how rough, as a part of this.
		roughness: 1,
		finish,
		normal: fine,
		openness: true
	});
	tread.material = rubber;
	return tread;
}

/**
 * The inside of the tyre, which shows once the rim is out of it: both beads, and the liner that
 * holds the air, from one bead's heel round under the tread to the other's. It stands on the
 * ground as the outside does. With it, the label its maker stuck inside it.
 */
function createLiner({ scene, quality }: Build) {
	const STEPS = 3;
	const half = [...BEAD_SEAT, ...spline([BEAD_SEAT[BEAD_SEAT.length - 1], ...LINER], STEPS).slice(1)];
	// From the heel of the bead behind the wheel to the heel of the one before it, so that it faces in.
	const profile = [...half.map(([radius, along]): ProfilePoint => [radius, -along]), ...half.slice(0, -1).reverse()];
	const lengths = lengthsAlong(profile);
	const length = lengths[lengths.length - 1];
	/** A point of the inside: at a division around the tyre, a point of the profile, and this far proud of it along the axle. */
	const inside = (row: number, column: number, proud = 0): [number, number, number] => {
		const angle = (row / quality.segments) * TURN;
		const [radius, along] = profile[column];
		// What is under the tread goes up with the tread where the tyre stands on the ground.
		return standing([radius * Math.cos(angle), radius * Math.sin(angle), along - proud], outlineAt(along));
	};
	// The tyre stands between its inside and the room, which the liner sees through the two beads
	// and no other way: all of it at a bead's heel, and `SEEN` of it from `DEEP` metres in.
	const [SEEN, DEEP] = [0.3, 0.06];
	const open = lengths.map((along) => {
		const deep = Math.min(Math.min(along, length - along) / DEEP, 1);
		return 1 - (1 - SEEN) * deep * deep * (3 - 2 * deep);
	});
	const liner = lattice(
		'inner liner',
		scene,
		quality.segments,
		profile.length,
		(row, column) => ({
			position: inside(row, column),
			uv: [row / quality.segments, lengths[column] / length],
			openness: open[column]
		}),
		true
	);
	// Butyl, as the bladder that pressed the tyre into its mould left it: with the sheen of the
	// outside, in fine lines that run around it, a millimetre and a half apart.
	const lines = turned(scene, 64, 0.2);
	lines.vScale = length / 0.1;
	liner.material = material(scene, 'inner liner', {
		colour: [0.016, 0.016, 0.018],
		metallic: 0,
		mirrors: 0.5,
		roughness: MOULDED,
		normal: lines,
		openness: true
	});

	// The label lies on the liner behind the wheel, low down, where the sidewall is widest. It is
	// read from before the wheel, with its top toward the axle. It covers whole divisions of the
	// liner, so that it lies on the liner however coarsely that is drawn.
	const [LONG, PROUD] = [0.062, 0.0001];
	const [from, to] = [3, 6].map((point) => BEAD_SEAT.length - 1 + point * STEPS);
	const [first, rows] = [Math.round(-0.16 * quality.segments), Math.max(Math.round((LONG / (TURN * 0.3)) * quality.segments), 1)];
	const wide = lengths[to] - lengths[from];
	const label = lattice('tyre label', scene, rows + 1, to - from + 1, (row, column) => ({
		position: inside(first + row, from + column, PROUD),
		uv: [row / rows, (lengths[from + column] - lengths[from]) / wide],
		openness: open[from + column]
	}));
	const sheet = createSheet(quality.textureSize / 2, quality.textureSize / 8, () => (rows / quality.segments) * TURN * 0.3, wide);
	const { context, width, height } = sheet;
	context.fillStyle = 'rgb(236 236 230)';
	context.fillRect(0, 0, width, height);
	context.fillStyle = 'rgb(16 16 18)';
	// The bars of its code, each one, two or three times as wide as the narrowest.
	for (let bar = 0, x = 0.05 * width; x < 0.5 * width; bar++) {
		const thick = (1 + ((bar * 7919) % 13) % 3) * 0.004 * width;
		if (bar % 2 === 0) context.fillRect(x, 0.14 * height, thick, 0.6 * height);
		x += thick;
	}
	for (const [line, u, v, size, weight] of [
		['2426 0147 3051', 0.275, 0.87, 0.0019, 600],
		['MESOTES', 0.75, 0.24, 0.0036, 900],
		['APEX RS', 0.75, 0.52, 0.0026, 800],
		['265/35 ZR20 (99Y)', 0.75, 0.8, 0.0021, 600]
	] as const) {
		letter(sheet, line, { at: [u, v], height: size, family: LETTERS, weight, spacing: 0.1 });
	}
	label.material = material(scene, 'tyre label', {
		colour: [0.62, 0.62, 0.6],
		picture: dataTexture(scene, texelsOf(sheet), width, height, true),
		metallic: 0,
		roughness: 0.55,
		openness: true
	});
	return [liner, label];
}

/** The tyre, which stays on its footprint when the wheel comes apart. */
export function createTyre(build: Build) {
	return {
		tyre: [
			piece([
				...createLiner(build),
				// A sidewall curves gently, and is drawn from every other point.
				...createSidewall(build, [
					...BEAD,
					...HALF.slice(2, PARTING * STEPS + 1).filter((_, index) => index % 2 === 0)
				]),
				createTread(build, HALF.slice(PARTING * STEPS))
			])
		]
	};
}
