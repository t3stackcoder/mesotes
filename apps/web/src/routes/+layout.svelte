<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<a
	href="#main"
	class="sr-only rounded-md bg-surface font-medium text-accent focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:px-4 focus:py-3"
>
	Skip to main content
</a>

<header class="border-b border-border">
	<div class="mx-auto max-w-3xl px-6 py-4">
		<p class="font-display text-lg font-semibold">Mesotes</p>
	</div>
</header>

<main id="main" class="mx-auto max-w-3xl px-6 py-12">
	{@render children()}
</main>
