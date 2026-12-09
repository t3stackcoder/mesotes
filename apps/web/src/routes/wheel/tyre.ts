import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { arc, lattice, revolve, spline, type ProfilePoint } from '#lib/webgpu/geometry.ts';
import { createSheet, heightsOf, letter, type Lettering } from '#lib/webgpu/lettering.ts';
import { material } from '#lib/webgpu/materials.ts';
import { dataTexture, grain, normalsFromHeights } from '#lib/webgpu/textures.ts';
import { LETTERS, TURN, type Build } from './parts.ts';

/*
 * A 265/35 R20 track tyre, with a tread that is cut and not painted on: three grooves around it,
 * slots across its shoulders, and a bar in each groove that shows when it is worn out.
 */

/** The tyre's radius, which is the height of the axle above the ground. */
export const TYRE_RADIUS = 0.347;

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
/** The point of the section where the mould's sidewall plate met its tread ring. */
const PARTING = 4;
const STEPS = 12;
/** How far the parting line's ridge reaches over the edge of the tread. */
const RIDGE = 0.0012;
const RUBBER: [number, number, number] = [0.022, 0.022, 0.023];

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
 * that it is the inner one.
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
			colour: RUBBER,
			metallic: 0,
			// A sidewall comes out of its mould smooth, with a satin sheen.
			roughness: 0.5,
			normal: relief
		});
	};

	const sidewall = revolve('sidewall', scene, profile, { segments: quality.segments });
	sidewall.material = moulded('OUTSIDE');
	const inner = sidewall.clone('sidewall inner');
	inner.rotation.x = Math.PI;
	inner.material = moulded('INSIDE');
	return [sidewall, inner];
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
			[-0.108, 0.0055, 0.0028],
			[-0.078, 0.0055, 0.002],
			[-0.066, 0, 0.0012]
		],
		[
			[lip(2, 1), 0.0055, 0.0022],
			[0.108, 0.0055, 0.0026],
			[edge - END, 0.003, 0.0028],
			[edge, 0, 0.0028]
		]
	];
	const short: Knot[][] = [
		[
			[-edge, 0, 0.0025],
			[-edge + END, 0.0028, 0.0025],
			[-0.108, 0.0045, 0.0022],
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
			[0.108, 0.0045, 0.0022],
			[edge - END, 0.0028, 0.0025],
			[edge, 0, 0.0025]
		]
	];

	// A column wherever a groove's wall or a slot changes, and enough between to follow the curve.
	const columns = [
		...GROOVES.flatMap(([centre, width]) =>
			[-1, 1].flatMap((side) => [centre + (side * width) / 2, centre + side * (width / 2 - DRAFT)])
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

	/** The depth of the grooves at a place across the tread, and half the width of the one there. */
	const grooveAt = (across: number) => {
		for (const [centre, width] of GROOVES) {
			const from = Math.abs(across - centre);
			if (from <= width / 2 - DRAFT + 1e-9) return { depth: GROOVE_DEPTH, half: width / 2 };
		}
		return { depth: 0, half: 0 };
	};

	// The blocks come in three lengths, in no order, as a real tread's do: blocks all of one
	// length would strike the road in one note.
	const PITCHES = 64;
	const stretch = Array.from({ length: PITCHES }, (_, pitch) => 1 + 0.12 * ((((pitch * 7919) % 13) % 3) - 1));
	const whole = stretch.reduce((sum, each) => sum + each, 0);
	const starts = [0];
	for (const each of stretch) starts.push(starts[starts.length - 1] + (each / whole) * TURN);

	// Twelve rows to a block. Each of a slot's two walls has a row at its lip, one at its foot,
	// and one just under the lip: each is some part of the way down the wall. Without the middle one a
	// wall would fade from the light of the tread's face to the dark of the slot's floor, where
	// it is truly as dark as the floor from just under its lip. Short slots sit where the block
	// begins and long ones halfway along it.
	const UNDER = 0.1;
	const WALLS = [-1, 1].flatMap((side) => [0, UNDER, 1].map((below) => [side, side < 0 ? below : 1 - below]));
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
		slant: SLANT * Math.min(Math.max(across, -0.108), 0.108)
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

			// How deep the foot of the wall is here, and half the width of the cut it stands in.
			let { depth, half } = groove;
			if (below && slot && slot.depth > depth) ({ depth, half } = slot);
			// Every eighth long slot's place in a groove is a wear bar.
			if (below && set === long && groove.depth && pitch % 8 === 0) depth -= WEAR_BAR;
			const sunk = groove.depth + below * (depth - groove.depth);

			const sideways = side * Math.max((slot?.half ?? (groove.depth ? BAR : SHUT)) - below * LEAN, 0.0004);
			const angle =
				turns * TURN +
				starts[pitch] +
				place * (starts[pitch + 1] - starts[pitch]) +
				(sideways + slant) / TYRE_RADIUS;
			const cut = radius - sunk * out[0];
			return {
				position: [cut * Math.cos(angle), cut * Math.sin(angle), along - sunk * out[1]],
				uv: [angle / TURN, (across + middle) / (2 * middle)],
				// The foot of a cut sees the sky through its mouth and nothing else.
				openness: depth > 0 ? half / Math.hypot(half, depth) : 1
			};
		},
		true
	);

	const fine = grain(scene, 256, 0.6);
	[fine.uScale, fine.vScale] = [(TURN * TYRE_RADIUS) / 0.03, (2 * middle) / 0.03];
	tread.material = material(scene, 'tread rubber', {
		colour: RUBBER,
		metallic: 0,
		roughness: 0.62,
		normal: fine,
		openness: true
	});
	return tread;
}

export function createTyre(build: Build): AbstractMesh[] {
	const half = spline(SECTION, STEPS);
	return [
		// A sidewall curves gently, and is drawn from every other point.
		...createSidewall(build, [
			...BEAD,
			...half.slice(2, PARTING * STEPS + 1).filter((_, index) => index % 2 === 0)
		]),
		createTread(build, half.slice(PARTING * STEPS))
	];
}
