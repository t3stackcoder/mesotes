import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { WebGPUCacheRenderPipeline } from '@babylonjs/core/Engines/WebGPU/webgpuCacheRenderPipeline.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import { Scene } from '@babylonjs/core/scene.js';
import { compileShaders, createEffects, fitLamps, mergeCasters } from '@mesotes/webgpu/effects';
import { createEngine, setRenderScale } from '@mesotes/webgpu/engine';
import { createStudioEnvironment, SOFTBOXES } from '@mesotes/webgpu/environment';
import type { Hardware } from '@mesotes/webgpu/hardware';
import { material } from '@mesotes/webgpu/materials';
import { QUALITY, type Tier } from '@mesotes/webgpu/quality';
import { dataTexture } from '@mesotes/webgpu/textures';
import { autoTune, buildTier, pinnedLevel, type Reading } from '@mesotes/webgpu/tuner';
import { ease, LIFTING, TURN } from './parts.ts';
import { detailFrame, frameSpan, journey } from './playback.ts';
import { AXLE_HEIGHT, outlineAt, TYRE_RADIUS } from './tyre.ts';
import { createWheel } from './wheel.ts';

/**
 * How much of the room each place on the floor sees past the tyre that stands on it, as a picture
 * of the floor out to `reach` metres each way from under the wheel's middle, `size` texels
 * along each edge: black under the footprint, which sees none of it, and white at the picture's
 * edge. The tyre is taken as it is turned, a solid about the axle, and the room as equally bright
 * all over.
 */
function shadeUnderTyre(size: number, reach: number) {
	const [RAYS, STEPS, MILLIMETRE] = [128, 8, 0.001];
	// The tyre's outline, a millimetre at a time from the middle of the tread to beside the tyre.
	const outline = Float32Array.from({ length: 160 }, (_, along) => outlineAt(along * MILLIMETRE));
	// The ways light comes to a floor, each bringing an equal share of it.
	const rays = Array.from({ length: RAYS }, (_, ray) => {
		const [out, round] = [Math.sqrt((ray + 0.5) / RAYS), ray * Math.PI * (3 - Math.sqrt(5))];
		return [out * Math.cos(round), Math.sqrt(1 - out * out), out * Math.sin(round)];
	});
	const shade = new Uint8Array(size * size * 4).fill(255);
	// The tyre is the same in front as behind and on one side as the other, so a quarter is worked out.
	const half = size / 2;
	for (let texel = 0; texel < half * half; texel++) {
		const [column, row] = [texel % half, Math.floor(texel / half)];
		const [x, z] = [((column + 0.5) / half) * reach, ((row + 0.5) / half) * reach];
		let hidden = 0;
		for (const [dx, dy, dz] of rays) {
			// Where the ray is as near the axle as the tyre's crown, if it comes that near.
			const [a, b, c] = [dx * dx + dy * dy, x * dx - AXLE_HEIGHT * dy, x * x + AXLE_HEIGHT ** 2 - TYRE_RADIUS ** 2];
			const root = b * b - a * c;
			if (root <= 0) continue;
			const [from, to] = [Math.max((-b - Math.sqrt(root)) / a, 0), (-b + Math.sqrt(root)) / a];
			for (let step = 0; step < STEPS && to > 0; step++) {
				const far = from + ((step + 0.5) / STEPS) * (to - from);
				const radius = outline[Math.min(Math.round(Math.abs(z + far * dz) / MILLIMETRE), outline.length - 1)];
				if (Math.hypot(x + far * dx, far * dy - AXLE_HEIGHT) < radius) {
					hidden++;
					break;
				}
			}
		}
		// The shade is drawn out to nothing over the picture's outer third, so that it has no edge.
		const edge = Math.min((1 - Math.max(x, z) / reach) * 3, 1);
		const seen = 255 * (1 - (hidden / RAYS) * edge * edge * (3 - 2 * edge));
		for (const [u, v] of [[half + column, half + row], [half - 1 - column, half + row], [half + column, half - 1 - row], [half - 1 - column, half - 1 - row]]) {
			shade.fill(seen, (v * size + u) * 4, (v * size + u) * 4 + 3);
		}
	}
	return shade;
}

/** The machine's GPU, and the tuner's latest second of frames on it. */
export type Status = Reading & { hardware: string; geometry: Tier };

const OPENING_ANGLE = -2.25;
const OPENING_TILT = 1.38;
const DISTANCE = 1.8;

