<!--
	A page for the fixtures under test: each in a section of its own, in the main landmark, under
	a heading, as a page of the site would hold them. A fixture that lays out a whole page, with
	its own main landmark and heading, is the page itself.

	A fixture's rows stand 28px apart. A row holding only a 16px control (a checkbox and its label)
	is then 44px from the next, and the 44px targets of the two do not overlap (SC 2.5.5).
-->
<script lang="ts">
	import type { Component } from 'svelte';

	let { fixtures, page = false }: { fixtures: [name: string, Fixture: Component][]; page?: boolean } =
		$props();
</script>

{#if page}
	{#each fixtures as [name, Fixture] (name)}
		<Fixture />
	{/each}
{:else}
	<main class="p-6">
		<h1 class="sr-only">Components</h1>
		{#each fixtures as [name, Fixture] (name)}
			<section aria-labelledby="fixture-{name}" data-fixture={name} class="flex flex-col gap-7 py-4">
				<h2 id="fixture-{name}" class="sr-only">{name}</h2>
				<Fixture />
			</section>
		{/each}
	</main>
{/if}
