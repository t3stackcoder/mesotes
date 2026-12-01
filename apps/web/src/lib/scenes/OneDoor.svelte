<script lang="ts">
	// Where the turned-away dots come from, in degrees clockwise from the door.
	const turnedAway = [55, 105, 160, 215, 270, 315];
</script>

<!--
	A wall around what matters, open only at the top. Dots from every other side
	stop at the wall and fall back. The one at the door goes in.
-->
<svg viewBox="0 0 400 300" fill="none" class="h-auto w-full">
	<path d="M234.5 64.7 A92 92 0 1 1 165.5 64.7" class="stroke-border" stroke-width="2" />
	<circle cx="234.5" cy="64.7" r="5" class="fill-primary" />
	<circle cx="165.5" cy="64.7" r="5" class="fill-primary" />
	<circle cx="200" cy="150" r="16" class="core fill-primary" />

	{#each turnedAway as angle, index (angle)}
		<g transform="translate(200 150) rotate({angle})">
			<circle cy="-138" r="6" class="blocked fill-muted-foreground" style:--index={index} />
		</g>
	{/each}
	<circle cx="200" cy="12" r="6" class="admitted fill-primary" />
</svg>

<style>
	.core {
		transform-box: fill-box;
		transform-origin: center;
	}

	@media (prefers-reduced-motion: no-preference) {
		.blocked {
			animation: blocked 5s var(--ease-scene) infinite;
			animation-delay: calc(var(--index) * -0.8s);
		}

		.admitted {
			animation: admitted 5s var(--ease-scene) infinite;
		}

		.core {
			animation: received 5s var(--ease-scene) infinite;
		}
	}

	/* Up to the wall, then back out, fading. */
	@keyframes blocked {
		0% {
			transform: translateY(0);
			opacity: 0;
		}
		12% {
			opacity: 1;
		}
		45% {
			transform: translateY(38px);
			opacity: 1;
		}
		70%,
		100% {
			transform: translateY(0);
			opacity: 0;
		}
	}

	/* Through the door to the core, which swells as it arrives. */
	@keyframes admitted {
		0% {
			transform: translateY(0);
			opacity: 0;
		}
		12% {
			opacity: 1;
		}
		60% {
			transform: translateY(118px);
			opacity: 1;
		}
		72%,
		100% {
			transform: translateY(118px);
			opacity: 0;
		}
	}

	@keyframes received {
		0%,
		58% {
			transform: scale(1);
		}
		66% {
			transform: scale(1.25);
		}
		78%,
		100% {
			transform: scale(1);
		}
	}
</style>
