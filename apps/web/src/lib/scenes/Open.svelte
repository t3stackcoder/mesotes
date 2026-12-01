<!--
	A small page, drawn twice: once in the current theme and once inverted. The
	two crossfade while a focus ring steps through the page's three controls.
-->
<svg viewBox="0 0 400 300" fill="none" class="h-auto w-full">
	<g>
		<rect
			x="70"
			y="36"
			width="260"
			height="228"
			rx="14"
			class="fill-card stroke-border"
			stroke-width="2"
		/>
		<rect x="94" y="62" width="150" height="14" rx="7" class="fill-foreground" />
		<rect x="94" y="92" width="212" height="8" rx="4" class="fill-muted-foreground" />
		<rect x="94" y="110" width="180" height="8" rx="4" class="fill-muted-foreground" />
		<rect x="94" y="136" width="212" height="38" rx="6" class="fill-primary" />
		<rect x="94" y="196" width="64" height="34" rx="6" class="fill-foreground" />
		<rect x="168" y="196" width="64" height="34" rx="6" class="stroke-foreground" stroke-width="2" />
		<rect x="242" y="196" width="64" height="34" rx="6" class="stroke-foreground" stroke-width="2" />
		<rect x="87" y="189" width="78" height="48" rx="11" class="ring stroke-primary" stroke-width="3" />
	</g>

	<g class="inverted">
		<rect x="70" y="36" width="260" height="228" rx="14" class="fill-foreground" />
		<rect x="94" y="62" width="150" height="14" rx="7" class="fill-background" />
		<rect x="94" y="92" width="212" height="8" rx="4" class="fill-background" />
		<rect x="94" y="110" width="180" height="8" rx="4" class="fill-background" />
		<rect x="94" y="136" width="212" height="38" rx="6" class="stroke-background" stroke-width="2" />
		<rect x="94" y="196" width="64" height="34" rx="6" class="fill-background" />
		<rect x="168" y="196" width="64" height="34" rx="6" class="stroke-background" stroke-width="2" />
		<rect x="242" y="196" width="64" height="34" rx="6" class="stroke-background" stroke-width="2" />
		<rect x="87" y="189" width="78" height="48" rx="11" class="ring stroke-background" stroke-width="3" />
	</g>
</svg>

<style>
	.inverted {
		opacity: 0;
	}

	/* The ring visits all three controls in each theme before the theme changes. */
	@media (prefers-reduced-motion: no-preference) {
		.inverted {
			animation: invert 12s var(--ease-scene) infinite;
		}

		.ring {
			animation: tab 6s var(--ease-scene) infinite;
		}
	}

	@keyframes invert {
		0%,
		46% {
			opacity: 0;
		}
		50%,
		96% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}

	@keyframes tab {
		0%,
		26% {
			transform: translateX(0);
		}
		33%,
		59% {
			transform: translateX(74px);
		}
		66%,
		92% {
			transform: translateX(148px);
		}
		100% {
			transform: translateX(0);
		}
	}
</style>
