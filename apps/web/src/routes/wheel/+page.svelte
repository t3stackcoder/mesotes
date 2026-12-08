<!--
	Shows what the WebGPU helpers (src/lib/webgpu) make, from all the way round: a race wheel with a carbon fibre
	rim, a track tyre and a drilled brake disc under a six-piston caliper, lit as a studio would
	light it, at the highest level of detail this machine draws in time for every frame. The line
	under the wheel says which level that is, and what the tuner measured in the last second.
-->
<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { probeHardware } from '#lib/webgpu/hardware.ts';
	import type { Status } from './stage.ts';

	let status = $state<Status>();
	let failure = $state<string>();

	// The scene and its engine are fetched here and not imported above, so the server never
	// loads them and no other page's scripts carry them. The machine is asked first: a visitor
	// whose machine can't draw the wheel is told so at once, and is sent none of the engine.
	const wheel: Attachment<HTMLCanvasElement> = (canvas) => {
		let stop: (() => void) | undefined;
		let left = false;
		probeHardware()
			.then(async (hardware) => {
				const { showWheel } = await import('./stage.ts');
				return showWheel(canvas, hardware, (latest) => (status = latest));
			})
			.then((dispose) => {
				stop = dispose;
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
		<p
			role="status"
			class="absolute bottom-4 left-6 rounded-md bg-surface px-3 py-2 text-sm text-ink tabular-nums"
		>
			{#if status}
				{status.hardware} · {status.level.tier} detail at {Math.round(status.level.scale * 100)}%
				resolution · a frame every {milliseconds(status.interval)}{#if status.gpu !== undefined}, {milliseconds(
						status.gpu
					)} of it on the GPU{/if}
			{:else}
				Building the wheel…
			{/if}
		</p>
	</div>
{/if}
