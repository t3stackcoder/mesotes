import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { Curve3 } from '@babylonjs/core/Maths/math.path.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh.js';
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
	wind(positions, normals, indices);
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

/** Winds each triangle to face the way the normals at its corners point. */
function wind(positions: number[], normals: number[], indices: number[]) {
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
}

/** The shapes that meshes cast their shadows as, where those are not their own (see `castAs`). */
const shadowShapes = new WeakMap<AbstractMesh, { positions: Float32Array; indices: Uint32Array }>();

/**
 * Has a mesh cast its shadow as a coarser shape of itself, which is given as `meshFrom` takes one
 * and stands where the mesh does. A lamp's map can't show what is finer than its texels, and
 * every triangle that casts a shadow is drawn into every lamp's map.
 */
export function castAs(mesh: Mesh, positions: number[], normals: number[], indices: number[]) {
	wind(positions, normals, indices);
	shadowShapes.set(mesh, { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) });
}

/** The shape a mesh casts its shadow as: the one it was given, or its own. A copy casts what the mesh it copies does. */
export function shadowShape(mesh: AbstractMesh) {
	const source = (mesh as InstancedMesh).sourceMesh ?? mesh;
	return (
		shadowShapes.get(source) ?? {
			positions: source.getVerticesData(VertexBuffer.PositionKind) ?? [],
			indices: source.getIndices() ?? []
		}
	);
}

/**
 * A profile, as the rows of vertices that turning it makes. A point at a hard corner makes two
 * rows, one for the normal of each side, and `strips` pairs the rows that a band of triangles
 * joins: one pair for each side of the profile. A row's `v` is how far along the profile it is,
 * from 0 to 1.
 */
