<!--
	The accent picker: a button in the header, and a palette with a swatch for each of Tailwind's
	colour families the accent can be drawn in (the `data-hue` rules in src/routes/layout.css). Five
	to a row: it opens leftwards from the button, and six would reach past the edge of a window
	320px wide.

	The palette is a native popover. The browser opens and closes it, closes it on Escape or on
	a press outside it, and returns focus to the button, all without JavaScript. CSS anchor
	positioning puts it under the button. A browser without anchor positioning shows it in the
	middle of the window, the popover's own default, which still works.

	It is also a form, and each swatch a button that sends its hue to /theme, so a choice works
	without JavaScript: it is saved, and the page comes back in it. With JavaScript the page
	changes where it stands and the choice is saved in the background. The palette then stays
	open, so colours can be compared one after another.

	Each swatch carries `data-hue` itself, so its `bg-primary` is its own colour in whichever
	theme is showing, and no colour is written twice.
-->
<script lang="ts">
	import { HUES, type Hue } from '#lib/theme.ts';
	import { save, SAVE_ACTION } from './save.ts';

	let { chosen }: { chosen: Hue } = $props();

	// Follows the server after each navigation, and is set directly by a press.
	let hue = $derived(chosen);

	function choose(event: SubmitEvent) {
		event.preventDefault();
		if (!(event.submitter instanceof HTMLButtonElement)) return;

		const next = event.submitter.value as Hue;
		if (next === hue) return;
		hue = next;
		document.documentElement.dataset.hue = next;
		save({ hue: next });
	}
</script>

<!-- The transparent border shows as the button outline in forced-colors mode. -->
<button
	type="button"
	popovertarget="accent-palette"
	class="trigger grid size-11 shrink-0 place-items-center rounded-md border border-transparent text-muted-foreground hover:text-foreground"
>
	<span class="sr-only">Accent colour</span>
	<svg
		aria-hidden="true"
		viewBox="0 0 24 24"
		class="size-5"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linejoin="round"
	>
		<path d="M12 3s6.5 6.4 6.5 11a6.5 6.5 0 0 1-13 0C5.5 9.4 12 3 12 3Z" />
	</svg>
</button>

<form
	id="accent-palette"
	popover
	method="POST"
	action={SAVE_ACTION}
	onsubmit={choose}
	class="palette rounded-xl border border-border bg-popover p-3 text-popover-foreground"
>
	<p id="accent-palette-label" class="mb-2 text-sm font-medium text-muted-foreground">Accent colour</p>
	<div role="group" aria-labelledby="accent-palette-label" class="grid grid-cols-5 gap-1">
		{#each HUES as value (value)}
			<button
				name="hue"
				{value}
				aria-pressed={hue === value}
				class="swatch grid size-11 place-items-center rounded-full"
			>
				<span data-hue={value} class="dot grid size-8 place-items-center rounded-full bg-primary">
					<svg
						aria-hidden="true"
						viewBox="0 0 24 24"
						class="check size-4 text-primary-foreground"
						fill="none"
						stroke="currentColor"
						stroke-width="3"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="M5 12.5l4.5 4.5L19 7.5" />
					</svg>
				</span>
				<span class="sr-only">{value}</span>
			</button>
		{/each}
	</div>
</form>

<style>
	.trigger {
		anchor-name: --accent-trigger;
	}

	/* Below the button, its right edge under the button's. */
	@supports (position-area: bottom) {
		.palette {
			position-anchor: --accent-trigger;
			position-area: bottom span-left;
			margin: 0.5rem 0 0;
		}
	}

	.palette {
		box-shadow:
			0 10px 24px -6px oklch(0 0 0 / 0.18),
			0 2px 6px oklch(0 0 0 / 0.08);
	}

	/*
	 * A swatch is its colour, so it keeps it where the visitor's own colours are forced on the
	 * rest of the page. The chosen one has a tick, and a ring in its own colour, apart from it
	 * by a gap of the palette's background.
	 */
	.dot {
		forced-color-adjust: none;
		transition: box-shadow 150ms ease-out;
	}

	.swatch[aria-pressed='true'] .dot {
		box-shadow:
			0 0 0 2px var(--popover),
			0 0 0 4px var(--primary);
	}

	.swatch:not([aria-pressed='true']) .check {
		display: none;
	}
</style>
