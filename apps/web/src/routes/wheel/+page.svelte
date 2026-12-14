<!--
	Shows what the WebGPU helpers (packages/webgpu) make, from all the way round: a race wheel with a carbon fibre
	rim, a track tyre and a drilled brake disc under a six-piston caliper, lit as a studio would
	light it, at the highest level of detail this machine draws in time for every frame. The detail
	readout opens to show the tuner's measurements.

	The wheel is built in the browser, which takes a few seconds, so a curtain hangs over the stage
	until the wheel is drawn at the level this machine holds, and says what is being done meanwhile.

	The controls play the wheel apart, down to its bolts, and back together.
-->
<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { fade } from 'svelte/transition';
	import { probeHardware } from '@mesotes/webgpu/hardware';
	import type { Shown, Status } from './stage.ts';

	let status = $state<Status>();
	let failure = $state<string>();
	/**
	 * What is being done to get the wheel on the screen, and how much of the wait is over. Unset
	 * once the wheel is there.
	 */
	let loading = $state<{ step: string; done: number } | undefined>({
		step: 'Fetching the engine',
		done: 0.05
	});
	/** The wheel, once it is on the screen. */
	let shown: Shown | undefined;
	let amount = $state(0);
	let manual = $state(false);
	let detail = $state(false);
	let paused = $state(false);
	const observePause: Attachment<HTMLDivElement> = () => {
		const toggle = document.querySelector<HTMLInputElement>('#pause-motion');
		if (!toggle) return;
		const sync = () => (paused = toggle.checked);
		sync();
		toggle.addEventListener('change', sync);
		return () => toggle.removeEventListener('change', sync);
	};
	let playing = $state('');
	const phase = $derived(
		amount === 0 ? 'Assembled' :
		amount < 0.14 ? 'Centre lock' :
		amount < 0.3 ? 'Rim & tyre' :
		amount < 0.43 ? 'Caliper' :
		amount < 0.56 ? 'Bell & disc' :
		amount < 0.72 ? 'Axle & upright' :
		amount < 0.9 ? 'Bearings & pads' :
		amount < 1 ? 'Brake pads' : 'Exploded'
	);

	const play = (to: 0 | 1, fast = false) => {
		playing = fast ? (to ? 'end' : 'start') : (to ? 'forward' : 'reverse');
		const arrived = () => (playing = '');
		if (fast) shown?.skip(to, arrived);
		else shown?.play(to, arrived);
	};
	const pause = () => {
		playing = '';
		shown?.pause();
	};

	// The scene and its engine are fetched here and not imported above, so the server never
	// loads them and no other page's scripts carry them. The machine is asked first: a visitor
	// whose machine can't draw the wheel is told so at once, and is sent none of the engine.
	const wheel: Attachment<HTMLCanvasElement> = (canvas) => {
		let stop: (() => void) | undefined;
		let left = false;
		probeHardware()
			.then(async (hardware) => {
				const { showWheel } = await import('./stage.ts');
				return showWheel(
					canvas,
					hardware,
					(latest) => (status = latest),
					(step, done) => (loading = { step, done }),
					(progress, userCamera) => {
						amount = progress;
						manual = userCamera;
					}
				);
			})
			.then((scene) => {
				loading = undefined;
				shown = scene;
				stop = scene.dispose;
				// The visitor left before the scene was ready.
				if (left) stop();
			})
			.catch((error: unknown) => {
				failure = error instanceof Error ? error.message : String(error);
			});
		return () => {
			left = true;
			stop?.();
		};
	};

	const milliseconds = (duration: number) => `${duration.toFixed(1)} ms`;
</script>

<svelte:head>
	<title>Wheel · Mesotes</title>
</svelte:head>

<h1 class="sr-only">Race wheel</h1>

<!--
	One of the buttons that play the wheel: what it says, the drawing on it, and what it does. One
	that plays is `pressed` for as long as the wheel goes its way. Its colour then is the theme's, so
	a border, which only forced colours show, marks it there.
