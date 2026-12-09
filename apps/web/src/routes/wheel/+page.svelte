<!--
	Shows what the WebGPU helpers (src/lib/webgpu) make, from all the way round: a race wheel with a carbon fibre
	rim, a track tyre and a drilled brake disc under a six-piston caliper, lit as a studio would
	light it, at the highest level of detail this machine draws in time for every frame. The line
	under the wheel says which level that is, and what the tuner measured in the last second.

	The wheel is built in the browser, which takes a few seconds, so a curtain hangs over the stage
	until the first picture of it is drawn, and says what is being done meanwhile.

	A toolbar in the corner of the scene has one tool: a slider that takes the wheel apart, down to
	its bolts.
-->
<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { fade } from 'svelte/transition';
	import { probeHardware } from '#lib/webgpu/hardware.ts';
	import type { Status } from './stage.ts';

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
	/** How far apart the wheel is: from 0, where it is whole, to 1. */
	let apart = $state(0);
	/** Takes the wheel that far apart, once it is on the screen. */
	let explode: ((amount: number) => void) | undefined;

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
				explode = scene.explode;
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
					-->
					<div class="glint absolute inset-0">
						<svg
							viewBox="0 0 120 120"
							fill="none"
							stroke="currentColor"
							aria-hidden="true"
							class="size-full"
						>
							<circle
								cx="60"
								cy="60"
								r="54"
								stroke-width="7"
								stroke-linecap="round"
								stroke-dasharray="52 288"
							/>
						</svg>
					</div>
				</div>
				<p role="status" class="text-sm tracking-wide">{loading.step}…</p>
				<div class="track h-px w-44">
					<div class="progress h-full" style:transform="scaleX({loading.done})"></div>
				</div>
			</div>
		{:else}
			<div
				role="toolbar"
				aria-label="Scene tools"
				class="absolute top-4 right-6 rounded-md bg-surface px-3 py-2 text-sm text-ink"
			>
				<label class="flex items-center gap-3">
					Exploded view
					<input
						type="range"
						min="0"
						max="1"
						step="0.01"
						value={apart}
						aria-valuetext={apart === 0 ? 'Assembled' : `${Math.round(apart * 100)}% apart`}
						oninput={(event) => {
							apart = event.currentTarget.valueAsNumber;
							explode?.(apart);
						}}
						class="h-11 w-40 accent-accent"
					/>
				</label>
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

	/* Each step's stretch is drawn out over about as long as the step takes. */
	.progress {
		background: currentColor;
		transform-origin: left;
		transition: transform 2s cubic-bezier(0.2, 0.6, 0.3, 1);
	}

	@media (prefers-reduced-motion: no-preference) {
		.glint {
			animation: round 1.4s linear infinite;
		}
	}

	@keyframes round {
		to {
			transform: rotate(1turn);
		}
	}
</style>
