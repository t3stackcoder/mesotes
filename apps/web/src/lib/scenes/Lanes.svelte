<!-- Two lanes. Small requests stream past at a steady pace while one big job grinds along. -->
<svg viewBox="0 0 400 300" fill="none" class="h-auto w-full">
	<rect x="30" y="60" width="340" height="64" rx="32" class="stroke-border" stroke-width="2" />
	<rect x="30" y="176" width="340" height="64" rx="32" class="stroke-border" stroke-width="2" />

	{#each [0, 1, 2, 3, 4] as index (index)}
		<circle cx="60" cy="92" r="7" class="quick fill-primary" style:--index={index} />
	{/each}

	<g class="heavy">
		<rect x="50" y="188" width="76" height="40" rx="10" class="fill-muted-foreground" />
		<circle
			cx="88"
			cy="208"
			r="9"
			class="working stroke-background"
			stroke-width="3"
			stroke-linecap="round"
			stroke-dasharray="40 17"
		/>
	</g>
</svg>

<style>
	/* Still, the requests sit evenly along their lane and the job is mid-way. */
	.quick {
		transform: translateX(calc(var(--index) * 56px + 28px));
	}

	.heavy {
		transform: translateX(112px);
	}

	.working {
		transform-box: fill-box;
		transform-origin: center;
	}

	/* A request crosses in 2.5 seconds. The job takes 10, and never slows them. */
	@media (prefers-reduced-motion: no-preference) {
		.quick {
			animation: stream 2.5s linear infinite;
			animation-delay: calc(var(--index) * -0.5s);
		}

		.heavy {
			animation: grind 10s linear infinite;
		}

		.working {
			animation: work 1.2s linear infinite;
		}
	}

	@keyframes stream {
		0% {
			transform: translateX(0);
			opacity: 0;
		}
		10%,
		90% {
			opacity: 1;
		}
		100% {
			transform: translateX(280px);
			opacity: 0;
		}
	}

	@keyframes grind {
		0% {
			transform: translateX(0);
			opacity: 0;
		}
		5%,
		95% {
			opacity: 1;
		}
		100% {
			transform: translateX(224px);
			opacity: 0;
		}
	}

	@keyframes work {
		to {
			transform: rotate(1turn);
		}
	}
</style>
