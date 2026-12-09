import { Curve3 } from '@babylonjs/core/Maths/math.path.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { Scene } from '@babylonjs/core/scene.js';

/** A point of a profile: its distance from the axis, then its place along the axis. */
export type ProfilePoint = [radius: number, along: number];

/** Where two faces of a part meet at more than this angle, the edge between them is hard. */
export const CREASE = Math.PI / 6;

/** Points along a circular arc in a profile's plane, for a rounded corner. Angles are in radians. */
export function arc(
	[radius, along]: ProfilePoint,
	size: number,
	from: number,
	to: number,
	steps: number
): ProfilePoint[] {
	return Array.from({ length: steps + 1 }, (_, step) => {
		const angle = from + ((to - from) * step) / steps;
		return [radius + size * Math.cos(angle), along + size * Math.sin(angle)];
	});
}

/**
 * A smooth profile through a few points, `steps` points to each stretch between two of them, so
 * that the point given at index n is the profile's point at index n times `steps`.
 */
export const spline = (points: ProfilePoint[], steps: number): ProfilePoint[] =>
	Curve3.CreateCatmullRomSpline(
		points.map(([radius, along]) => new Vector3(radius, along, 0)),
		steps
	)
		.getPoints()
		.map(({ x, y }) => [x, y]);

/**
 * Makes a mesh of triangles whose vertices carry their own normals. Each triangle is wound to face
 * the way its normals point, so a builder need not keep track of winding.
 *
 * `tangents` are the directions u grows in, four numbers a vertex, the last of them 1. A surface
 * with a normal map or a stretched highlight needs them: without, the GPU works the direction out
 * for each triangle, and the triangles show.
 *
 * `openness` is how much of the light around it reaches each vertex: 1 on open ground, less down a
 * cut or a hole. It is stored as the u of a second set of texture coordinates, which a material
 * made with `openness` reads. Their v is the vertex's own, so a picture read through them can
 * say what differs down a cut at each place across a part, as a tyre's finish does.
 */
export function meshFrom(
	name: string,
	scene: Scene,
	positions: number[],
	normals: number[],
	uvs: number[],
	indices: number[],
	tangents?: number[],
	openness?: number[]
) {
	for (let triangle = 0; triangle < indices.length; triangle += 3) {
		const a = indices[triangle] * 3;
		const b = indices[triangle + 1] * 3;
		const c = indices[triangle + 2] * 3;
		const ux = positions[a] - positions[b];
		const uy = positions[a + 1] - positions[b + 1];
		const uz = positions[a + 2] - positions[b + 2];
		const vx = positions[c] - positions[b];
		const vy = positions[c + 1] - positions[b + 1];
		const vz = positions[c + 2] - positions[b + 2];
		const facing =
			(uy * vz - uz * vy) * normals[a] +
			(uz * vx - ux * vz) * normals[a + 1] +
			(ux * vy - uy * vx) * normals[a + 2];
		if (facing < 0) {
			indices[triangle + 1] = c / 3;
			indices[triangle + 2] = b / 3;
		}
	}
	const data = new VertexData();
	data.positions = positions;
	data.normals = normals;
	data.uvs = uvs;
	data.indices = indices;
	if (tangents) data.tangents = tangents;
	if (openness) data.uvs2 = openness.flatMap((open, vertex) => [open, uvs[vertex * 2 + 1]]);
	const mesh = new Mesh(name, scene);
	data.applyToMesh(mesh);
	return mesh;
}

/**
 * Turns a profile about the z axis into a surface: a tyre, a rim, a disc, a nut.
 *
 * The surface faces the right-hand side of the profile, for someone walking it with the axis
 * pointing up and the radius to their right, so a solid is drawn counter-clockwise. Corners sharper
 * than 30 degrees stay sharp, and the rest are smooth.
 *
 * `segments` is the divisions of a full turn. `turn` is the part of a turn to sweep, from the
 * angle `from` (in radians). A part turn of a closed, convex profile is capped at both ends, and
 * one of an open profile is a patch with nothing behind it.
 *
 * Texture coordinates run once around the turn in u, and 0 to 1 along the profile in v.
 */
