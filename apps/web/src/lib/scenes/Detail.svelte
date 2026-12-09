<!--
	A wheel turns, and a glass over its centre shows the nut there, large. The nut is drawn at
	four levels of detail, one after another: its outline, then its washer and chamfer, then the
	marks stamped on it, then a stripe of lacquer. A bar under the glass fills for each level.

	Its five pairs of spokes and its four bars are written out, and not made in a loop: the page
	is sent less script for a drawing that is all markup.
-->
<svg viewBox="0 0 400 300" fill="none" stroke-width="2" class="h-auto w-full">
	<g transform="translate(118 142)" class="stroke-ink-muted">
		<circle r="90" class="stroke-border" />
		<circle r="74" class="stroke-border" />
		<g class="turning">
			<circle r="50" stroke-dasharray="2 9" />
			<path d="M-4 -13 -11 -73M4 -13 11 -73" />
			<path d="M-4 -13 -11 -73M4 -13 11 -73" transform="rotate(72)" />
			<path d="M-4 -13 -11 -73M4 -13 11 -73" transform="rotate(144)" />
			<path d="M-4 -13 -11 -73M4 -13 11 -73" transform="rotate(216)" />
			<path d="M-4 -13 -11 -73M4 -13 11 -73" transform="rotate(288)" />
		</g>
		<circle r="13" />
	</g>
	<circle cx="118" cy="142" r="21" class="stroke-accent" />
	<line x1="139" y1="142" x2="214" y2="142" class="stroke-accent" />

	<circle cx="296" cy="142" r="82" class="fill-surface stroke-accent" />
	<g transform="translate(296 142)">
		<rect x="-56" y="102" width="22" height="6" rx="3" class="stroke-border" />
		<rect x="-26" y="102" width="22" height="6" rx="3" class="stroke-border" />
		<rect x="4" y="102" width="22" height="6" rx="3" class="stroke-border" />
		<rect x="34" y="102" width="22" height="6" rx="3" class="stroke-border" />

		<path d="M44 0 22 38.1 -22 38.1 -44 0 -22 -38.1 22 -38.1Z" class="stroke-ink" />
		<rect x="-56" y="102" width="22" height="6" rx="3" class="fill-accent" />

		<g class="medium stroke-ink-muted">
			<circle r="60" class="stroke-border" />
			<circle r="35" />
			<circle r="7" />
			<rect x="-26" y="102" width="22" height="6" rx="3" stroke="none" class="fill-accent" />
		</g>
		<g class="high">
			<circle r="22" stroke-width="5" stroke-dasharray="2 4.91" class="stroke-ink-muted" />
			<rect x="4" y="102" width="22" height="6" rx="3" class="fill-accent" />
		</g>
		<g class="ultra">
			<path d="M10.7 -9 50.6 -42.4" stroke-width="6" stroke-linecap="round" class="stroke-accent" />
			<rect x="34" y="102" width="22" height="6" rx="3" class="fill-accent" />
		</g>
	</g>
</svg>

<style>
	/* Each level arrives two beats after the last, and all four are held before the count starts again. */
	@media (prefers-reduced-motion: no-preference) {
		.turning {
			animation: turn 24s linear infinite;
		}

		.medium {
			animation: medium 8s var(--ease-scene) infinite;
		}

		.high {
			animation: high 8s var(--ease-scene) infinite;
		}

		.ultra {
			animation: ultra 8s var(--ease-scene) infinite;
		}
	}

	@keyframes turn {
		to {
			transform: rotate(1turn);
		}
	}

	@keyframes medium {
		0%,
		14% {
			opacity: 0;
		}
		20%,
		92% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}

	@keyframes high {
		0%,
		34% {
			opacity: 0;
		}
		40%,
		92% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}

	@keyframes ultra {
		0%,
		54% {
			opacity: 0;
		}
		60%,
		92% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}
</style>
