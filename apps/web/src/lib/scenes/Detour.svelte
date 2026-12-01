<!--
	A question on the left, its answer on the right. The short way runs through
	the fast memory. When that goes dark, pulses swing round the long way and
	still arrive.
-->
<svg viewBox="0 0 400 300" fill="none" class="h-auto w-full">
	<path d="M50 90 A150 150 0 0 0 350 90" class="stroke-border" stroke-width="2" />
	<line x1="50" y1="90" x2="350" y2="90" class="memory stroke-border" stroke-width="2" />
	<circle cx="200" cy="240" r="11" class="fill-card stroke-muted-foreground" stroke-width="2" />
	<circle cx="200" cy="90" r="11" class="fill-card stroke-muted-foreground" stroke-width="2" />
	<circle cx="200" cy="90" r="6" class="memory fill-primary" />

	<g class="short">
		<circle cx="50" cy="90" r="4" class="hop fill-primary" />
	</g>
	<!-- The pulse turns about this group's origin, which is the centre of the arc. -->
	<g class="long" transform="translate(200 90)">
		<circle cx="-150" r="4" class="swing fill-primary" />
	</g>

	<circle cx="50" cy="90" r="9" class="fill-card stroke-muted-foreground" stroke-width="2" />
	<circle cx="350" cy="90" r="9" class="fill-primary" />
</svg>

<style>
	.hop,
	.swing {
		opacity: 0;
	}

	/*
	 * One 9 second loop: the short way for 3.6 seconds, the long way for 3.6,
	 * then the short way again. Each pulse loop divides those spans exactly, so
	 * a route only opens or closes between pulses.
	 */
	@media (prefers-reduced-motion: no-preference) {
		.hop {
			animation: hop 0.9s var(--ease-scene) infinite;
		}

		.swing {
			animation: swing 1.8s var(--ease-scene) infinite;
		}

		.short {
			animation: short-open 9s step-end infinite;
		}

		.long {
			animation: long-open 9s step-end infinite;
		}

		.memory {
			animation: outage 9s var(--ease-scene) infinite;
		}
	}

	@keyframes hop {
		0% {
			transform: translateX(0);
			opacity: 0;
		}
		10% {
			opacity: 1;
		}
		55% {
			transform: translateX(300px);
			opacity: 1;
		}
		65%,
		100% {
			transform: translateX(300px);
			opacity: 0;
		}
	}

	@keyframes swing {
		0% {
			transform: rotate(0deg);
			opacity: 0;
		}
		6% {
			opacity: 1;
		}
		85% {
			transform: rotate(-180deg);
			opacity: 1;
		}
		92%,
		100% {
			transform: rotate(-180deg);
			opacity: 0;
		}
	}

	@keyframes short-open {
		0% {
			opacity: 1;
		}
		40% {
			opacity: 0;
		}
		80% {
			opacity: 1;
		}
	}

	@keyframes long-open {
		0% {
			opacity: 0;
		}
		40% {
			opacity: 1;
		}
		80% {
			opacity: 0;
		}
	}

	@keyframes outage {
		0%,
		37% {
			opacity: 1;
		}
		40%,
		77% {
			opacity: 0.15;
		}
		80%,
		100% {
			opacity: 1;
		}
	}
</style>