export function revolve(
	name: string,
	scene: Scene,
	profile: ProfilePoint[],
	{ segments, turn = 1, from = 0 }: { segments: number; turn?: number; from?: number }
) {
	// The profile, as rows of vertices. A point at a hard corner makes two rows, one for the
	// normal of each side, and `strips` pairs the rows that a band of triangles joins.
	const rows: { point: ProfilePoint; normal: ProfilePoint; v: number }[] = [];
	const strips: [number, number][] = [];
	const sides = profile.slice(1).map(([radius, along], index) => {
		const [dr, da] = [radius - profile[index][0], along - profile[index][1]];
		const length = Math.hypot(dr, da);
		return { normal: [da / length, -dr / length] as ProfilePoint, length };
	});
	const total = sides.reduce((sum, side) => sum + side.length, 0);
	const sharp = (a: ProfilePoint, b: ProfilePoint) => a[0] * b[0] + a[1] * b[1] < Math.cos(CREASE);

	let travelled = 0;
	sides.forEach(({ normal, length }, side) => {
		const before = sides[side - 1]?.normal;
		const after = sides[side + 1]?.normal;
		if (!before || sharp(before, normal)) {
			rows.push({ point: profile[side], normal, v: travelled / total });
		}
		travelled += length;
		let end = normal;
		if (after && !sharp(normal, after)) {
			const blend = Math.hypot(normal[0] + after[0], normal[1] + after[1]);
			end = [(normal[0] + after[0]) / blend, (normal[1] + after[1]) / blend];
		}
		rows.push({ point: profile[side + 1], normal: end, v: travelled / total });
		strips.push([rows.length - 2, rows.length - 1]);
	});

	const steps = Math.max(Math.ceil(segments * turn), 1);
	const positions: number[] = [];
	const normals: number[] = [];
	const tangents: number[] = [];
	const uvs: number[] = [];
	const indices: number[] = [];
	for (let step = 0; step <= steps; step++) {
		const angle = from + (step / steps) * turn * 2 * Math.PI;
		const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
		for (const { point, normal, v } of rows) {
			positions.push(point[0] * cos, point[0] * sin, point[1]);
			normals.push(normal[0] * cos, normal[0] * sin, normal[1]);
			tangents.push(-sin, cos, 0, 1);
			uvs.push((step / steps) * turn, v);
		}
	}
	for (let step = 0; step < steps; step++) {
		const [here, next] = [step * rows.length, (step + 1) * rows.length];
		for (const [a, b] of strips) {
			indices.push(here + a, next + a, next + b, here + a, next + b, here + b);
		}
	}

	const [first, last] = [profile[0], profile[profile.length - 1]];
	if (turn < 1 && first[0] === last[0] && first[1] === last[1]) {
		// A fan over each open end. The first and last points of a closed profile are the same.
		const corners = profile.slice(0, -1);
		const centre = corners
			.reduce(([r, a], point) => [r + point[0], a + point[1]], [0, 0])
			.map((sum) => sum / corners.length);
		for (const [angle, outward] of [
			[from, -1],
			[from + turn * 2 * Math.PI, 1]
		]) {
			const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
			const first = positions.length / 3;
			for (const [radius, along] of [centre, ...corners]) {
				positions.push(radius * cos, radius * sin, along);
				normals.push(-sin * outward, cos * outward, 0);
				tangents.push(cos, sin, 0, 1);
				uvs.push(radius, along);
			}
			corners.forEach((_, corner) => {
				indices.push(first, first + 1 + corner, first + 1 + ((corner + 1) % corners.length));
			});
		}
	}

	return meshFrom(name, scene, positions, normals, uvs, indices, tangents);
}

/** A point of a lattice. */
export type LatticePoint = {
	position: [x: number, y: number, z: number];
	uv: [u: number, v: number];
	/** How much of the light around it reaches the point, as `meshFrom` takes it. 1 if not given. */
	openness?: number;
};

/**
 * Skins a grid of points, `rows` by `columns`, where each point may be anywhere: a tyre's tread,
 * whose rows and columns follow the edges of its grooves. The surface faces the way a row's
 * direction crossed with a column's points. Faces that meet at more than 30 degrees keep a hard
 * edge between them, and the rest are smooth.
 *
 * `closed` joins the last row to the first. `point` is then asked for one row more, the first
 * again, so that its texture coordinates can go on from the last row's.
 */
