<!--
	The theme switch: one segment for each theme, and a thumb that slides to the chosen one.

	It is a form, and each segment a button that sends its theme to /theme, so it works without
	JavaScript: the choice is saved and the page comes back in it. With JavaScript the page
	cross-fades to the new theme where it stands, the thumb slides across in the same time
	(layout.css sets the pace), and the choice is saved in the background.

	Every size is fixed and written out: three segments of 2.75rem, the 44px a target must be,
	in a group of 8.25rem. A page's first paint can come while its HTML is still arriving, and a
	group sized by its contents would be drawn with one segment and grow as the others turned up.
	Change the options, and the width has to be changed with them.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { THEMES, type Theme } from '#lib/theme.ts';
	import { save, SAVE_ACTION } from './save.ts';

	let { chosen }: { chosen: Theme } = $props();

	// Follows the server after each navigation, and is set directly by a press.
	let theme = $derived(chosen);

	const labels = { system: 'System theme', light: 'Light theme', dark: 'Dark theme' };

	function choose(next: Theme) {
		if (next === theme) return;

		const show = async () => {
			theme = next;
			document.documentElement.dataset.theme = next;
			// The switch changes too, and the fade should end on the finished page.
			await tick();
		};
		// A browser without view transitions changes at once. A choice made during a fade cuts
		// the fade short, which the browser reports by rejecting `ready`: expected, so answered.
		if (document.startViewTransition) document.startViewTransition(show).ready.catch(() => {});
		else show();
		save({ theme: next });
	}

	function press(event: SubmitEvent) {
		event.preventDefault();
		if (event.submitter instanceof HTMLButtonElement) choose(event.submitter.value as Theme);
	}

	// The switch also slides: press anywhere on it and move across it, and the theme follows
	// the pointer from segment to segment until it is let go.
	function slide(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (event.button !== 0) return;

		const segments = Array.from(event.currentTarget.querySelectorAll('button'));
		const sliding = new AbortController();
		const listen = { signal: sliding.signal };

		// The segment at the pointer, by measuring. A finger's movement is reported at the
		// segment it first touched, wherever it has gone since.
		const follow = ({ buttons, clientX: x, clientY: y }: PointerEvent) => {
			// Let go where nothing could say so, outside the window. The slide is over.
			if (buttons === 0) return sliding.abort();

			const under = segments.find((segment) => {
				const box = segment.getBoundingClientRect();
				return x >= box.left && x < box.right && y >= box.top && y < box.bottom;
			});
			if (under) choose(under.value as Theme);
		};

		addEventListener('pointermove', follow, listen);
		addEventListener('pointerup', () => sliding.abort(), listen);
		addEventListener('pointercancel', () => sliding.abort(), listen);
	}
</script>

<form method="POST" action={SAVE_ACTION} onsubmit={press}>
	<!--
		`touch-none`: a finger sliding across the switch changes the theme instead of scrolling
		the page. The outline is drawn inside the group, so the segments keep their full height.
	-->
	<div
		role="group"
		aria-label="Theme"
		onpointerdown={slide}
		class="relative flex h-11 w-33 shrink-0 touch-none rounded-full bg-card outline -outline-offset-1 outline-border select-none"
	>
		<!-- The transparent border shows which segment is chosen in forced-colors mode. -->
		<span
			aria-hidden="true"
			style:--at={THEMES.indexOf(theme)}
			class="thumb pointer-events-none absolute top-1 left-1 size-9 rounded-full border border-transparent bg-primary"
		></span>
		{#each THEMES as value (value)}
			<button
				name="theme"
				{value}
				aria-pressed={theme === value}
				class="segment relative grid size-11 place-items-center rounded-full"
			>
				<svg
					aria-hidden="true"
					viewBox="0 0 24 24"
					class="size-5"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					{#if value === 'system'}
						<rect x="3" y="4" width="18" height="12" rx="2" />
						<path d="M8 20h8M12 16v4" />
					{:else if value === 'light'}
						<circle cx="12" cy="12" r="4" />
						<path
							d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
						/>
					{:else}
						<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11Z" />
					{/if}
				</svg>
				<span class="sr-only">{labels[value]}</span>
			</button>
		{/each}
	</div>
</form>

<style>
	/* One step is a segment: 2.75rem. */
	.thumb {
		translate: calc(var(--at) * 2.75rem) 0;
		transition: translate 0.5s var(--ease-scene);
	}

	/* The chosen icon changes colour in step with the thumb arriving under it. */
	.segment {
		color: var(--muted-foreground);
		transition: color 0.5s var(--ease-scene);
	}

	.segment:hover {
		color: var(--foreground);
	}

	.segment[aria-pressed='true'] {
		color: var(--primary-foreground);
	}

	/*
	 * The fade is from a picture of the page as it was, and in that picture the thumb is where
	 * it started. Left in it, the thumb is seen twice: a ghost fading out where it had been,
	 * and the real one fading in where it is going. So the thumb has a layer of its own in the
	 * fade, and the browser carries that layer from the one place to the other, at the pace of
	 * the fade and on its curve, so the two arrive together. The thumb's own transition then
	 * has to stand down, or it would be moved twice over: it is for a browser without view
	 * transitions, where it is all there is.
	 *
	 * A layer is drawn over the page's, and the thumb's would cover the icon that stands on
	 * it, so each segment has a layer too, above the thumb's. Those fade like the page. A name
	 * has to be the only one of its kind on the page: with a second switch the browser would
	 * drop the fade, and the theme would change at once.
	 *
	 * The thumb's layer is left to the browser, old picture and new. Hiding the old one and
	 * letting the thumb slide by itself in the new looked the same in Chromium. In Safari's
	 * engine, as Playwright builds it, the thumb was then not drawn at all until the fade was
	 * over.
	 */
	@supports (view-transition-name: none) {
		.thumb {
			transition: none;
			view-transition-name: theme-thumb;
		}

		.segment[value='system'] {
			view-transition-name: theme-system;
		}

		.segment[value='light'] {
			view-transition-name: theme-light;
		}

		.segment[value='dark'] {
			view-transition-name: theme-dark;
		}
	}

	:global(::view-transition-group(theme-thumb)) {
		animation-duration: 0.5s;
		animation-timing-function: var(--ease-scene);
	}

	/* The fade is a change of colour and stays. The slide is movement, and goes. */
	@media (prefers-reduced-motion: reduce) {
		:global(::view-transition-group(theme-thumb)) {
			animation: none;
		}
	}
</style>
