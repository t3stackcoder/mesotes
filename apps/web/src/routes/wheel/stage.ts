import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import { Scene } from '@babylonjs/core/scene.js';
import gsap from 'gsap';
import { createEffects } from '#lib/webgpu/effects.ts';
import { createEngine, setRenderScale } from '#lib/webgpu/engine.ts';
import { createStudioEnvironment, KEY_LIGHT } from '#lib/webgpu/environment.ts';
import type { Hardware } from '#lib/webgpu/hardware.ts';
import { material } from '#lib/webgpu/materials.ts';
import { QUALITY, type Tier } from '#lib/webgpu/quality.ts';
import { autoTune, type Reading } from '#lib/webgpu/tuner.ts';
import { TYRE_RADIUS } from './tyre.ts';
import { createWheel } from './wheel.ts';

/** The machine's GPU, and the tuner's latest second of frames on it. */
export type Status = Reading & { hardware: string };

/**
 * Draws the wheel on a studio floor, while a camera goes all the way round it.
 * `hardware` is what the page's probe found. `report` is called once a second with what the
 * tuner measured. Resolves, once the first frame is ready to draw, with a function that stops
 * everything and frees the GPU.
 */
export async function showWheel(
	canvas: HTMLCanvasElement,
	hardware: Hardware,
	report: (status: Status) => void
) {
	const engine = await createEngine(canvas);
	const scene = new Scene(engine);
	// Nothing here answers the pointer, so the scene need not look for what is under it.
	scene.skipPointerMovePicking = true;

	// A dark room with no far wall: the floor fades into the colour the frame is cleared to.
	const backdrop = new Color3(0.012, 0.012, 0.014);
	scene.clearColor = Color4.FromColor3(backdrop);
	scene.fogMode = Scene.FOGMODE_EXP2;
	// Fog is given as a display colour and the clear colour as light, so one is converted.
	scene.fogColor = backdrop.toGammaSpace();
	scene.fogDensity = 0.16;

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

	// The key light stands where the studio's key softbox is, so shadows agree with reflections.
	const key = new DirectionalLight('key', KEY_LIGHT.negate(), scene);
	key.position = centre.add(KEY_LIGHT.scale(3));
	key.intensity = 1;
	key.autoCalcShadowZBounds = true;

	const quality = QUALITY[hardware.tier];
	const wheel = await createWheel(scene, quality);
	wheel.root.position.y = TYRE_RADIUS;
	const floor = CreateGround('floor', { width: 60, height: 60 }, scene);
	floor.material = material(scene, 'floor', {
		colour: [0.01, 0.01, 0.011],
		metallic: 0,
		roughness: 0.5
	});
	for (const mesh of [floor, ...wheel.meshes]) {
		// A copy takes this from the part it copies.
		if (!mesh.isAnInstance) mesh.receiveShadows = true;
	}

	// The key leaves the far side of the wheel in the dark. A second lamp, level behind it, lights
	// what faces that way for a visitor who goes round to look. It is strong, because rubber gives
	// back little of what falls on it. It casts no shadows, so it is kept to rubber and paint:
	// bare metal would glare in it, and mirrors the room well enough without it.
	const back = new DirectionalLight('back', new Vector3(0, -0.1, -1), scene);
	back.intensity = 3;
	back.includedOnlyMeshes = wheel.meshes.filter(
		(mesh) => (mesh.material as PBRMaterial).metallic === 0
	);

	await createStudioEnvironment(scene, quality.environmentSize);
	// The key softbox lights the scene twice over, as part of the room and as a lamp, and the
	// room is turned down to make up for it, so that white paint stays short of white.
	scene.environmentIntensity = 0.55;

	let scale = 1;
	let tier: Tier | undefined;
	let removeEffects = () => {};
	const stopTuning = autoTune(
		engine,
		hardware,
		(level) => {
			scale = level.scale;
			setRenderScale(engine, scale);
			if (level.tier === tier) return;
			tier = level.tier;
			removeEffects();
			removeEffects = createEffects(scene, camera, key, wheel.meshes, QUALITY[tier]);
		},
		(reading) => report({ ...reading, hardware: hardware.gpu })
	);

	// The canvas follows its box on the page, and the display's pixel ratio if that changes. The
	// lens's angle is measured across the box's shorter side, so the whole wheel is in the frame
	// in a tall window as it is in a wide one.
	const resizing = new ResizeObserver(() => {
		setRenderScale(engine, scale);
		camera.fovMode =
			canvas.clientWidth < canvas.clientHeight
				? ArcRotateCamera.FOVMODE_HORIZONTAL_FIXED
				: ArcRotateCamera.FOVMODE_VERTICAL_FIXED;
	});
	resizing.observe(canvas);

	// For a visitor who asks for less motion, the wheel stands still at its first view.
	const motion = gsap.context(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		// The camera goes all the way round the wheel, once every 24 seconds, across its face
		// first. The wheel stands still on its axle, so that its lettering can be read on the way.
		const round = gsap.to(camera, {
			alpha: camera.alpha + 2 * Math.PI,
			duration: 24,
			ease: 'none',
			repeat: -1
		});
		// The view is the visitor's from the moment they reach for it.
		for (const reach of ['pointerdown', 'wheel', 'keydown']) {
			canvas.addEventListener(reach, () => round.kill(), { once: true });
		}
	});
	// The header's switch pauses this scene as it pauses the others.
	const pause = document.querySelector<HTMLInputElement>('#pause-motion');
	const setPaused = () => gsap.globalTimeline.paused(pause?.checked ?? false);
	pause?.addEventListener('change', setPaused);
	setPaused();

	await scene.whenReadyAsync();
	engine.runRenderLoop(() => scene.render());

	return () => {
		pause?.removeEventListener('change', setPaused);
		gsap.globalTimeline.paused(false);
		motion.revert();
		resizing.disconnect();
		stopTuning();
		engine.dispose();
	};
}