export function lattice(
	name: string,
	scene: Scene,
	rows: number,
	columns: number,
	point: (row: number, column: number) => LatticePoint,
	closed = false
) {
	const points = Array.from({ length: (closed ? rows + 1 : rows) * columns }, (_, index) =>
		point(Math.floor(index / columns), index % columns)
	);
	const place = (index: number) => points[index].position;

	// Each grid point gathers the faces around it into groups that are smooth among themselves:
	// six numbers a group, the first face's direction and then the sum of them all.
	const groups: number[][] = Array.from({ length: rows * columns }, () => []);
	const corners: [point: number, group: number][] = [];
	const strips = closed ? rows : rows - 1;
	for (let row = 0; row < strips; row++) {
		for (let column = 0; column < columns - 1; column++) {
			const [a, b] = [row * columns + column, (row + 1) * columns + column];
			for (const triangle of [
				[a, b, b + 1],
				[a, b + 1, a + 1]
			]) {
				const [p, q, r] = triangle.map(place);
				const [ux, uy, uz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
				const [vx, vy, vz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
				const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
				const area = Math.hypot(...normal);
				// Where rows or columns come together, a face has no size, and is left out.
				if (area < 1e-12) continue;
				const unit = normal.map((part) => part / area);
				for (const corner of triangle) {
					const around = groups[corner % (rows * columns)];
					let group = 0;
					while (
						group < around.length &&
						around[group] * unit[0] + around[group + 1] * unit[1] + around[group + 2] * unit[2] <
							Math.cos(CREASE)
					) {
						group += 6;
					}
					if (group === around.length) around.push(...unit, 0, 0, 0);
					for (const axis of [0, 1, 2]) around[group + 3 + axis] += normal[axis];
					corners.push([corner, group]);
				}
			}
		}
	}

	const last = closed ? rows : rows - 1;
	/** The way the rows run past a grid point: from the row before it to the row after, and how far that is. */
	const run = (row: number, column: number) => {
		const before = place((row === 0 ? (closed ? rows - 1 : 0) : row - 1) * columns + column);
		const after = place((row === last ? (closed ? 1 : last) : row + 1) * columns + column);
		const along = [after[0] - before[0], after[1] - before[1], after[2] - before[2]];
		return { along, length: Math.hypot(...along) };
	};

	const positions: number[] = [];
	const normals: number[] = [];
	const tangents: number[] = [];
	const uvs: number[] = [];
	const openness: number[] = [];
	const vertices = new Map<number, number>();
	const indices = corners.map(([corner, group]) => {
		// The seam of a closed lattice has two vertices to a group, one for each end of the texture.
		const key = corner * 64 + group;
		let vertex = vertices.get(key);
		if (vertex === undefined) {
			vertex = positions.length / 3;
			vertices.set(key, vertex);
			const around = groups[corner % (rows * columns)];
			const length = Math.hypot(around[group + 3], around[group + 4], around[group + 5]);
			const [row, column] = [Math.floor(corner / columns), corner % columns];
			// Where the rows come together in one point, as at the middle of a cap, the point has
			// no direction along them of its own, and takes that of the point beside it in its row.
			let tangent = run(row, column);
			if (tangent.length < 1e-9) tangent = run(row, column === 0 ? 1 : column - 1);
			positions.push(...place(corner));
			normals.push(around[group + 3] / length, around[group + 4] / length, around[group + 5] / length);
			tangents.push(...tangent.along.map((part) => part / (tangent.length || 1)), 1);
			uvs.push(...points[corner].uv);
			openness.push(points[corner].openness ?? 1);
		}
		return vertex;
	});

	// A lattice that says nothing of openness carries none, so that it is drawn by the same
	// shader as any other part of its material.
	const given = points.some((each) => each.openness !== undefined);
	return meshFrom(name, scene, positions, normals, uvs, indices, tangents, given ? openness : undefined);
}

/** A cross-section of a swept bar: its centre, its two axes, and half its size along each. */
export type Station = {
	centre: Vector3;
	across: Vector3;
	up: Vector3;
	width: number;
	depth: number;
};

/**
 * Sweeps a rounded rectangle through a row of stations to make a bar, such as a spoke. Its ends
 * are left open, to be buried in the parts it joins. `rounding` is the corner radius as a fraction
 * of the shorter half-side.
 *
 * Texture coordinates run once around the section in u, and 0 to 1 along the bar in v.
 */
export function sweep(name: string, scene: Scene, stations: Station[], rounding: number) {
	const CORNER_STEPS = 4;
	const positions: number[] = [];
	const normals: number[] = [];
	const tangents: number[] = [];
	const uvs: number[] = [];
	const indices: number[] = [];
	const ring = 4 * (CORNER_STEPS + 1) + 1;

	stations.forEach(({ centre, across, up, width, depth }, station) => {
		const radius = rounding * Math.min(width, depth);
		// The section's outline: where each vertex is, and the way the outline faces there. The
		// last vertex repeats the first, so the texture can close around the section.
		const outline = Array.from({ length: ring }, (_, vertex) => {
			const corner = Math.floor(vertex / (CORNER_STEPS + 1)) % 4;
			const angle = ((corner + (vertex % (CORNER_STEPS + 1)) / CORNER_STEPS) * Math.PI) / 2;
			const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
			const x = (corner === 0 || corner === 3 ? 1 : -1) * (width - radius) + radius * cos;
			const y = (corner < 2 ? 1 : -1) * (depth - radius) + radius * sin;
			return { x, y, cos, sin };
		});
		// u is the distance around the outline, so a texture is not stretched over the flats and
		// squeezed around the corners.
		let travelled = 0;
		const reached = outline.map(({ x, y }, vertex) => {
			const before = outline[Math.max(vertex - 1, 0)];
			return (travelled += Math.hypot(x - before.x, y - before.y));
		});
		outline.forEach(({ x, y, cos, sin }, vertex) => {
			centre.add(across.scale(x)).addInPlace(up.scale(y)).toArray(positions, positions.length);
			across.scale(cos).addInPlace(up.scale(sin)).toArray(normals, normals.length);
			across.scale(-sin).addInPlace(up.scale(cos)).toArray(tangents, tangents.length);
			tangents.push(1);
			uvs.push(reached[vertex] / travelled, station / (stations.length - 1));
		});
		if (station === 0) return;
		const [here, before] = [station * ring, (station - 1) * ring];
		for (let vertex = 0; vertex < ring - 1; vertex++) {
			indices.push(before + vertex, here + vertex, here + vertex + 1);
			indices.push(before + vertex, here + vertex + 1, before + vertex + 1);
		}
	});

	return meshFrom(name, scene, positions, normals, uvs, indices, tangents);
}
