import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { WebGPUCacheRenderPipeline } from '@babylonjs/core/Engines/WebGPU/webgpuCacheRenderPipeline.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import { Scene } from '@babylonjs/core/scene.js';
import gsap from 'gsap';
import { createEffects, mergeCasters } from '#lib/webgpu/effects.ts';
import { createEngine, setRenderScale } from '#lib/webgpu/engine.ts';
import { createStudioEnvironment, SOFTBOXES } from '#lib/webgpu/environment.ts';
import type { Hardware } from '#lib/webgpu/hardware.ts';
import { material } from '#lib/webgpu/materials.ts';
import { QUALITY, TIERS, type Tier } from '#lib/webgpu/quality.ts';
import { dataTexture } from '#lib/webgpu/textures.ts';
import { autoTune, buildTier, type Level, type Reading } from '#lib/webgpu/tuner.ts';
import { PARTING } from './parts.ts';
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

/**
 * The level the page's address asks for, as `?level=ultra@1.5` does: a tier, and the resolution
 * as a fraction of the display's, to at most twice it. The wheel is then built at that tier and
 * held at that level (see tuner.ts), so that a picture or a timing can be made again at the same
 * level. An address that asks for none, or for one there isn't, leaves the level to the tuner.
 */
function pinnedLevel(): Level | undefined {
	const asked = new URLSearchParams(location.search).get('level')?.split('@') ?? [];
	const [tier, scale] = [asked[0] as Tier, Number(asked[1])];
	return asked.length === 2 && TIERS.includes(tier) && scale > 0 && scale <= 2 ? { tier, scale } : undefined;
}

/** The machine's GPU, and the tuner's latest second of frames on it. */
export type Status = Reading & { hardware: string };

/**
 * How long the wheel takes, in seconds, to come all the way apart at the pace it is played at,
 * and at the pace it goes straight to either end at. And how long it takes to get up to its pace,
 * or to come to a stop from it.
 */
const [PLAY, SKIP, EASE] = [10, 2, 0.5];
/**
 * Where the camera stands to see the wheel apart: beside it, and this far round toward the back of
 * it, in radians. From there the pieces are in a row, and none of them hides the one behind.
 */
const BESIDE = 0.5;

/**
 * Draws the wheel on a studio floor, while a camera goes all the way round it.
 * `hardware` is what the page's probe found. `report` is called once a second with what the
 * tuner measured. Getting the wheel on the screen takes a few seconds, and `announce` is told
 * each step of it as it begins, and as it goes on, with roughly how much of the wait is over by
 * then.
 *
 * Resolves, once the wheel is on the canvas at the level of detail it will be shown at, with what
 * takes it apart and puts it back together. `play` sets it going at a steady pace toward 1, where
 * it is all apart, or toward 0, where it is whole, and calls `arrived` when it gets there. `skip`
 * takes it all the way in two seconds, or at once for a visitor who asks for less motion. `pause`
 * brings it to a stop. It sets off, turns back and stops gently. `dispose` stops everything and
 * frees the GPU.
 *
 * Until the visitor reaches for the camera, it turns to stand beside the wheel as the wheel comes
 * apart, and back as the wheel goes together.
 */