-->
{#snippet control(label: string, drawing: string, press: () => void, pressed?: boolean, disabled = false)}
	<button
		type="button"
		title={disabled ? 'Resume animations in the header' : label}
		{disabled}
		aria-pressed={pressed}
		onclick={press}
		class="relative grid size-11 disabled:opacity-40 place-items-center rounded-md text-ink-muted hover:text-ink focus-visible:z-1 aria-pressed:border aria-pressed:border-transparent aria-pressed:bg-accent aria-pressed:text-on-accent"
	>
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			class="size-5"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<path d={drawing} />
		</svg>
		<span class="sr-only">{label}</span>
	</button>
{/snippet}

{#if failure}
	<p role="alert" class="mx-auto max-w-prose px-6 py-24 text-lg">
		The wheel can't be drawn. {failure}
	</p>
{:else}
	<!-- The first screen below the header, which is 4.25rem tall. -->
	<div {@attach observePause} class="relative h-[calc(100svh-4.25rem)] overflow-hidden">
		<canvas
			{@attach wheel}
			tabindex="0"
			aria-label="A race wheel on a studio floor, seen from all the way round. Drag, or use the arrow keys, to look around it."
			class="block size-full touch-none -outline-offset-3"
		></canvas>
		{#if loading}
			<!--
				The curtain is the colour the studio's dark is drawn in, so it lifts onto a picture with
				the same edges. Building the wheel holds the page still for a second at a time. What
				moves here is a turn and a stretch, which the browser can carry on with meanwhile.
			-->
			<div
				data-scene
				out:fade={{ duration: 600 }}
				class="curtain absolute inset-0 grid place-content-center justify-items-center gap-7"
			>
				<div class="relative size-28">
					<svg
						viewBox="0 0 120 120"
						fill="none"
						stroke="currentColor"
						stroke-width="1.5"
						aria-hidden="true"
						class="size-full"
					>
						<circle cx="60" cy="60" r="54" stroke-width="7" opacity="0.14" />
						<g opacity="0.45">
							<circle cx="60" cy="60" r="44" />
							<circle cx="60" cy="60" r="31" stroke-dasharray="1.5 6.62" />
							<circle cx="60" cy="60" r="8" />
							{#each [0, 72, 144, 216, 288] as turn (turn)}
								<path d="M57.5 52.4 53 16.6M62.5 52.4 67 16.6" transform="rotate({turn} 60 60)" />
							{/each}
						</g>
					</svg>
					<!--
						A light goes round the tyre. What turns is a box about the drawing, and not the
						drawing: on a display that is scaled, the browser turns an svg element only when the
						page is free to, and the light then stands still while the wheel is built.

						It still stands for a moment now and then, a sixth of a second or so at most, while
						the browser's GPU process does a long piece of work for the wheel and draws nothing,
						and then jumps to where it should be. So it has no edge to be seen jumping: it is
						brightest at one point of the tyre, and fades all the way round to nothing at the
						point opposite.
					-->
					<div class="glint absolute inset-0">
						<svg viewBox="0 0 120 120" fill="none" aria-hidden="true" class="size-full">
							<linearGradient id="glint-fade" x2="0" y2="1">
								<stop stop-color="currentColor" />
								<stop offset="1" stop-color="currentColor" stop-opacity="0" />
							</linearGradient>
							<circle cx="60" cy="60" r="54" stroke="url(#glint-fade)" stroke-width="7" />
						</svg>
					</div>
				</div>
				<p role="status" class="text-sm tracking-wide">{loading.step}…</p>
				<div class="track h-px w-44">
					<div class="progress h-full" style:transform="scaleX({loading.done})"></div>
				</div>
			</div>
		{:else}
			<div class="absolute top-3 right-3 flex gap-1 text-xs font-medium">
				{#if manual}
					<button type="button" class="rounded-md bg-surface px-2 py-3.5 text-ink" onclick={() => shown?.reset()}>
						Reset view
					</button>
				{/if}
				<button
					type="button"
					class="rounded-md bg-surface px-2 py-3.5 text-ink aria-pressed:bg-accent aria-pressed:text-on-accent"
					aria-pressed={detail}
					onclick={() => {
						detail = !detail;
						shown?.detail(detail);
					}}
				>Follow parts</button>
			</div>
			{#if status}
				<details class="absolute top-3 left-3 max-w-[calc(100%-2rem)] rounded-md bg-surface text-xs text-ink tabular-nums">
					<summary class="cursor-pointer px-2 py-3.5 font-medium capitalize">{status.level.tier} detail</summary>
					<p class="px-3 pb-3 leading-relaxed">
						{#if status.geometry !== status.level.tier}
							<span class="capitalize">{status.geometry} geometry · {status.level.tier} effects</span><br />
						{/if}
						{status.hardware} · {Math.round(status.level.scale * 100)}% resolution<br />
						{milliseconds(status.interval)} per frame{#if status.gpu !== undefined} · {milliseconds(status.gpu)} on GPU{/if}
					</p>
				</details>
			{/if}
			<div
				role="group"
				aria-label="Exploded view"
				onpointerenter={() => shown?.wake()}
				onfocusin={() => shown?.wake()}
				class="absolute bottom-4 left-1/2 flex w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 items-center justify-center rounded-xl border border-border/30 bg-surface p-1 text-sm text-ink shadow-lg max-sm:flex-col-reverse"
			>
				<div class="flex">
					{@render control('To the start', 'M6 5v14M19 5v14L9 12Z', () => play(0, true), playing === 'start')}
					<div class="contents motion-reduce:hidden">
						{@render control('Reverse', 'M16 5v14L5 12Z', () => play(0), playing === 'reverse' && !paused, paused)}
						{@render control('Pause', 'M9 5v14M15 5v14', pause, paused)}
						{@render control('Forward', 'M8 5v14l11-7Z', () => play(1), playing === 'forward' && !paused, paused)}
					</div>
					{@render control('To the end', 'M5 5v14l10-7ZM18 5v14', () => play(1, true), playing === 'end')}
				</div>
				<div class="flex w-full min-w-0 items-center gap-3 px-3 text-xs font-medium sm:border-l sm:border-border/40">
					<span class="w-24">{phase}</span>
					<input
						aria-label="Exploded view progress"
						aria-valuetext={`${phase}, ${Math.round(amount * 100)}%`}
						class="h-8 min-w-0 flex-1 cursor-pointer accent-accent"
						style:--position={`${amount * 100}%`}
						type="range"
						min="0"
						max="1000"
						value={Math.round(amount * 1000)}
						oninput={(event) => {
							playing = '';
							shown?.seek(event.currentTarget.valueAsNumber / 1000);
						}}
					/>
					<span class="w-9 text-right text-ink-muted tabular-nums">{Math.round(amount * 100)}%</span>
				</div>
			</div>
		{/if}
	</div>
{/if}

<style>
	@media (forced-colors: none) {
		input[type='range'] {
			appearance: none;
			background: linear-gradient(to right, var(--color-accent) var(--position), var(--color-border) var(--position))
				center / 100% 3px no-repeat;
		}

		input[type='range']::-webkit-slider-thumb {
			appearance: none;
			width: 0.875rem;
			height: 0.875rem;
			border-radius: 50%;
			background: var(--color-accent);
		}

		input[type='range']::-moz-range-thumb {
			border: none;
			background: var(--color-accent);
		}
	}

	/* The studio is dark whatever the page's theme, so the curtain's colours are its own. */
	.curtain {
		background: rgb(10 10 18);
		color: rgb(226 226 232);
	}

	.track {
		background: rgb(226 226 232 / 0.18);
	}

	/*
		Each stretch is drawn out over about half a second: long enough to be seen to move, and
		short enough that the bar is full by the time the curtain lifts.
	*/
	.progress {
		background: currentColor;
		transform-origin: left;
		transition: transform 0.6s cubic-bezier(0.2, 0.6, 0.3, 1);
	}

	/*
		The light turns slowly, so that where it jumps to after standing still (see the comment
		above it) is close by: a twentieth of a turn off at most, on a light a whole turn long.
	*/
	@media (prefers-reduced-motion: no-preference) {
		.glint {
			animation: round 3.5s linear infinite;
		}
	}

	@keyframes round {
		to {
			transform: rotate(1turn);
		}
	}
</style>