/**
 * Draws the wheel on a studio floor, while a camera goes all the way round it.
 * `hardware` is what the page's probe found. `report` is called once a second with what the
 * tuner measured. Getting the wheel on the screen takes a few seconds, and `announce` is told
 * each step of it as it begins, and as it goes on, with roughly how much of the wait is over by
 * then.
 *
 * Play and skip share one clock. Pause holds the last drawn frame. A visitor can
 * also seek directly, including when they have asked for reduced motion.
 *
 * Until the visitor reaches for the camera, it turns to stand beside the wheel as the wheel comes
 * apart, and back as the wheel goes together.
 */
export async function showWheel(
	canvas: HTMLCanvasElement,
	hardware: Hardware,
	report: (status: Status) => void,
	announce: (step: string, done: number) => void,
	position: (amount: number, manual: boolean) => void
) {
	// Each step holds the page still while it runs, so the page is given a frame to show the
	// step's name first.
	const begin = (step: string, done: number) => {
		announce(step, done);
		return new Promise<void>((shown) => requestAnimationFrame(() => setTimeout(shown)));
	};

	await begin('Building the wheel', 0.25);
	const engine = await createEngine(canvas, hardware.frameBudget);
	const scene = new Scene(engine);
	// Nothing here answers the pointer, so the scene need not look for what is under it.
	scene.skipPointerMovePicking = true;

	// A dark room with no far wall: the floor fades into the colour the frame is cleared to.
	const backdrop = new Color3(0.012, 0.012, 0.014);
	scene.clearColor = Color4.FromColor3(backdrop);
	scene.fogMode = Scene.FOGMODE_EXP2;
	// Fog is given as a display colour and the clear colour as light, so one is converted.
	scene.fogColor = backdrop.toGammaSpace();
	scene.fogDensity = 0.1;

	const centre = new Vector3(0, TYRE_RADIUS * 0.91, 0);
	const camera = new ArcRotateCamera('camera', OPENING_ANGLE, OPENING_TILT, DISTANCE, centre, scene);
	// A long lens, as a product is photographed with, and limits that keep the wheel in frame
	// and the camera above the floor.
	camera.fov = 0.5;
	camera.minZ = 0.05;
	camera.maxZ = 60;
	camera.lowerRadiusLimit = 0.45;
	camera.upperRadiusLimit = 4;
	camera.upperBetaLimit = Math.PI / 2 - 0.03;
	camera.wheelDeltaPercentage = 0.02;
	camera.panningSensibility = 0;
	camera.attachControl(canvas);

	// A lamp stands where each of the studio's softboxes is, so shadows agree with reflections. The
	// room lights every part, but only a lamp casts shadows on what does not mirror the room: the
	// rubber, the paint and the floor. So the lamps at the two large softboxes carry most of such a
	// part's light, and the room is turned down to make up for it (see below). The other lamps give
	// no light of their own: their shadows say what hides each softbox from a part that mirrors it
	// (see materials.ts).
	const LAMP_DISTANCE = 3;
	// A lamp's shadows are kept from this far above the middle of the wheel, toward the lamp, to
	// this far past it, where the wheel's shadow ends on the floor.
	const [LAMP_ABOVE, LAMP_BELOW] = [0.6, 1.2];
	const lamp = (name: string, toward: Vector3, intensity: number) => {
		const light = new DirectionalLight(name, toward.negate(), scene);
		light.position = centre.add(toward.scale(LAMP_DISTANCE));
		light.intensity = intensity;
		// A softbox is broad and a lamp is a point. This spreads the lamp's highlight as wide as
		// the softbox's, where rubber would otherwise glint. Lacquer and bare metal take no
		// highlight from a lamp at all (see materials.ts).
		light.radius = 0.4;
		light.shadowMinZ = LAMP_DISTANCE - LAMP_ABOVE;
		light.shadowMaxZ = LAMP_DISTANCE + LAMP_BELOW;
		return light;
	};
	const lamps = SOFTBOXES.map(({ toward }, index) => lamp(`lamp ${index}`, new Vector3(...toward), [5, 4][index] ?? 0));

	// The page's address may ask for a level, which the wheel is then built at and held at.
	const pinned = pinnedLevel(location.search);
	const geometry = pinned?.tier ?? buildTier(engine, hardware);
	const quality = QUALITY[geometry];
	const wheel = await createWheel(scene, quality);
	wheel.root.position.y = AXLE_HEIGHT;
	// What casts a shadow is sent to the GPU a second time, as one mesh. It goes now, a step before
	// the lamps' maps are made, so that the browser is not held up by both at once.
	const casters = mergeCasters(scene, wheel.casters);

	await begin('Lighting the studio', 0.55);
	// The floor is brightest under the wheel and falls away into the dark around it, as it does
	// where lamps are trained on one spot. Its picture is that pool of light, out to `REACH`
	// metres from the wheel. Past that the floor is as dark as the picture's edge.
	const [FLOOR, POOL, REACH] = [60, 256, 8];
	const pool = new Uint8Array(POOL * POOL * 4).fill(255);
	for (let texel = 0; texel < POOL * POOL; texel++) {
		const across = ((texel % POOL) + 0.5) / POOL - 0.5;
		const along = (Math.floor(texel / POOL) + 0.5) / POOL - 0.5;
		const lit = (1 + ((2 * REACH * Math.hypot(across, along)) / 2.2) ** 2) ** -2;
		// A picture holds colours as a display shows them, not as light.
		pool.fill(255 * lit ** (1 / 2.2), texel * 4, texel * 4 + 3);
	}
	const lit = dataTexture(scene, pool, POOL, POOL, true);
	lit.wrapU = lit.wrapV = Texture.CLAMP_ADDRESSMODE;
	lit.uScale = lit.vScale = FLOOR / (2 * REACH);
	lit.uOffset = lit.vOffset = (1 - lit.uScale) / 2;

	const floor = CreateGround('floor', { width: FLOOR, height: FLOOR }, scene);
	const floorLook = material(scene, 'floor', {
		colour: [0.065, 0.065, 0.069],
		picture: lit,
		metallic: 0,
		roughness: 0.5
	});
	// Fill the key's shadow with diffuse room light. The small contact patch
	// occludes that fill immediately beneath the tyre, even on low settings.
	floorLook.directIntensity = 0.76;
	floorLook.environmentIntensity = 0.26;
	floorLook.specularIntensity = 0;
	const [SHADE, SHADE_REACH] = [128, 0.5];
	const shade = dataTexture(scene, shadeUnderTyre(SHADE, SHADE_REACH), SHADE, SHADE);
	shade.wrapU = shade.wrapV = Texture.CLAMP_ADDRESSMODE;
	shade.uScale = shade.vScale = FLOOR / (2 * SHADE_REACH);
	shade.uOffset = shade.vOffset = (1 - shade.uScale) / 2;
	floorLook.ambientTexture = shade;
	floorLook.ambientTextureImpactOnAnalyticalLights = 0.65;
	floor.material = floorLook;
	// One shadow on the floor, the key's.
	for (const lamp of lamps.slice(1)) lamp.excludedMeshes.push(floor);
	for (const mesh of [floor, ...wheel.meshes]) {
		// A copy takes this from the part it copies.
		if (!mesh.isAnInstance) mesh.receiveShadows = true;
		// The camera keeps all of the wheel in its frame (see below), so no part is asked in
		// every frame whether it is in it.
		mesh.alwaysSelectAsActiveMesh = true;
	}

	await createStudioEnvironment(scene, quality.environmentSize);
	// Bare metal has no light but the room's, and at the room's full strength a machined face that
	// mirrors a softbox is one flat white. Turned down to here it keeps its form, and the marks of
	// the tool that cut it.
	scene.environmentIntensity = 0.65;

	// The wheel comes apart along its axle (see below), and a part that has gone along it is nearer
	// one lamp and further from another. A lamp's shadows reach as far as its frustum, which is
	// fitted here round the casters where they stand, in a wheel that reaches as far as `reach`
	// (see `fitLamps`).
	const whole = wheel.explode(0);
	const aim = (reach: typeof whole) => {
		const grown = Math.max(whole.front - reach.front, reach.back - whole.back);
		for (const lamp of lamps) {
			// A part that has gone along the axle is nearer the lamp or further from it by as much of
			// that as the lamp's ray runs along the axle, and a little is added.
			const gone = (Math.abs(lamp.direction.z) / lamp.direction.length() + 0.08) * grown;
			lamp.shadowMinZ = LAMP_DISTANCE - LAMP_ABOVE - gone;
			lamp.shadowMaxZ = LAMP_DISTANCE + LAMP_BELOW + gone;
		}
		fitLamps(lamps, wheel.casters);
	};
	aim(whole);

	await begin('Compiling the shaders', 0.65);

	// The step is told how far it has got: making the shaders takes it to 0.8, and compiling them
	// to 0.95. What is left is the tuner's.
	let told = 0.65;
	const tell = (done: number) => {
		if (done >= told + 0.01) announce('Compiling the shaders', (told = done));
	};
	/** How far the first level's shaders are compiled. Unset once they are, when the step is over. */
	let compiled: ((done: number) => void) | undefined = (done) => tell(0.8 + 0.15 * done);

	let scale = 1;
	let tier: Tier | undefined;
	let effects: ReturnType<typeof createEffects> | undefined;
	const tuner = autoTune(
		engine,
		hardware,
		(level) => {
			scale = level.scale;
			if (level.tier === tier) return;
			tier = level.tier;
			effects?.remove();
			effects = createEffects(scene, camera, lamps, wheel.meshes, casters, QUALITY[tier], (done) =>
				compiled?.(done)
			);
		},
		(reading) => report({ ...reading, hardware: hardware.gpu, geometry }),
		pinned
	);

	// The canvas follows its box on the page, the display's pixel ratio and the tuner's scale. The
	// lens's angle is measured across the box's shorter side, so the whole wheel is in the frame
	// in a tall window as it is in a wide one. Says whether the canvas changed size.
	const fit = () => {
		camera.fovMode =
			canvas.clientWidth < canvas.clientHeight
				? ArcRotateCamera.FOVMODE_HORIZONTAL_FIXED
				: ArcRotateCamera.FOVMODE_VERTICAL_FIXED;
		return setRenderScale(engine, scale);
	};
	fit();

	await compileShaders(scene, (done) => tell(0.65 + 0.15 * done));

	const still = matchMedia('(prefers-reduced-motion: reduce)');
	const pause = document.querySelector<HTMLInputElement>('#pause-motion');
	let manual = false;
	let held = false;
	let detail = false;
	let closeness = 0;
	let [apart, speed, before, orbit] = [0, 0, 0, 1];
	let way: { at: ReturnType<typeof journey>; elapsed: number; arrived: () => void } | undefined;
	let seek: number | undefined;
	let reach = whole;
	let span = TYRE_RADIUS * 2;
	let reframe = true;

	// Use the same revolution for both paths, even after a long idle orbit.
	const side = -0.25;
	const shot = () => {
		const offset = Math.round((camera.alpha - side) / TURN) * TURN;
		return {
			alpha: camera.alpha, beta: camera.beta,
			offset,
			turn: side + offset - camera.alpha
		};
	};
	let start = shot();

	// The mouse wheel zooms on what is under the cursor, which stays under it: the camera's target
	// is moved as the camera comes nearer (see below). Where the cursor was at the wheel's last
	// turn is kept here, from -1 at the canvas's left and bottom edges to 1 at its right and top,
	// until the zoom it began is over. A pinch or a key zooms on the middle of the picture.
	let cursor: { across: number; up: number } | undefined;
	const point = (event: WheelEvent) => {
		cursor = {
			across: (2 * event.offsetX) / Math.max(canvas.clientWidth, 1) - 1,
			up: 1 - (2 * event.offsetY) / Math.max(canvas.clientHeight, 1)
		};
	};
	canvas.addEventListener('wheel', point, { passive: true });

	/** Where the frame puts the camera's target, and how far from there zooming has taken it. */
	const [framed, pan] = [centre.clone(), Vector3.Zero()];
	// The target is kept on the wheel, so that the wheel can't be zoomed out of the picture, and
	// above the floor by as much as keeps the floor behind the lens's near plane.
	const retarget = () => {
		const most = Math.max(TYRE_RADIUS, (reach.back - reach.front) / 2);
		if (pan.length() > most) pan.scaleInPlace(most / pan.length());
		pan.y = Math.max(pan.y, camera.minZ - framed.y);
		framed.addToRef(pan, camera.target);
	};

	// Derive the frame from the pose, even when paused or heading back. The ratio
	// between the current and fitted radii is the visitor's zoom.
	const frame = () => {
		const aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
		const diameter = TYRE_RADIUS * 2;
		const length = reach.back - reach.front;
		const middle = (reach.front + reach.back - whole.front - whole.back) / 2;
		const focus = ease(closeness, [0, 1]) * ease(apart, [0, 0.085]);
		const close = detailFrame(apart, aspect);
		if (!manual) {
			const turn = ease(apart, [0, LIFTING[0]]);
			// Look across the gap as the brake clears the tyre, then show the disc face.
			const reveal = ease(apart, [0.18, 0.32]) * (1 - ease(apart, [0.43, 0.64]));
			const wide = start.alpha + start.turn * turn + 0.15 * reveal;
			camera.alpha = wide + (close.alpha + start.offset - wide) * focus;
			const tilt = start.beta + (1.12 - start.beta) * turn - 0.12 * ease(apart, [0.44, 0.7]);
			camera.beta = tilt + (close.beta - tilt) * focus;
		}
		const height = Math.max(canvas.clientHeight, 1);
		const controls = canvas.clientWidth < 640 ? 112 : 84;
		const room = Math.max(height - controls, height * 0.5);
		const minimum = diameter * Math.min(height, canvas.clientWidth) * 0.86 / room;
		const full = frameSpan(Math.max(minimum, diameter), length * 0.95, aspect);
		const next = full + (close.span - full) * focus;
		const y = TYRE_RADIUS * 0.91 - Math.max(0, minimum - diameter) / 2;
		framed.set(close.x * focus, y + (close.y - y) * focus, middle + (close.z - middle) * focus);
		retarget();
		camera.radius *= next / span;
		camera.upperRadiusLimit = 4 * Math.max(1, next / diameter);
		span = next;
		reframe = false;
	};

	// A picture that would come out as the last did is not drawn again. The canvas keeps the last,
	// and the GPU rests, where on a laptop its heat would in time slow it down. So a frame is drawn
	// while the picture changes, and for `LINGER` frames after: a part whose shaders were compiling
	// when it was due is drawn two frames after they are ready (see effects.ts).
	const LINGER = 3;
	/** How many more frames are to be drawn if nothing changes, and the camera's view in the last. */
	let [owed, viewed] = [LINGER, -1];
	// A GPU that is given nothing to draw slows its clock, and takes its first frames after at a
	// quarter of its pace: a wheel that set off in them would be seen to stutter. So the wheel sets
	// off once `WAKE` frames running have been drawn and have come on time, which they have while
	// the camera goes round. From a picture that stood still it waits for them, while that picture
	// is drawn again, and for `WAKE_MOST` seconds at most, on a machine whose frames never come on
	// time. The first frames after a rest are handed over before the GPU is known to be behind with
	// them, so it takes more than three to tell. `wake` has the picture drawn for `WAKE_FOR` frames
	// (see below), which is what the wait would have been at its longest.
	const [WAKE, WAKE_MOST, WAKE_FOR] = [4, 0.5, 30];
	/** How many frames running have been drawn on time, and when a wheel that waits for them sets off without them. */
	let [steady, wakeBy] = [0, 0];

	const go = (to: 0 | 1, seconds: 2 | 10, arrived: () => void) => {
		held = false;
		if (still.matches || (pause?.checked && seconds === 2)) {
			seek = to;
			way = undefined;
			speed = 0;
			arrived();
			return;
		}
		if (!way) tuner.beforePlay();
		wakeBy = way ? 0 : Number(document.timeline.currentTime) + WAKE_MOST * 1000;
		way = { at: journey(seek ?? apart, speed, to, seconds), elapsed: 0, arrived };
	};

	// The camera sets off once the wheel is shown, which is once its level is settled.
	let settled = false;
	await new Promise<void>((drawn) => {
		engine.runRenderLoop(() => {
			// A canvas loses its picture when its size changes. So it is fitted here, where the next
			// picture follows in the same frame, and not while new effects are drawn off stage
			// (see effects.ts), when the picture it holds is all there is to show. The camera waits
			// those frames out, and goes on from where that picture left it, and so does the wheel.
			const onStage = !camera.outputRenderTarget;
			const resized = onStage && fit();
			const now = Number(document.timeline.currentTime);
			const elapsed = Math.min((now - before) / 1000, 0.1);
			const running = onStage && settled && !pause?.checked && !still.matches;
			let moving = false;
			if (way && running && steady < WAKE && now < wakeBy) {
				tuner.excuse();
			} else if (way && running) {
				wakeBy = 0;
				way.elapsed += elapsed;
				const next = way.at(way.elapsed);
				seek = next.amount;
				speed = next.speed;
				if (next.done) {
					way.arrived();
					way = undefined;
				}
			}

			if (onStage && seek !== undefined) {
				if (apart === 0) start = shot();
				apart = seek;
				seek = undefined;
				reach = wheel.explode(apart);
				tuner.moving();
				aim(reach);
				effects?.redrawShadows();
				orbit = 0;
				moving = true;
				position(apart, manual);
			}
			if (onStage && closeness !== Number(detail)) {
				// Ease a change of lens while playing. Paused inspection is immediate.
				const step = running && !held && apart > 0 ? elapsed / 0.75 : 1;
				closeness = detail ? Math.min(1, closeness + step) : Math.max(0, closeness - step);
				reframe = true;
			}
			if (onStage && (moving || resized || reframe)) {
				if (!moving && apart === 0) start = shot();
				frame();
			} else if (running && !manual && !held && !way && apart === 0) {
				orbit = Math.min(orbit + elapsed, 1);
				camera.alpha += (TURN / 24) * elapsed * ease(orbit, [0.32, 1]);
			}
			const onTime = now - before < 1.5 * hardware.frameBudget;
			before = now;

			// The camera takes up what the visitor and its own way round ask of it here, and not as the
			// scene is drawn, so that it is known by now whether it has moved. It hands out the same
			// view, with the same number on it, for as long as it stands still.
			const radius = camera.radius;
			camera.update();
			if (camera.radius === radius) cursor = undefined;
			else if (cursor) {
				// The camera has come nearer its target along its own line of sight. The target is moved
				// across that line by as much as takes the camera along the line through the cursor
				// instead, so that whatever is on that line stays under the cursor. The view's first two
				// columns are the ways across and up the picture.
				const view = camera.getViewMatrix().m;
				const upright = camera.fovMode === ArcRotateCamera.FOVMODE_VERTICAL_FIXED;
				const aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
				const half = Math.tan(camera.fov / 2) * (radius - camera.radius);
				const across = cursor.across * half * (upright ? aspect : 1);
				const up = (cursor.up * half) / (upright ? 1 : aspect);
				pan.addInPlaceFromFloats(
					view[0] * across + view[1] * up,
					view[4] * across + view[5] * up,
					view[8] * across + view[9] * up
				);
				retarget();
			}
			// Babylon applies drag, keyboard and zoom inputs here. A tap or a
			// click that only gives the canvas focus leaves direction intact.
			if (!manual && (camera.inertialAlphaOffset || camera.inertialBetaOffset || camera.inertialRadiusOffset)) {
				manual = true;
				position(apart, manual);
			}
			const view = camera.getViewMatrix().updateFlag;
			// The picture changes with the camera, the wheel and the canvas, and while effects are
			// made off stage. It is drawn whether it changes or not while the tuner finds its level,
			// which it finds by timing frames, at a pinned level, which is there to be timed, and
			// while shaders compile.
			const changed = view !== viewed || moving || (way && running) || resized || !onStage;
			if (changed || !settled || pinned || WebGPUCacheRenderPipeline.NumPendingPipelines > 0) owed = LINGER;
			viewed = view;
			if (owed > 0) {
				owed--;
				steady = onTime ? steady + 1 : 0;
				scene.render(false);
			} else {
				steady = 0;
				tuner.idle();
			}
			if (onStage) drawn();
		});
	});

	// The first picture is drawn, at the level the tuner guessed at. It is shown at the level the
	// tuner finds the machine can hold.
	compiled = undefined;
	await begin('Tuning the picture', 1);
	await tuner.settled;
	settled = true;

	return {
		play(to: 0 | 1, arrived: () => void) {
			go(to, 10, arrived);
		},
		skip(to: 0 | 1, arrived: () => void) {
			go(to, 2, arrived);
		},
		pause() {
			way = undefined;
			speed = 0;
			held = true;
		},
		seek(amount: number) {
			way = undefined;
			speed = 0;
			held = true;
			seek = amount;
		},
		detail(enabled: boolean) {
			detail = enabled;
			reframe = true;
		},
		reset() {
			manual = false;
			held = false;
			camera.inertialAlphaOffset = camera.inertialBetaOffset = camera.inertialRadiusOffset = 0;
			camera.alpha = OPENING_ANGLE;
			camera.beta = OPENING_TILT;
			camera.radius = DISTANCE * span / (2 * TYRE_RADIUS);
			cursor = undefined;
			pan.setAll(0);
			start = shot();
			reframe = true;
			position(apart, manual);
		},
		wake() {
			owed = Math.max(owed, WAKE_FOR);
		},
		dispose() {
			tuner.stop();
			canvas.removeEventListener('wheel', point);
			engine.dispose();
		}
	};
}

/** The wheel on the screen: what `showWheel` resolves with. */
export type Shown = Awaited<ReturnType<typeof showWheel>>;