export async function showWheel(
	canvas: HTMLCanvasElement,
	hardware: Hardware,
	report: (status: Status) => void,
	announce: (step: string, done: number) => void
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

	const centre = new Vector3(0, TYRE_RADIUS * 0.95, 0);
	const camera = new ArcRotateCamera('camera', -2.25, 1.38, 1.75, centre, scene);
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
	// rubber, the paint and the floor. So the lamps at the two large softboxes carry about half of
	// such a part's light. Were they to carry more, the tyre would be pale beside the lacquer and
	// the metal, which only the room lights. The other lamps give no light of their own: their
	// shadows say what hides each softbox from a part that mirrors it (see materials.ts).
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
	const lamps = SOFTBOXES.map(({ toward }, index) => lamp(`lamp ${index}`, new Vector3(...toward), [2.5, 2][index] ?? 0));

	const pinned = pinnedLevel();
	const quality = QUALITY[pinned?.tier ?? buildTier(engine, hardware)];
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
	// The floor is lit by the key and little else, so the wheel's shadow on it is deep. A floor
	// that mirrored the softboxes as the wheel does would be grey to the horizon from wherever
	// they are in view.
	floorLook.environmentIntensity = 0.07;
	floorLook.specularIntensity = 0;
	// The tyre stands between the floor under it and the room, and the floor is darkest where
	// they touch. About half of a studio floor's light is its key's, which the tyre hides only
	// where its shadow falls. The rest comes from all over the room, and here the lamp carries
	// that too, so the shade takes half of the lamp's light as it takes the room's.
	const [SHADE, SHADE_REACH] = [128, 0.5];
	const shade = dataTexture(scene, shadeUnderTyre(SHADE, SHADE_REACH), SHADE, SHADE);
	shade.wrapU = shade.wrapV = Texture.CLAMP_ADDRESSMODE;
	shade.uScale = shade.vScale = FLOOR / (2 * SHADE_REACH);
	shade.uOffset = shade.vOffset = (1 - shade.uScale) / 2;
	floorLook.ambientTexture = shade;
	floorLook.ambientTextureImpactOnAnalyticalLights = 0.5;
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

	// The wheel comes apart along its axle (see below), and a part that has gone along it is nearer
	// one lamp and further from another. A lamp's shadows reach as far as its frustum, which is
	// fitted here round the casters where they are once the wheel is `amount` apart, and is then
	// held. A lamp left to fit its own does so in every frame, and whatever a shadow falls on is
	// then sent to the GPU again in every frame the wheel moves in.
	const whole = wheel.explode(0);
	const fitted = new Matrix();
	const aim = (amount: number) => {
		const reach = wheel.explode(amount);
		for (const caster of wheel.casters) caster.computeWorldMatrix(true);
		const grown = Math.max(whole.front - reach.front, reach.back - whole.back);
		for (const lamp of lamps) {
			// A part that has gone along the axle is nearer the lamp or further from it by as much of
			// that as the lamp's ray runs along the axle, and a little is added.
			const gone = (Math.abs(lamp.direction.z) / lamp.direction.length() + 0.08) * grown;
			lamp.shadowMinZ = LAMP_DISTANCE - LAMP_ABOVE - gone;
			lamp.shadowMaxZ = LAMP_DISTANCE + LAMP_BELOW + gone;
			// The lamp looks along its shadows, as the generator of them has it look.
			const view = Matrix.LookAtLH(lamp.position, lamp.position.add(lamp.getShadowDirection().normalizeToNew()), Vector3.Up());
			lamp.autoUpdateExtends = true;
			lamp.setShadowProjectionMatrix(fitted, view, wheel.casters);
			lamp.autoUpdateExtends = false;
			// A shadow's edge is as soft as a share of its lamp's frustum is wide (see effects.ts). The
			// frustum is made as tall as it is wide, so that the edge is as soft one way as the other.
			const half = Math.max(lamp.orthoRight - lamp.orthoLeft, lamp.orthoTop - lamp.orthoBottom) / 2;
			const [across, up] = [(lamp.orthoLeft + lamp.orthoRight) / 2, (lamp.orthoBottom + lamp.orthoTop) / 2];
			[lamp.orthoLeft, lamp.orthoRight] = [across - half, across + half];
			[lamp.orthoBottom, lamp.orthoTop] = [up - half, up + half];
		}
	};
	aim(0);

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
		(reading) => report({ ...reading, hardware: hardware.gpu }),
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

	// For a visitor who asks for less motion, the wheel stands still at its first view.
	const still = matchMedia('(prefers-reduced-motion: reduce)');
	let round: gsap.core.Tween | undefined;
	const motion = gsap.context(() => {
		if (still.matches) return;

		// The camera goes all the way round the wheel, once every 24 seconds, across its face
		// first. The wheel stands still on its axle, so that its lettering can be read on the way.
		// It sets off when the first picture is drawn (see below), and waits while the wheel is apart.
		round = gsap.to(camera, {
			alpha: camera.alpha + 2 * Math.PI,
			duration: 24,
			ease: 'none',
			repeat: -1,
			paused: true
		});
	});
	// The view is the scene's to choose until the visitor reaches for it, and theirs from that
	// moment. The tween is forgotten as well as killed: one that is killed while it waits sets off
	// again when it is told to go on.
	let directed = true;
	const release = () => {
		directed = false;
		round?.kill();
		round = undefined;
	};
	for (const reach of ['pointerdown', 'wheel', 'keydown']) {
		canvas.addEventListener(reach, release, { once: true });
	}
	// The header's switch pauses this scene as it pauses the others.
	const pause = document.querySelector<HTMLInputElement>('#pause-motion');
	const setPaused = () => gsap.globalTimeline.paused(pause?.checked ?? false);
	pause?.addEventListener('change', setPaused);
	setPaused();

	// A part's shaders are made when it is first asked whether it is ready, and the browser's GPU
	// process reads them before it does anything else, the drawing of the curtain included. The
	// scene asks every part at once, which stops the curtain's light for a fifth of a second at a
	// time. So the parts are asked here, one by one. After each that has new shaders, the page
	// waits for a frame, which the browser gives it when that process has drawn the curtain again.
	// The page then writes no faster than the process reads, and the curtain is drawn between one
	// part's shaders and the next's.
	// No part has shaders made until the table Babylon reads reflections from is ready, which it
	// says of itself and gives no sign of. And the shaders made are the ones the parts are drawn
	// with only once the scene has set up the pass that ambient occlusion reads, as it does before
	// it asks.
	while (!scene.environmentBRDFTexture.isReady()) await new Promise((later) => setTimeout(later, 16));
	scene.prePassRenderer?.update();
	const made = new Set<unknown>();
	for (const [index, mesh] of scene.meshes.entries()) {
		mesh.isReady(true);
		const effect = mesh.subMeshes?.[0]?.effect;
		if (!effect || made.has(effect)) continue;
		made.add(effect);
		tell(0.65 + (0.15 * index) / scene.meshes.length);
		await new Promise((shown) => effect.executeWhenCompiled(() => requestAnimationFrame(shown)));
	}
	await scene.whenReadyAsync();

	// The wheel comes apart along its axle. The camera keeps the middle of it in the middle of the
	// frame, and stands back as the wheel grows: by as much as it has grown, so that a visitor who
	// has come closer stays closer.

	/**
	 * What the lens's angle must span, which is measured across the frame's shorter side (see
	 * `fit`). Whole, the wheel is as wide as it is tall from any side. Apart, it is longest seen
	 * from beside it, where it is as long as it reaches along the axle. The frame holds its
	 * height one way and its length the other.
	 */
	const spanOf = ({ front, back }: typeof whole) => {
		const [tall, long] = [2 * TYRE_RADIUS, Math.max(back - front, 2 * TYRE_RADIUS)];
		const [width, height] = [canvas.clientWidth, canvas.clientHeight];
		return width < height ? Math.max(long, (tall * width) / height) : Math.max(tall, (long * height) / width);
	};
	let span = spanOf(whole);

	// How far apart the wheel is, how fast that is changing, in amounts a second, and where it is on
	// its way to: from one amount to another, at so many amounts a second at most, or to a stop
	// short of there if it is `stopping`. It gets up to its pace, and comes down from it, over
	// `EASE` seconds, so that it sets off, turns back and stops gently.
	// The camera stands back from what the lens spanned as the wheel set off to what it must span
	// where the wheel is going, a little at every step of the way. Were it to stand back only as
	// the wheel outgrew the frame, it would wait most of the way and then go all at once.
	let [apart, speed] = [0, 0];
	let way:
		| { from: number; to: number; pace: number; stopping: boolean; spans: [from: number, to: number]; arrived?: () => void }
		| undefined;
	// Where the camera was when the wheel left whole, and how far round it turns from there to
	// stand beside the wheel: to the nearer side of it, the shorter way round. It is beside the
	// wheel by the time the groups behind the wheel have parted, and back where it was when the
	// wheel is whole again, to go on round from there.
	let turn = { from: 0, by: 0 };
	/** When the last frame was shown from, as the browser gave it. */
	let before = 0;

	// A picture that would come out as the last did is not drawn again. The canvas keeps the last,
	// and the GPU rests, where on a laptop its heat would in time slow it down. So a frame is drawn
	// while the picture changes, and for `LINGER` frames after: a part whose shaders were compiling
	// when it was due is drawn two frames after they are ready (see effects.ts).
	const LINGER = 3;
	/** How many more frames are to be drawn if nothing changes, and the camera's view in the last. */
	let [owed, viewed] = [LINGER, -1];

	/**
	 * Sets the wheel on its way to an amount apart, from 0, where it is whole, to 1, at `pace`
	 * amounts a second. At an endless pace it is there in the next frame.
	 */
	const go = (to: number, pace: number, arrived?: () => void) => {
		if (apart === 0) {
			// The camera's own way round waits from here, where the camera is to come back to.
			round?.pause();
			const ways = [BESIDE, Math.PI - BESIDE].map(
				(beside) => ((((beside - camera.alpha) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI
			);
			turn = { from: camera.alpha, by: Math.abs(ways[0]) < Math.abs(ways[1]) ? ways[0] : ways[1] };
		}
		// The lamps' shadows reach all the wheel reaches on the way, which is where it is wider.
		aim(Math.max(apart, to));
		way = { from: apart, to, pace, stopping: false, spans: [span, spanOf(wheel.explode(to))], arrived };
		wheel.explode(apart);
	};
	/** Leaves the wheel where it is, with the lamps' shadows fitted to it there. */
	const rest = () => {
		way = undefined;
		speed = 0;
		aim(apart);
		effects?.redrawShadows();
		owed = LINGER;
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
			round?.paused(!onStage || !settled || apart > 0 || way !== undefined);

			// The wheel is placed where it has got to by the time this frame is shown from, which the
			// browser gives, and not by the time the page came to draw it, which is late by however long
			// the page was busy. Frames are a frame budget apart (see engine.ts), so it moves by even
			// steps. A frame that comes long after the last, as the first does when the visitor comes
			// back to the page, counts as a tenth of a second.
			const now = Number(document.timeline.currentTime);
			if (way && onStage) {
				const elapsed = Math.min((now - before) / 1000, 0.1);
				let done = way.pace === Infinity;
				if (!done) {
					const [left, ahead] = [Math.abs(way.to - apart), Math.sign(way.to - apart)];
					// Its speed changes by this much a second: enough to reach its pace, or to shed a
					// greater speed that an earlier way left it with, in `EASE` seconds.
					const ramp = Math.max(way.pace, Math.abs(speed)) / EASE;
					// It goes no faster than it can stop from in what is left of the way, and no slower
					// than gets it there.
					const most = Math.max(Math.sqrt(2 * left * ramp), ramp * elapsed);
					const wanted = way.stopping ? 0 : ahead * Math.min(way.pace, most);
					speed += Math.min(Math.max(wanted - speed, -ramp * elapsed), ramp * elapsed);
					const next = apart + speed * elapsed;
					done = way.stopping ? speed === 0 : (way.to - next) * ahead <= 0;
					// A wheel that is turned back goes on a little the way it was going, and no further
					// than either end.
					apart = Math.min(Math.max(next, 0), 1);
				}
				if (done && !way.stopping) apart = way.to;
				const reach = wheel.explode(apart);
				camera.target.z = (reach.front + reach.back - whole.front - whole.back) / 2;
				if (directed) {
					const turned = Math.min(apart / PARTING[1], 1);
					camera.alpha = turn.from + turn.by * turned * turned * (3 - 2 * turned);
				}
				const through = way.to === way.from ? 1 : (apart - way.from) / (way.to - way.from);
				// Never nearer than keeps all of the wheel in the frame.
				const grown = Math.max(way.spans[0] * (way.spans[1] / way.spans[0]) ** through, spanOf(reach)) / span;
				span *= grown;
				camera.upperRadiusLimit = (camera.upperRadiusLimit ?? 0) * grown;
				camera.radius *= grown;
				effects?.redrawShadows();
				// A frame the wheel moves in draws its shadows again, and costs more than the frames the
				// level was found on. A change of level would stop the wheel until its effects were made.
				tuner.excuse();
				if (done) {
					const { arrived, stopping } = way;
					rest();
					if (!stopping) arrived?.();
				}
			}
			before = now;

			// The camera takes up what the visitor and its own way round ask of it here, and not as the
			// scene is drawn, so that it is known by now whether it has moved. It hands out the same
			// view, with the same number on it, for as long as it stands still.
			camera.update();
			const view = camera.getViewMatrix().updateFlag;
			// The picture changes with the camera, the wheel and the canvas, and while effects are
			// made off stage. It is drawn whether it changes or not while the tuner finds its level,
			// which it finds by timing frames, at a pinned level, which is there to be timed, and
			// while shaders compile.
			const changed = view !== viewed || way || resized || !onStage;
			if (changed || !settled || pinned || WebGPUCacheRenderPipeline.NumPendingPipelines > 0) owed = LINGER;
			viewed = view;
			if (owed > 0) {
				owed--;
				scene.render(false);
			} else {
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
			go(to, 1 / (PLAY - EASE), arrived);
		},
		skip(to: 0 | 1) {
			go(to, still.matches ? Infinity : 1 / (SKIP - EASE));
		},
		pause() {
			if (way) way.stopping = true;
		},
		dispose() {
			pause?.removeEventListener('change', setPaused);
			gsap.globalTimeline.paused(false);
			motion.revert();
			tuner.stop();
			engine.dispose();
		}
	};
}

/** The wheel on the screen: what `showWheel` resolves with. */
export type Shown = Awaited<ReturnType<typeof showWheel>>;
