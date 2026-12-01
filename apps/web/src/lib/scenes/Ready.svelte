<!-- A browser window. Each page lands whole, in one beat, right behind its loading bar. -->
<svg viewBox="0 0 400 300" fill="none" class="h-auto w-full">
	<rect
		x="40"
		y="30"
		width="320"
		height="240"
		rx="12"
		class="fill-card stroke-border"
		stroke-width="2"
	/>
	<line x1="40" y1="64" x2="360" y2="64" class="stroke-border" stroke-width="2" />
	<circle cx="62" cy="47" r="4" class="fill-border" />
	<circle cx="78" cy="47" r="4" class="fill-border" />
	<circle cx="94" cy="47" r="4" class="fill-border" />
	<line x1="41" y1="64" x2="359" y2="64" class="loading stroke-primary" stroke-width="2" />

	<g class="first">
		<rect x="60" y="84" width="280" height="64" rx="6" class="fill-primary" />
		<rect x="60" y="164" width="200" height="10" rx="5" class="fill-muted-foreground" />
		<rect x="60" y="186" width="280" height="10" rx="5" class="fill-muted-foreground" />
		<rect x="60" y="208" width="240" height="10" rx="5" class="fill-muted-foreground" />
		<rect x="60" y="232" width="84" height="22" rx="6" class="fill-primary" />
	</g>

	<g class="second">
		<rect x="60" y="84" width="120" height="104" rx="6" class="fill-primary" />
		<rect x="196" y="88" width="144" height="10" rx="5" class="fill-muted-foreground" />
		<rect x="196" y="110" width="144" height="10" rx="5" class="fill-muted-foreground" />
		<rect x="196" y="132" width="96" height="10" rx="5" class="fill-muted-foreground" />
		<rect x="196" y="162" width="84" height="22" rx="6" class="fill-primary" />
		<rect x="60" y="204" width="88" height="50" rx="6" class="stroke-muted-foreground" stroke-width="2" />
		<rect x="156" y="204" width="88" height="50" rx="6" class="stroke-muted-foreground" stroke-width="2" />
		<rect x="252" y="204" width="88" height="50" rx="6" class="stroke-muted-foreground" stroke-width="2" />
	</g>
</svg>

<style>
	.second,
	.loading {
		opacity: 0;
	}

	.loading {
		transform-origin: 40px 64px;
	}

	/* The two pages take turns, three seconds each. */
	@media (prefers-reduced-motion: no-preference) {
		.first {
			animation: land 6s var(--ease-scene) infinite;
		}

		.second {
			animation: land 6s var(--ease-scene) -3s infinite;
		}

		.loading {
			animation: load 3s var(--ease-scene) infinite;
		}
	}

	@keyframes land {
		0% {
			transform: translateY(10px);
			opacity: 0;
		}
		3%,
		46% {
			transform: translateY(0);
			opacity: 1;
		}
		48%,
		100% {
			transform: translateY(0);
			opacity: 0;
		}
	}

	/* The bar crosses in the last quarter second before a page lands, then fades. */
	@keyframes load {
		0% {
			transform: scaleX(1);
			opacity: 1;
		}
		5% {
			transform: scaleX(1);
			opacity: 0;
		}
		91% {
			transform: scaleX(0);
			opacity: 0;
		}
		92% {
			transform: scaleX(0);
			opacity: 1;
		}
		100% {
			transform: scaleX(1);
			opacity: 1;
		}
	}
</style>
