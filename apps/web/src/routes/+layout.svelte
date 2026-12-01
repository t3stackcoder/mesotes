<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import AccentPicker from '#lib/theme/AccentPicker.svelte';
	import ThemeSwitch from '#lib/theme/ThemeSwitch.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<!--
	SvelteKit takes over scroll restoration and puts the position back only once
	its scripts have started, so a refresh would paint the top of the page first
	and then jump. Handing restoration back to the browser as the page leaves
	means the server-rendered page is painted in the right place from its first
	frame. SvelteKit takes over again when it starts; a page restored from the
	back/forward cache doesn't restart it, so that case is reset here.
-->
<svelte:window
	onpagehide={() => (history.scrollRestoration = 'auto')}
	onpageshow={() => (history.scrollRestoration = 'manual')}
/>

<!-- Above the sticky header when focused, which would otherwise cover it. -->
<a
	href="#main"
	class="sr-only rounded-md bg-card font-medium text-primary focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-20 focus:px-4 focus:py-3"
>
	Skip to main content
</a>

<!--
	Opaque, so the text in it keeps its contrast whatever scrolls beneath. The
	faint line marks the edge that content passes under, and the negative margin
	keeps the header at the 4.25rem the page's layout counts on.
-->
<header class="sticky top-0 z-10 -mb-px border-b border-border/30 bg-background">
	<div class="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
		<p class="flex items-center gap-2.5 font-display text-lg font-semibold">
			<svg aria-hidden="true" viewBox="0 0 32 32" class="size-6 text-primary">
				<circle cx="16" cy="16" r="12.5" fill="none" stroke="currentColor" stroke-width="3" />
				<circle cx="16" cy="16" r="4" fill="currentColor" />
			</svg>
			<!--
				Out of sight, though still read out, in a window too narrow for it beside the
				controls: at 320px wide they leave room for the mark and no more.
			-->
			<span class="max-[26rem]:sr-only">Mesotes</span>
		</p>
		<!--
			A fixed width, written out as what it holds: the pause switch and the accent button
			(2.75rem each), the theme switch (8.25rem), and two gaps of 0.25rem. Sized by its
			contents, it would be drawn narrower if the first paint came before the last of
			them had arrived, and what was there would then move left. With reduced motion
			the pause switch is gone, and its width and gap with it.
		-->
		<div class="flex w-57 shrink-0 items-center justify-end gap-1 motion-reduce:w-45">
			<!--
				A checkbox, so it works without JavaScript: layout.css pauses every
				scene while it is checked. Hidden with reduced motion, when nothing moves.
				The checkbox draws nothing itself but covers the whole target, so it
				takes the click and shows the focus ring.
			-->
			<label
				class="relative grid size-11 place-items-center rounded-md border border-transparent text-muted-foreground hover:text-foreground motion-reduce:hidden"
			>
				<input
					id="pause-motion"
					type="checkbox"
					role="switch"
					class="peer absolute inset-0 cursor-pointer appearance-none rounded-md"
				/>
				<span class="sr-only">Pause animations</span>
				<svg
					aria-hidden="true"
					viewBox="0 0 24 24"
					class="size-5 peer-checked:hidden"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
				>
					<path d="M9 5v14M15 5v14" />
				</svg>
				<svg
					aria-hidden="true"
					viewBox="0 0 24 24"
					class="hidden size-5 peer-checked:block"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linejoin="round"
				>
					<path d="M8 5v14l11-7Z" />
				</svg>
			</label>
			<ThemeSwitch chosen={data.theme} />
			<AccentPicker chosen={data.hue} />
		</div>
	</div>
</header>

<main id="main">
	{@render children()}
</main>

<footer class="border-t border-border">
	<div
		class="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-10 text-muted-foreground sm:flex-row sm:justify-between"
	>
		<p>
			Mesotes, from the Greek <span lang="grc">μεσότης</span>: the mean between too much and too
			little.
		</p>
		<p>SvelteKit · Go · Rust · Postgres · Redis</p>
	</div>
</footer>
