<!--
	Shows what the WebGPU helpers (packages/webgpu) make, from all the way round: a race wheel with a carbon fibre
	rim, a track tyre and a drilled brake disc under a six-piston caliper, lit as a studio would
	light it, at the highest level of detail this machine draws in time for every frame. The line
	under the wheel says which level that is, and what the tuner measured in the last second.

	The wheel is built in the browser, which takes a few seconds, so a curtain hangs over the stage
	until the wheel is drawn at the level this machine holds, and says what is being done meanwhile.

	Buttons in the corner of the scene play the wheel apart, down to its bolts, and back together.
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
	/** Which way the wheel is being played: apart (1), back together (-1), or neither. */
	let playing = $state<-1 | 0 | 1>(0);

	const play = (way: -1 | 1) => {
		playing = way;
		shown?.play(way === 1 ? 1 : 0, () => (playing = 0));
	};
	const pause = () => {
		playing = 0;
		shown?.pause();
	};
	const skip = (to: 0 | 1) => {
		playing = 0;
		shown?.skip(to);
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
					(step, done) => (loading = { step, done })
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
{#snippet control(label: string, drawing: string, press: () => void, pressed?: boolean)}
	<button
		type="button"
		aria-pressed={pressed}
		onclick={press}
		class="relative grid size-11 place-items-center rounded-md text-ink-muted hover:text-ink focus-visible:z-1 aria-pressed:border aria-pressed:border-transparent aria-pressed:bg-accent aria-pressed:text-on-accent"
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
	<div class="relative h-[calc(100svh-4.25rem)]">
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
			<!--
				In a narrow window there is room for the buttons and not for their name, which is still read out.
				A picture that stands still is not drawn again, and a GPU with nothing to draw slows down. A
				pointer or the keyboard's focus coming to the buttons has it draw again, so that it is at its
				pace by the time one of them is pressed.
			-->
			<div
				role="group"
				aria-labelledby="exploded-view"
				onpointerenter={() => shown?.wake()}
				onfocusin={() => shown?.wake()}
				class="absolute top-4 right-6 flex items-center rounded-md bg-surface text-sm text-ink"
			>
				<span id="exploded-view" class="px-3 max-sm:sr-only">Exploded view</span>
				{@render control('To the start', 'M6 5v14M19 5v14L9 12Z', () => skip(0))}
				<!-- For a visitor who asks for less motion the wheel is whole or apart, at once, and is not played. -->
				<div class="contents motion-reduce:hidden">
					{@render control('Reverse', 'M16 5v14L5 12Z', () => play(-1), playing === -1)}
					{@render control('Pause', 'M9 5v14M15 5v14', pause)}
					{@render control('Forward', 'M8 5v14l11-7Z', () => play(1), playing === 1)}
				</div>
				{@render control('To the end', 'M5 5v14l10-7ZM18 5v14', () => skip(1))}
			</div>
			{#if status}
				<p
					role="status"
					class="absolute bottom-4 left-6 rounded-md bg-surface px-3 py-2 text-sm text-ink tabular-nums"
				>
					{status.hardware} · {status.level.tier} detail at {Math.round(status.level.scale * 100)}%
					resolution · a frame every {milliseconds(status.interval)}{#if status.gpu !== undefined}, {milliseconds(
							status.gpu
						)} of it on the GPU{/if}
				</p>
			{/if}
		{/if}
	</div>
{/if}

<style>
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
