import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { arc, revolve, sweep, type ProfilePoint, type Station } from '#lib/webgpu/geometry.ts';
import { createSheet, letter, texelsOf } from '#lib/webgpu/lettering.ts';
import { carbonFibre, material } from '#lib/webgpu/materials.ts';
import { carbonWeave, dataTexture } from '#lib/webgpu/textures.ts';
import { around, letteredBand, LETTERS, stud, TURN, type Build } from './parts.ts';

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

export function createRim(build: Build, anodised: Mesh['material'], steel: Mesh['material']) {
	const { scene, quality } = build;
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
	// The barrel: a flange, the well the tyre is fitted through, the other flange, and back
	// along the bore.
	const barrelProfile: ProfilePoint[] = [
		...flange,
		[SEAT, -0.085],
		[0.238, -0.06],
		[0.238, 0.03],
		[SEAT, 0.085],
		...flange.map(([radius, along]): ProfilePoint => [radius, -along]).reverse(),
		[0.23, 0.03],
		[0.23, -0.06],
		flange[0]
	];
	const barrel = revolve('barrel', scene, barrelProfile, { segments });
	barrel.material = carbonFibre(
		scene,
		'barrel carbon',
		weave,
		[(0.235 * TURN) / WEAVE, 0.6 / WEAVE],
		SATIN
	);

	// Five pairs of spokes, each dished from the hub out to the lip.
	const spokeCarbon = carbonFibre(scene, 'spoke carbon', weave, [0.078 / WEAVE, 0.21 / WEAVE], SATIN);
	const spoke = (side: number) => {
		const stations: Station[] = [];
		const STEPS = Math.ceil(segments / 6);
		const at = (t: number) => {
			const radius = 0.05 + 0.19 * t;
			const angle = side * (0.2 - 0.085 * t) * (1 - 0.35 * Math.sin(Math.PI * t));
			return new Vector3(radius * Math.cos(angle), radius * Math.sin(angle), -0.036 - 0.077 * t ** 1.7);
		};
		for (let step = 0; step <= STEPS; step++) {
			const t = step / STEPS;
			const tangent = at(Math.min(t + 0.01, 1)).subtract(at(Math.max(t - 0.01, 0))).normalize();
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
	hub.material = anodised;
	// The axle, which closes the bore through the hub and the nut. Behind the upright it steps
	// down to a threaded end, drilled at the centre it was turned on, with a nut on it.
	const axle = revolve(
		'axle',
		scene,
		[
			[0.03, -0.06],
			[0.03, 0.094],
			[0.022, 0.094],
			[0.022, 0.1085],
			[0.0205, 0.11],
			[0.008, 0.11],
			[0.004, 0.106],
			[0, 0.106]
		],
		{ segments }
	);
	const axleNut = stud('axle nut', scene, 0, 0.1, [0.075, 0.012], 6);
	axle.material = axleNut.material = steel;

	// The single nut that holds the wheel on, in three parts so that the bevel on its face can be
	// engraved: its face, the bevel, and the rest.
	const BEVEL: [ProfilePoint, ProfilePoint] = [
		[0.034, -0.078],
		[0.041, -0.071]
	];
	const titanium = [0.42, 0.39, 0.36] as const;
	const nutMetal = material(scene, 'titanium', { colour: [...titanium], metallic: 1, roughness: 0.28 });
	const nutParts = [
		revolve('centre lock face', scene, [[0.014, -0.066], [0.02, -0.078], BEVEL[0]], { segments }),
		revolve(
			'centre lock',
			scene,
			[BEVEL[1], [0.041, -0.056], [0.047, -0.05], [0.047, -0.046], [0.014, -0.046], [0.014, -0.066]],
			{ segments }
		)
	];
	for (const part of nutParts) part.material = nutMetal;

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
		roughness: 0.28
	});

	const lug = stud('nut drive', scene, 0.0275, -0.078, [0.007, 0.004]);
	lug.material = anodised;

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

	// The valve, through the barrel between two pairs of spokes, leaning out to be reached.
	const valve = revolve(
		'valve',
		scene,
		[
			[0, -0.036],
			[0.0036, -0.036],
			[0.0046, -0.035],
			[0.0046, -0.025],
			[0.0031, -0.025],
			[0.0031, -0.008],
			[0.0056, -0.008],
			[0.0056, -0.003],
			[0.0075, -0.003],
			[0.0075, 0.002]
		],
		{ segments: 24 }
	);
	valve.rotation.y = Math.PI / 3;
	valve.position.set(0.2335, 0, -0.09);
	valve.bakeCurrentTransformIntoVertices();
	valve.rotation.z = Math.PI / 2 + TURN / 10;
	valve.material = steel;

	const parts: AbstractMesh[] = [
		barrel,
		...around(spoke(1), 5, Math.PI / 2),
		...around(spoke(-1), 5, Math.PI / 2),
		hub,
		axle,
		axleNut,
		...nutParts,
		engraved.band,
		...around(lug, 10),
		cap,
		valve
	];
	return parts;
}