function rowsOf(profile: ProfilePoint[]) {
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
	return { rows, strips, total };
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
	const { rows, strips } = rowsOf(profile);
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
 * are left open, to be buried in the parts it joins, unless it is `capped`: then each is closed
 * flat. `rounding` is the corner radius as a fraction of the shorter half-side.
 *
 * Texture coordinates run once around the section in u, and 0 to 1 along the bar in v.
 */
export function sweep(name: string, scene: Scene, stations: Station[], rounding: number, capped = false) {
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
	if (capped) {
		// A fan over each end, about its middle, which looks back along the bar.
		for (const [station, beside] of [
			[0, 1],
			[stations.length - 1, stations.length - 2]
		]) {
			const { centre } = stations[station];
			const outward = centre.subtract(stations[beside].centre).normalize();
			const first = positions.length / 3;
			for (let vertex = -1; vertex < ring - 1; vertex++) {
				positions.push(...(vertex < 0 ? centre.asArray() : positions.slice((station * ring + vertex) * 3, (station * ring + vertex) * 3 + 3)));
				outward.toArray(normals, normals.length);
				stations[station].across.toArray(tangents, tangents.length);
				tangents.push(1);
				uvs.push(0.5, station ? 1 : 0);
				if (vertex >= 0) indices.push(first, first + 1 + vertex, first + 1 + ((vertex + 1) % (ring - 1)));
			}
		}
	}

	return meshFrom(name, scene, positions, normals, uvs, indices, tangents);
}

/** A row of round holes drilled in one side of a turned part (see `drilled`). Lengths are in metres. */
export type Holes = {
	/** How many there are, at even steps around the axis. The first is at the angle `first`. */
	count: number;
	first?: number;
	/** How far along the side from its first point their middles are: halfway, unless given. */
	at?: number;
	radius: number;
	/** How deep a hole's wall goes. A hole of no depth is the far mouth of one drilled from the other side. */
	depth: number;
	/** A blind hole has a floor. */
	floor?: boolean;
	/** How far a hole's mouth is countersunk. */
	sink?: number;
};

/**
 * Turns a profile about the z axis as `revolve` does, and drills a row of round holes square
 * into some of its sides: a flange with its bolt holes, or a hub with sockets in its back.
 * `holes` says which sides, by number: side 0 is from the profile's first point to its second.
 * A drilled side is flat to both its edges, and every hole in it has a wall. Each hole has a
 * cell of its side to itself, and the cells share the vertices on their edges, so the side has
 * no seams. Its edges are divided as the sides beside it are, so it meets them point for point.
 *
 * Texture coordinates are as `revolve` gives them, and down a hole v goes on at the same scale.
 * A hole is darker inside: every vertex says how open it is, for a material made with `openness`.
 */
export function drilled(
	name: string,
	scene: Scene,
	profile: ProfilePoint[],
	holes: Record<number, Holes>,
	segments: number
) {
	const TURN = 2 * Math.PI;
	const HOLE_SIDES = 16;
	const { rows, strips, total } = rowsOf(profile);
	const [positions, normals, tangents, uvs, openness, indices]: number[][] = [[], [], [], [], [], []];
	const vertex = (position: number[], normal: number[], tangent: number[], uv: number[], open: number) => {
		positions.push(...position);
		normals.push(...normal);
		tangents.push(...tangent, 1);
		uvs.push(...uv);
		openness.push(open);
		return positions.length / 3 - 1;
	};

	// The sides that are not drilled, as `revolve` turns them.
	const plain = strips.filter((_, side) => !holes[side]);
	const turned = [...new Set(plain.flat())];
	for (let step = 0; step <= segments; step++) {
		const angle = (step / segments) * TURN;
		const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
		for (const row of turned) {
			const { point, normal, v } = rows[row];
			vertex([point[0] * cos, point[0] * sin, point[1]], [normal[0] * cos, normal[0] * sin, normal[1]], [-sin, cos, 0], [step / segments, v], 1);
		}
	}
	for (let step = 0; step < segments; step++) {
		const [here, next] = [step * turned.length, (step + 1) * turned.length];
		for (const strip of plain) {
			const [a, b] = strip.map((row) => turned.indexOf(row));
			indices.push(here + a, next + a, next + b, here + a, next + b, here + b);
		}
	}

	for (const [side, { count, first = 0, at, radius, depth, floor = false, sink = 0 }] of Object.entries(holes)) {
		const [from, to] = [profile[Number(side)], profile[Number(side) + 1]];
		const width = Math.hypot(to[0] - from[0], to[1] - from[1]);
		/** The way the side runs, in the profile's plane. It faces across that. */
		const [dr, da] = [(to[0] - from[0]) / width, (to[1] - from[1]) / width];
		/** v at a distance along the side, or on down a hole. */
		const before = rows[strips[Number(side)][0]].v;
		const vAt = (far: number) => before + far / total;
		const row = at ?? width / 2;
		const [rowRadius, rowAlong] = [from[0] + row * dr, from[1] + row * da];
		// A hole's cell reaches this far from its middle each way: past its mouth, and no more than
		// half of the way on to either edge of the side.
		const mouth = radius + sink;
		const half = Math.min(1.5 * mouth, (mouth + row) / 2, (mouth + width - row) / 2);
		/** The angle a cell spans either side of its hole. */
		const spread = half / (rowRadius - half * Math.abs(dr));
		/** A vertex of the side's own face, at an angle about the axis and a distance along the side. */
		const onSide = (angle: number, far: number) => {
			const [cos, sin, out] = [Math.cos(angle), Math.sin(angle), from[0] + far * dr];
			return vertex([out * cos, out * sin, from[1] + far * da], [da * cos, da * sin, -dr], [-sin, cos, 0], [angle / TURN, vAt(far)], 1);
		};

		// The band the holes are in is a grid: along the side, a line at each edge of the holes'
		// cells and one through their middles, and around it, the same three lines for each hole
		// and then enough between two holes to follow the curve.
		const lines = [row - half, row, row + half];
		const pitch = TURN / count;
		const between = Math.max(Math.ceil(((pitch - 2 * spread) / TURN) * segments), 1);
		const around: number[] = [];
		for (let hole = 0; hole < count; hole++) {
			const middle = first + hole * pitch;
			around.push(middle - spread, middle);
			for (let step = 0; step < between; step++) around.push(middle + spread + (step * (pitch - 2 * spread)) / between);
		}
		// The seam has two columns, one for each end of the texture.
		around.push(around[0] + TURN);
		const grid = around.flatMap((angle) => lines.map((far) => onSide(angle, far)));
		const gridAt = (column: number, line: number) => grid[column * lines.length + line];
		for (let column = 0; column < around.length - 1; column++) {
			// A hole's cell is filled in about its hole.
			if (column % (2 + between) < 2) continue;
			for (let line = 0; line < lines.length - 1; line++) {
				const [a, b, c, d] = [gridAt(column, line), gridAt(column + 1, line), gridAt(column + 1, line + 1), gridAt(column, line + 1)];
				indices.push(a, b, c, a, c, d);
			}
		}
		// Each edge of the side is divided as a side that is not drilled is, from the first such
		// angle the grid comes to. Between an edge and the grid is a band of triangles: each goes on
		// along whichever of the two has the nearer point to go on to.
		const start = Math.ceil((around[0] / TURN) * segments);
		const steps = Array.from({ length: segments + 1 }, (_, step) => ((start + step) / segments) * TURN);
		for (const far of [0, width]) {
			const edge = { angles: steps, points: steps.map((angle) => onSide(angle, far)) };
			const band = { angles: around, points: around.map((_, column) => gridAt(column, far ? 2 : 0)) };
			// The row nearer the side's first point, and the one further from it.
			const [near, beyond] = far ? [band, edge] : [edge, band];
			let [here, there] = [0, 0];
			while (here < near.points.length - 1 || there < beyond.points.length - 1) {
				const onNear =
					there === beyond.points.length - 1 ||
					(here < near.points.length - 1 && near.angles[here + 1] <= beyond.angles[there + 1]);
				if (onNear) {
					indices.push(near.points[here], near.points[here + 1], beyond.points[there]);
					here++;
				} else {
					indices.push(near.points[here], beyond.points[there + 1], beyond.points[there]);
					there++;
				}
			}
		}

		/** The eight grid points around a cell's middle, in order about it: first the one a step on around the axis. */
		const EDGE = [
			[2, 1],
			[2, 2],
			[1, 2],
			[0, 2],
			[0, 1],
			[0, 0],
			[1, 0],
			[2, 0]
		];
		// How much light reaches the foot of a hole's wall, and its floor: what comes in at its mouth.
		const shut = depth > 0 ? radius / Math.hypot(radius, depth) : 1;
		for (let hole = 0; hole < count; hole++) {
			const middle = first + hole * pitch;
			const [cos, sin] = [Math.cos(middle), Math.sin(middle)];
			// The hole's own frame: around the axis, along the side, and out of the side's face.
			const [round, run, out] = [
				[-sin, cos, 0],
				[dr * cos, dr * sin, da],
				[da * cos, da * sin, -dr]
			];
			const centre = [rowRadius * cos, rowRadius * sin, rowAlong];
			/**
			 * A point this far from the hole's axis, at a step about it, and this far down the hole:
			 * where it is, the way out from the hole's axis there, and the way on around it.
			 */
			const ringAt = (step: number, size: number, down: number) => {
				const [x, y] = [Math.cos((step / HOLE_SIDES) * TURN), Math.sin((step / HOLE_SIDES) * TURN)];
				const away = [0, 1, 2].map((axis) => x * round[axis] + y * run[axis]);
				return {
					at: centre.map((part, axis) => part + size * away[axis] - down * out[axis]),
					away,
					on: [0, 1, 2].map((axis) => -y * round[axis] + x * run[axis])
				};
			};
			// The mouth, on the side's own face, which need not be flat: where a hole drilled square
			// to it breaks it. An angle is kept beside the hole's own, so the texture does not wrap
			// inside a cell.
			const mouths = Array.from({ length: HOLE_SIDES }, (_, step) => {
				const [x, y, z] = ringAt(step, mouth, 0).at;
				const angle = Math.atan2(y, x) - middle;
				return onSide(
					middle + Math.atan2(Math.sin(angle), Math.cos(angle)),
					row + (Math.hypot(x, y) - rowRadius) * dr + (z - rowAlong) * da
				);
			});
			// The mouth is joined to the cell's edge by a fan from each edge point.
			const edge = EDGE.map(([column, line]) => gridAt(hole * (2 + between) + column, line));
			edge.forEach((corner, k) => {
				for (const step of [2 * k - 1, 2 * k]) {
					indices.push(corner, mouths[(step + HOLE_SIDES) % HOLE_SIDES], mouths[(step + 1) % HOLE_SIDES]);
				}
				indices.push(corner, mouths[(2 * k + 1) % HOLE_SIDES], edge[(k + 1) % 8]);
			});

			// Inside the hole: the countersink, a cone from the mouth down to the bore, then the
			// bore's wall, and its floor. A wall is a band between two rings of as many points, each
			// given by its size and how far down the hole it is. It leans back by `lean`.
			const wall = (near: number[], far: number[], lean: number, open: number[]) => {
				const start = positions.length / 3;
				const level = Math.sqrt(1 - lean * lean);
				for (let step = 0; step <= HOLE_SIDES; step++) {
					[near, far].forEach(([size, down], end) => {
						const ring = ringAt(step, size, down);
						vertex(
							// A ring at the mouth is on the side's own face.
							down === 0 ? positions.slice(mouths[step % HOLE_SIDES] * 3, mouths[step % HOLE_SIDES] * 3 + 3) : ring.at,
							ring.away.map((part, axis) => out[axis] * lean - part * level),
							ring.on,
							[step / HOLE_SIDES, vAt(row + size + down)],
							open[end]
						);
					});
					if (step === HOLE_SIDES) continue;
					const here = start + step * 2;
					indices.push(here, here + 2, here + 3, here, here + 3, here + 1);
				}
			};
			const throat = Math.max(shut, 0.6);
			if (sink > 0) wall([mouth, 0], [radius, sink], Math.SQRT1_2, [1, throat]);
			if (depth > sink) wall([radius, sink], [radius, depth], 0, [throat, shut]);
			if (floor) {
				const middleOf = vertex(
					centre.map((part, axis) => part - depth * out[axis]),
					out,
					round,
					[0.5, vAt(row + depth)],
					shut
				);
				const around = Array.from({ length: HOLE_SIDES }, (_, step) =>
					vertex(ringAt(step, radius, depth).at, out, round, [0.5, vAt(row + depth + radius)], shut)
				);
				around.forEach((here, step) => indices.push(middleOf, here, around[(step + 1) % HOLE_SIDES]));
			}
		}
	}

	return meshFrom(name, scene, positions, normals, uvs, indices, tangents, openness);
}
