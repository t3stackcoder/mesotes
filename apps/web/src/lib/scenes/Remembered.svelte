<script lang="ts">
	// The same question, asked three times. Each answer is kept closer than the
	// last, so each run is shorter.
	const asks = [
		{ y: 75, run: 300, turn: 'first' },
		{ y: 150, run: 200, turn: 'second' },
		{ y: 225, run: 100, turn: 'third' }
	];
</script>

<svg viewBox="0 0 400 300" fill="none" class="h-auto w-full">
	{#each asks as { y, run, turn } (turn)}
		<g transform="translate(50 {y})" style:--run="{run}px">
			<line x1="12" x2={run - 14} class="stroke-border" stroke-width="2" />
			<circle r="9" class="fill-card stroke-muted-foreground" stroke-width="2" />
			<circle cx={run} r="10" class="fill-primary" />
			<circle r="4" class={['fill-primary', turn]} />
		</g>
	{/each}
</svg>

<style>
	/*
	 * One 8 second loop. Each pulse runs out and back, then rests in its asker
	 * as the answer: 2.4 seconds, then about 1 second, then a third of a second.
	 */
	@media (prefers-reduced-motion: no-preference) {
		.first {
			animation: first 8s var(--ease-scene) infinite;
		}

		.second {
			animation: second 8s var(--ease-scene) infinite;
		}

		.third {
			animation: third 8s var(--ease-scene) infinite;
		}
	}

	@keyframes first {
		0% {
			transform: translateX(0);
			opacity: 0;
		}
		2% {
			transform: translateX(0);
			opacity: 1;
		}
		17% {
			transform: translateX(var(--run));
		}
		32%,
		90% {
			transform: translateX(0);
			opacity: 1;
		}
		96%,
		100% {
			transform: translateX(0);
			opacity: 0;
		}
	}

	@keyframes second {
		0%,
		38% {
			transform: translateX(0);
			opacity: 0;
		}
		40% {
			transform: translateX(0);
			opacity: 1;
		}
		46% {
			transform: translateX(var(--run));
		}
		52%,
		90% {
			transform: translateX(0);
			opacity: 1;
		}
		96%,
		100% {
			transform: translateX(0);
			opacity: 0;
		}
	}

	@keyframes third {
		0%,
		58% {
			transform: translateX(0);
			opacity: 0;
		}
		59% {
			transform: translateX(0);
			opacity: 1;
		}
		61% {
			transform: translateX(var(--run));
		}
		63%,
		90% {
			transform: translateX(0);
			opacity: 1;
		}
		96%,
		100% {
			transform: translateX(0);
			opacity: 0;
		}
	}
</style>
