<script lang="ts">
	import { tick } from 'svelte';
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { Theme } from '#lib/theme.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	// Follows the server after each navigation, and is set directly by the toggle.
	let theme = $derived(data.theme);
	let next: Theme = $derived(theme === 'dark' ? 'light' : 'dark');

	// Without JavaScript the form posts to /theme, which saves the choice and
	// reloads the page. With it, the two themes cross-fade in place (layout.css
	// sets the pace) and the same request saves the choice in the background.
	function switchTheme(event: SubmitEvent & { currentTarget: EventTarget & HTMLFormElement }) {
		event.preventDefault();
		const form = event.currentTarget;
		const body = new FormData(form);
		const apply = async () => {
			theme = next;
			document.documentElement.dataset.theme = theme;
			// The toggle's own icon changes too, and the fade should end on the finished page.
			await tick();
		};
		// Browsers without view transitions switch at once.
		if (document.startViewTransition) document.startViewTransition(apply);
		else apply();
		// If saving fails (offline, say), the theme still switches for this page.
		fetch(form.action, { method: 'POST', body, redirect: 'manual' }).catch(() => {});
	}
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
	class="sr-only rounded-md bg-surface font-medium text-accent focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-20 focus:px-4 focus:py-3"
>
	Skip to main content
</a>

<!--
	Opaque, so the text in it keeps its contrast whatever scrolls beneath. The
	faint line marks the edge that content passes under, and the negative margin
	keeps the header at the 4.25rem the page's layout counts on.
-->
<header class="sticky top-0 z-10 -mb-px border-b border-border/30 bg-canvas">
	<div class="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
		<p class="flex items-center gap-2.5 font-display text-lg font-semibold">
			<svg aria-hidden="true" viewBox="0 0 32 32" class="size-6 text-accent">
				<circle cx="16" cy="16" r="12.5" fill="none" stroke="currentColor" stroke-width="3" />
				<circle cx="16" cy="16" r="4" fill="currentColor" />
			</svg>
			Mesotes
		</p>
		<div class="flex items-center gap-1">
			<!--
				A checkbox, so it works without JavaScript: layout.css pauses every
				scene while it is checked. Hidden with reduced motion, when nothing moves.
				The checkbox draws nothing itself but covers the whole target, so it
				takes the click and shows the focus ring.
			-->
			<label
				class="relative grid size-11 place-items-center rounded-md border border-transparent text-ink-muted hover:text-ink motion-reduce:hidden"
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
			<form method="POST" action="/theme" onsubmit={switchTheme}>
				<input type="hidden" name="theme" value={next} />
				<!-- The transparent border shows as the button outline in forced-colors mode. -->
				<button
					class="grid size-11 place-items-center rounded-md border border-transparent text-ink-muted hover:text-ink"
				>
					<span class="sr-only">Switch to {next} theme</span>
					<svg
						aria-hidden="true"
						viewBox="0 0 24 24"
						class="size-5"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
					>
						{#if next === 'light'}
							<circle cx="12" cy="12" r="4" />
							<path
								d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
							/>
						{:else}
							<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11Z" />
						{/if}
					</svg>
				</button>
			</form>
		</div>
	</div>
</header>

<main id="main">
	{@render children()}
</main>

<footer class="border-t border-border">
	<div
		class="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-10 text-ink-muted sm:flex-row sm:justify-between"
	>
		<p>
			Mesotes, from the Greek <span lang="grc">μεσότης</span>: the mean between too much and too
			little.
		</p>
		<p>SvelteKit · Go · Rust · Postgres · Redis</p>
	</div>
</footer>
