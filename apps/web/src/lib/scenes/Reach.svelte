<script lang="ts">
	// Ten visitors around the mark. Their distances vary so the ring reads as
	// people, not a dial, and `turn` orders the pulses so they jump around it.
	// Each visitor has a colour of their own: the accent, or one of the scene
	// colours (see `data-hue` in layout.css).
	const MARK_EDGE = 44;
	const hues = [undefined, 'emerald', 'violet', 'rose', 'teal', 'fuchsia'];
	const visitors = [150, 172, 138, 165, 148, 176, 142, 168, 152, 174].map((distance, index) => ({
		distance,
		angle: index * 36 - 78,
		turn: (index * 3) % 10,
		hue: hues[index % hues.length]
	}));
</script>

<!-- Each visitor asks, the answer comes straight back, and the visitor lights up. -->
<svg viewBox="0 0 400 400" fill="none" class="h-auto w-full">
	{#each visitors as { distance, angle, turn, hue } (angle)}
		<g
			data-hue={hue}
			transform="translate(200 200) rotate({angle})"
			style:--reach="{distance - MARK_EDGE}px"
			style:--turn={turn}
		>
			<line x1={MARK_EDGE} x2={distance - 12} class="stroke-border" stroke-width="2" />
			<circle cx={distance} r="9" class="fill-card stroke-muted-foreground" stroke-width="2" />
			<circle cx={distance} r="5" class="answered fill-primary" />
			<circle cx={MARK_EDGE} r="4" class="pulse fill-primary" />
		</g>
	{/each}
	<circle cx="200" cy="200" r="25" class="stroke-primary" stroke-width="6" />
	<circle cx="200" cy="200" r="8" class="fill-primary" />
</svg>

<style>
	.pulse {
		opacity: 0;
	}

	@media (prefers-reduced-motion: no-preference) {
		.pulse {
			animation: ask 5s var(--ease-scene) infinite;
			animation-delay: calc(var(--turn) * -0.5s);
		}

		.answered {
			animation: answered 5s linear infinite;
			animation-delay: calc(var(--turn) * -0.5s);
		}
	}

	/* In to the mark and back out to the visitor, in under a second. */
	@keyframes ask {
		0% {
			transform: translateX(var(--reach));
			opacity: 0;
		}
		2% {
			opacity: 1;
		}
		9% {
			transform: translateX(0);
		}
		16% {
			transform: translateX(var(--reach));
			opacity: 1;
		}
		18%,
		100% {
			transform: translateX(var(--reach));
			opacity: 0;
		}
	}

	@keyframes answered {
		0%,
		16% {
			opacity: 0.15;
		}
		19% {
			opacity: 1;
		}
		70%,
		100% {
			opacity: 0.15;
		}
	}
</style>
