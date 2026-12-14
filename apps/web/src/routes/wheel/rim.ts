import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Curve3 } from '@babylonjs/core/Maths/math.path.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { arc, drilled, lattice, revolve, type ProfilePoint } from '@mesotes/webgpu/geometry';
import { createSheet, heightsOf, letter, texelsOf } from '@mesotes/webgpu/lettering';
import { carbonFibre, material } from '@mesotes/webgpu/materials';
import { carbonWeave, dataTexture, normalsFromHeights } from '@mesotes/webgpu/textures';
import { HUB_BACK, JOURNAL, NOSE_THREAD, PEGS } from './axle.ts';
import { LOCK_PITCH, lockTurns, NOSE, NUT_FOOT } from './playback.ts';
import {
	along,
	around,
	circle,
	copies,
	ease,
	fastener,
	finishFor,
	lengthOf,
	letteredBand,
	LETTERS,
	nut,
	patch,
	piece,
	PROUD,
	shade,
	stamped,
	thread,
	tube,
	TURN,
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
/** The lacquer's roughness: a gloss cut back a little, which mirrors a softbox as a bar of light with a soft edge. */
const GLOSS = 0.1;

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
		...arc([0.2695, -0.1145], 0.002, 0, Math.PI / 2, 3),
		[0.2555, -0.1125],
		[SEAT, -0.105]
	];
	// Cut at the rear bead seat. The lip beyond it passes both beads on the way out.
	const rear = flange.map(([radius, along]): ProfilePoint => [radius, -along]);
	const [[inner, start], [outer, end]] = rear.slice(2, 4);
	const cut: ProfilePoint = [SEAT, start + (end - start) * (SEAT - inner) / (outer - inner)];
	const lipProfile = [...rear.slice(3).reverse(), cut];
	// The barrel: a flange, the well the tyre is fitted through and the other flange, and then
	// back along the bore.
	const outside: ProfilePoint[] = [
		...flange,
		[SEAT, -0.085],
		[0.238, -0.06],
		[0.238, 0.03],
		[SEAT, 0.085],
		[SEAT, 0.105],
		cut,
		...rear.slice(0, 3).reverse()
	];
	/** The bore of the barrel, between the flanges. */
	const BORE = 0.23;
	const inside: ProfilePoint[] = [outside[outside.length - 1], [BORE, 0.03], [BORE, -0.06], flange[0]];
	/** A turned part's carbon, with the weave at its own size along the part's profile. */
	const turnedCarbon = (name: string, profile: ProfilePoint[]) => {
		const surface = carbonFibre(scene, name, weave, [(0.235 * TURN) / WEAVE, lengthOf(profile) / WEAVE], 0.16);
		// Keep the weave visible in the overhead reflection.
		surface.environmentIntensity = 0.52;
		return surface;
	};
	const barrel = revolve('barrel', scene, outside, { segments });
	barrel.material = turnedCarbon('barrel carbon', outside);
	const lip = revolve('rear rim lip', scene, lipProfile, { segments });
	lip.material = turnedCarbon('rear lip carbon', lipProfile);
	// The bore is shut in by the wheel itself: the spokes, the disc and the upright stand between
	// it and most of the room. So it mirrors less of the room than the flanges do, and is not pale.
	const bore = revolve('bore', scene, inside, { segments });
	const boreCarbon = turnedCarbon('bore carbon', inside);
	boreCarbon.environmentIntensity = 0.35;
	bore.material = boreCarbon;

	// Five pairs of spokes, each dished from the hub out toward the lip. A spoke is given from 0,
	// inside the hub, to 1, where its middle would come to the barrel. As far as `ROOT` it is a
	// bar. From there it spreads into the barrel, as one moulding with it: each line along its skin
	// leaves the bar the way the bar runs, and turns to lie down on the barrel, running out across
	// it. Its front comes level with the flange's dished face at that face's inner edge, and its
	// sides and back come down on the bevel and the bore.
	const ROOT = 0.87;
	/** The girth and length a spoke's weave is laid by. */
	const [GIRTH, LENGTH] = [0.078, 0.218];
	const spokeCarbon = carbonFibre(scene, 'spoke carbon', weave, [GIRTH / WEAVE, LENGTH / WEAVE], GLOSS);

	/**
	 * The outline of a rectangle of these half-sizes with its corners rounded, those at +y to one
	 * radius and those at -y to another: its points, anticlockwise from the middle of the side at
	 * +y. It has the same number of points whatever its size, so that two outlines can be joined
	 * point to point, and enough to a corner for a skin to turn it smoothly.
	 */
	const [CORNER, FLAT] = [6, 4];
	const outline = (width: number, depth: number, back: number, front = back) => {
		const points: [x: number, y: number][] = [];
		const turn = (corner: number, step: number): [number, number] => {
			const angle = ((corner + step / CORNER) * Math.PI) / 2;
			// The corner is turned about a point that is in from both of its sides.
			const middle = ((corner + 0.5) * Math.PI) / 2;
			const radius = Math.sin(middle) > 0 ? back : front;
			return [
				Math.sign(Math.cos(middle)) * (width - radius) + radius * Math.cos(angle),
				Math.sign(Math.sin(middle)) * (depth - radius) + radius * Math.sin(angle)
			];
		};
		for (let corner = 0; corner < 4; corner++) {
			for (let step = 0; step <= CORNER; step++) points.push(turn(corner, step));
			// The flat between this corner and the next.
			const [from, to] = [points[points.length - 1], turn(corner + 1, 0)];
			for (let step = 1; step < FLAT; step++) {
				const part = step / FLAT;
				points.push([from[0] + part * (to[0] - from[0]), from[1] + part * (to[1] - from[1])]);
			}
		}
		const first = CORNER + FLAT / 2;
		return [...points.slice(first), ...points.slice(0, first)];
	};

	// The barrel's skin where a spoke meets it: in over the dished face of the front flange, down
	// its bevel, and back along the bore.
	const skin = [...flange.slice(0, 4).reverse(), ...inside.slice(1, 3).reverse()];
	/** How long the stretch of the skin is that ends at this point of it, and the way it runs. */
	const stretchTo = (point: number) => lengthOf(skin.slice(point - 1, point + 1));
	const runTo = (point: number) => [0, 1].map((axis) => (skin[point][axis] - skin[point - 1][axis]) / stretchTo(point));
	/** How far along the skin the dished face's inner edge is, and how much of the skin past that edge is eased. */
	const [EDGE, EASED] = [stretchTo(1), 0.007];
	/**
	 * A point of that skin, this far along it, and the way the skin runs there. At the dished
	 * face's edge the skin turns a sharp corner. There it is said to run as the face does, and to
	 * come round to its own way over the next `EASED` of its length, so that what is laid on it by
	 * its run does not turn all at once.
	 */
	const skinAt = (along: number) => {
		// A point at the end of a stretch, give or take what arithmetic loses, is on that stretch.
		let [point, before] = [1, 0];
		for (; point < skin.length - 1 && along > before + stretchTo(point) + 1e-9; point++) before += stretchTo(point);
		const [[fromRadius, from], [toRadius, to]] = [skin[point - 1], skin[point]];
		const part = (along - before) / stretchTo(point);
		const [face, own] = [runTo(1), runTo(point)];
		const round = Math.min(Math.max((along - EDGE) / EASED, 0), 1);
		const run = own.map((way, axis) => face[axis] + round * round * (3 - 2 * round) * (way - face[axis]));
		return {
			radius: fromRadius + part * (toRadius - fromRadius),
			along: from + part * (to - from),
			run: run.map((way) => way / Math.hypot(...run))
		};
	};
	/**
	 * The patch of the barrel that a spoke spreads over: half its width around the barrel, and its
	 * length along the skin from the dished face's edge. Its corners are rounded, at the back, on
	 * the bore, more than at the front, where the spoke's face runs out into the dished face. A
	 * spoke's skin ends a little under the barrel's, so that the two cross and do not lie in each
	 * other.
	 */
	const [SPREAD, PATCH, UNDER] = [0.019, 0.041, 0.0002];
	const [BACK_CORNER, FRONT_CORNER] = [0.007, 0.004];
	const SPREAD_STEPS = 16;

	const spoke = (side: number) => {
		const at = (t: number) => {
			const radius = 0.05 + 0.19 * t;
			const angle = side * (0.2 - 0.085 * t) * (1 - 0.35 * Math.sin(Math.PI * t));
			return new Vector3(radius * Math.cos(angle), radius * Math.sin(angle), -0.036 - 0.077 * t ** 1.7);
		};
		// The bar, as rings of its skin from the hub out. Its section is across the spoke in x and
		// from the spoke's front to its back in y. A ring is cut along the axle and not square to the
		// spoke, which leans, so that the last ring is as far short of the barrel all the way round.
		const STEPS = Math.ceil(segments / 6);
		const rings: Vector3[][] = [];
		let tangent = Vector3.Right();
		for (let step = 0; step <= STEPS; step++) {
			const t = (step / STEPS) * ROOT;
			tangent = at(t + 0.01).subtract(at(Math.max(t - 0.01, 0))).normalize();
			const across = Vector3.Cross(Vector3.Forward(), tangent).normalize();
			const back = Vector3.Forward().scale(1 / Math.hypot(tangent.x, tangent.y));
			// Slim along its length, and flared where it grows out of the hub.
			const [width, depth] = [0.0078 * (1 + 1.1 * (1 - t) ** 5), 0.014 - 0.004 * t];
			rings.push(
				outline(width, depth, 0.3 * Math.min(width, depth)).map(([x, y]) =>
					at(t).addInPlace(across.scale(x)).addInPlace(back.scale(y))
				)
			);
		}

		// The spread, from the bar's last ring to the patch of the barrel under it.
		const root = rings[STEPS];
		const middle = Math.atan2(at(1).y, at(1).x);
		const patch = outline(SPREAD, PATCH / 2, BACK_CORNER, FRONT_CORNER).map(([x, y]) => {
			const { radius, along, run } = skinAt(EDGE + PATCH / 2 + y);
			const [cos, sin] = [Math.cos(middle + x / radius), Math.sin(middle + x / radius)];
			const under = [radius + UNDER * run[1], along - UNDER * run[0]];
			// A line of the skin comes out of the patch across the barrel's skin, the way its end lies
			// from the patch's middle. So the lines fan out, and none crosses the one beside it.
			const from = Math.hypot(x / SPREAD, (2 * y) / PATCH);
			const [sideways, onward] = [x / SPREAD / from, (2 * y) / PATCH / from];
			return {
				to: new Vector3(under[0] * cos, under[0] * sin, under[1]),
				arrive: new Vector3(onward * run[0] * cos - sideways * sin, onward * run[0] * sin + sideways * cos, onward * run[1])
			};
		});
		for (let step = 1; step <= SPREAD_STEPS; step++) {
			rings.push(
				root.map((from, point) => {
					const { to, arrive } = patch[point];
					// A curve that leaves and arrives this fast is close to an arc of a circle.
					const pace = 1.2 * Vector3.Distance(from, to);
					return Vector3.Hermite(from, tangent.scale(pace), to, arrive.scale(pace), step / SPREAD_STEPS);
				})
			);
		}

		// The weave is laid by the metre along each line of the skin. Around the bar, a ring's girth
		// takes the whole of the weave's repeats, so that the weave closes. Around the spread it is
		// laid at the size it has on the bar's last ring, from the middle of the spoke's front both
		// ways: the tows keep their width as the skin widens, and meet out of step down the middle
		// of its back.
		const around = root.length;
		const girthOf = (ring: Vector3[]) =>
			ring.reduce((sum, point, index) => sum + Vector3.Distance(point, ring[(index + 1) % around]), 0);
		const travelled = new Array<number>(around).fill(0);
		const coordinates = rings.map((ring, column) => {
			const own = girthOf(ring);
			const girth = column > STEPS ? girthOf(root) : own;
			let reached = 0;
			return Array.from({ length: around + 1 }, (_, row): [number, number] => {
				if (row > 0) reached += Vector3.Distance(ring[row - 1], ring[row % around]);
				if (column > 0 && row < around) travelled[row] += Vector3.Distance(rings[column - 1][row], ring[row]);
				return [0.5 + (reached - own / 2) / girth, travelled[row % around] / LENGTH];
			});
		});

		const mesh = lattice(
			`spoke ${side}`,
			scene,
			around,
			rings.length,
			(row, column) => {
				const { x, y, z } = rings[column][row % around];
				return { position: [x, y, z], uv: coordinates[column][row] };
			},
			true
		);
		mesh.material = spokeCarbon;
		return mesh;
	};

	// The hub the spokes grow from, on the axle's journal. The nut's foot is sunk in its front,
	// and its back clamps the bell's crown to the axle's flange. The pegs that drive it go into
	// five sockets in its back, which is the last side of its profile.
	const [FLANGE_OUT, HUB_OUT] = [0.047, 0.084];
	const hubProfile: ProfilePoint[] = [
		[JOURNAL, HUB_BACK],
		[JOURNAL, NUT_FOOT],
		[FLANGE_OUT + 0.0002, NUT_FOOT],
		[FLANGE_OUT + 0.0002, -0.05],
		[0.056, -0.05],
		...arc([0.056, -0.04], 0.01, -Math.PI / 2, 0, 5),
		[0.066, -0.012],
		[HUB_OUT, -0.002],
		[HUB_OUT, HUB_BACK],
		[JOURNAL, HUB_BACK]
	];
	const hub = drilled(
		'hub',
		scene,
		hubProfile,
		{
			[hubProfile.length - 2]: {
				count: PEGS.count,
				first: PEGS.first,
				at: HUB_OUT - PEGS.out,
				radius: PEGS.radius + 0.0002,
				depth: HUB_BACK - PEGS.nose + 0.001,
				floor: true,
				sink: 0.0005
			}
		},
		segments
	);
	hub.material = finishFor(build, 'anodised', lengthOf(hubProfile), true);
	// What it is, is etched round its back by a laser, which leaves black anodising pale.
	const hubMark = stamped(build, 'hub mark', 'anodised', 'MESOTES   ·   CF-R20-H   ·   7075-T6   ·   0147', [0.052, 0.042], HUB_BACK, {
		times: 1,
		height: 0.003,
		tone: 9
	});

	// The single nut that holds the wheel on, in titanium. It is built standing on the hub, and
	// then turned to face out of the wheel. Around its side twelve flutes are milled for the
	// socket that tightens it, each with a ball-ended cutter that runs out at both ends. The bevel
	// between its side and its face is engraved, and has a band to itself.
	const [FOOT, FACE] = [NUT_FOOT, -0.078];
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
	// Inside, from the recess in its face: a bore that the cap is pressed into, a shoulder over
	// the end of the axle's nose, the thread, with its mouth countersunk, and the foot it is
	// tightened down on.
	const [CAP_BORE, OVER_NOSE] = [0.014, FOOT - NOSE + 0.0008];
	const nutParts = [
		fastener(
			'centre lock',
			scene,
			[
				circle(CAP_BORE, HEIGHT - 0.012),
				circle(CAP_BORE, OVER_NOSE),
				circle(NOSE_THREAD - 0.0006, OVER_NOSE),
				...thread(NOSE_THREAD + 0.0002, OVER_NOSE - 0.0012, 0.0016, LOCK_PITCH).map(([out, up]) => circle(out, up)),
				circle(NOSE_THREAD + 0.0012, 0),
				circle(FLANGE_OUT, 0),
				circle(FLANGE_OUT, 0.004),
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
				circle(CAP_BORE, HEIGHT - 0.012)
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
	context.fillStyle = shade(titanium);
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
	// the middle of the cap to its edge. It is a cup pressed from sheet, and its skirt is sprung
	// into the bore behind it.
	const [CAP, CAP_FACE] = [0.0146, -0.0685];
	const mark = createSheet(4, 256, () => 1, 1);
	mark.context.fillStyle = 'rgb(42 43 46)';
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
			[0, CAP_FACE],
			[CAP - 0.0003, CAP_FACE]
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
	const [SKIRT, SHEET] = [0.0042, 0.0006];
	const capSkirt = revolve(
		'centre cap skirt',
		scene,
		[
			[CAP - 0.0003, CAP_FACE],
			[CAP, CAP_FACE + 0.0003],
			[CAP_BORE, CAP_FACE + 0.0009],
			[CAP_BORE, CAP_FACE + SKIRT - 0.0003],
			[CAP_BORE - SHEET / 2, CAP_FACE + SKIRT],
			[CAP_BORE - SHEET, CAP_FACE + SKIRT - 0.0003],
			[CAP_BORE - SHEET, CAP_FACE + SHEET],
			[0, CAP_FACE + SHEET]
		],
		{ segments }
	);
	capSkirt.material = finish.aluminium;

	// The valve, through the barrel between two pairs of spokes, leaning out to be reached: a
	// rubber seat against the barrel, a nut that clamps it there, the threaded stem, and a knurled
	// cap. Each is built along the axle, pointing out of the wheel, and leant as the others are.
	// Leant so, the valve goes square through the side of the well, and comes out `THROUGH` from its
	// seat, inside the tyre. Its head is there, on a rubber washer that the nut draws down.
	const [THROUGH, WASHER, HEAD] = [0.02, 0.0013, 0.0054];
	const KNURLS = 20;
	const knurled = (up: number) => (angle: number): [number, number] => [
		0.0046 - 0.0004 * Math.abs(Math.sin((KNURLS * angle) / 2)),
		up
	];
	const [STEM, STEM_PITCH] = [0.0038, 0.0008];
	const valveNut = nut('valve nut', scene, 0.0055, 0.004, STEM);
	// The cap is blind, and tapped from its foot.
	const valveCap = fastener(
		'valve cap',
		scene,
		[
			circle(0, 0.0105),
			...thread(STEM + 0.1 * STEM_PITCH, 0.0105, STEM_PITCH, STEM_PITCH).map(([out, along]) => circle(out, along)),
			circle(STEM, 0),
			circle(0.0046, 0.0008),
			knurled(0.0016),
			knurled(0.0105),
			circle(0.0038, 0.012),
			circle(0, 0.012)
		],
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
			[STEM - 0.0002, -0.0028],
			[0.0072, -0.0028],
			[0.0084, -0.0012],
			[0.0084, 0.002]
		],
		{ segments: 24 }
	);
	// The stem is threaded from the seat to its end, which is inside the cap: through the nut, up
	// to the cap's foot, and on. Its end is turned down about the mouth the air goes in at, and the
	// pin of the valve's core stands in the mouth.
	const STEM_END = -0.031;
	const stemProfile: ProfilePoint[] = [
		[0, STEM_END + 0.0005],
		[0.0006, STEM_END + 0.0005],
		[0.0006, STEM_END + 0.003],
		[0.0017, STEM_END + 0.003],
		[0.0017, STEM_END],
		[0.003, STEM_END],
		...thread(STEM, STEM_END + 0.0007, -0.0215, STEM_PITCH),
		...thread(STEM, -0.0215, -0.0068, STEM_PITCH),
		...thread(STEM, -0.0068, -0.0028, STEM_PITCH),
		// Through the barrel to the head, which is domed, and bored for the air to go in by.
		[STEM, THROUGH + WASHER],
		[HEAD, THROUGH + WASHER],
		[HEAD, THROUGH + WASHER + 0.0009],
		[HEAD - 0.0006, THROUGH + WASHER + 0.0017],
		[0.0025, THROUGH + WASHER + 0.0023],
		[0.0017, THROUGH + WASHER + 0.0019],
		[0.0017, THROUGH - 0.003],
		[0, THROUGH - 0.003]
	];
	const valveStem = revolve('valve stem', scene, stemProfile, { segments: 24 });
	const valveWasher = revolve(
		'valve washer',
		scene,
		[
			[HEAD, THROUGH - 0.0003],
			[HEAD + 0.0005, THROUGH + WASHER / 2],
			[HEAD, THROUGH + WASHER]
		],
		{ segments: 24 }
	);
	[valveSeat.material, valveWasher.material, valveNut.material, valveStem.material, valveCap.material] = [
		finish.rubber,
		finish.rubber,
		finish.plated,
		finishFor(build, 'stainless', lengthOf(stemProfile)),
		finish.anodised
	];
	const [LEAN, VALVE_AT] = [Math.PI / 3, Math.PI / 2 + TURN / 10];
	for (const part of [valveSeat, valveWasher, valveNut, valveStem, valveCap]) {
		part.rotation.y = LEAN;
		part.position.set(0.2335, 0, -0.09);
		part.bakeCurrentTransformIntoVertices();
		part.rotation.z = VALVE_AT;
	}
	/** The way the stem points, out of the wheel. */
	const stem = Vector3.TransformNormal(
		Vector3.TransformNormal(Vector3.Backward(), Matrix.RotationY(LEAN)),
		Matrix.RotationZ(VALVE_AT)
	);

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
		build,
		'balance weight mark',
		[
			[crown - PROUD, WEIGHT_BACK - WEIGHT_EDGE],
			[crown - PROUD, WEIGHT_FRONT + WEIGHT_EDGE]
		],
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
	// A copy is a material in all but what is done to its shader's text (see materials.ts).
	marked5g.customShaderNameResolve = finish.plated.customShaderNameResolve;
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
	const labelled = patch(
		build,
		'rim label',
		[
			[BORE - PROUD, -0.022],
			[BORE - PROUD, -0.022 - LABEL[1]]
		],
		LABEL[0],
		-Math.PI / 2 + TURN / 5 - LABEL[0] / BORE / 2,
		quality.textureSize / 2
	);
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

	return {
		// The cap fits through the clip. The ears leave their slots before the nut turns.
		release(amount: number, travel: number) {
			const angle = lockTurns(amount) * TURN;
			// The nut was built facing backwards. Its engraving already faces out.
			for (const part of nutParts) part.rotation.z = -angle;
			engraved.band.rotation.z = angle;

			// Illustrative annular cutaway. Recess the rear lip into the barrel until
			// its trailing edge clears the second bead, then restore its full profile.
			const cutaway = ease(amount, [0.053, 0.1]) * (1 - ease(travel, [0.24, 0.3]));
			const radial = 1 - 0.07 * cutaway;
			lip.scaling.set(radial, radial, 1 - 0.55 * cutaway);
			lip.position.z = 0.1125 * (1 - lip.scaling.z) - travel;
		},
		// The rim, and what is stuck or moulded to it. The valve's nut and its cap back off along its stem.
		rim: [
			piece([
				barrel,
				lip,
				bore,
				...around(spoke(1), 5, Math.PI / 2),
				...around(spoke(-1), 5, Math.PI / 2),
				hub,
				hubMark,
				valveSeat,
				valveWasher,
				valveStem,
				...weights,
				tape,
				labelled.mesh
			]),
			piece([valveNut], stem.scale(0.04), [0.68, 0.91]),
			piece([valveCap], stem.scale(0.065), [0.6, 0.85])
		],
		lock: [
			piece([...nutParts, engraved.band]),
			piece([clip], along(-0.06), [0.018, 0.11]),
			piece([cap, capSkirt], along(-0.105), [0, 0.095])
		]
	};
}
