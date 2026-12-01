<script lang="ts">
	import { SvelteMap } from 'svelte/reactivity';
	import { saveForm } from '#lib/forms/save-form.svelte.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// What the visitor has asked for and the server has not yet answered, laid over the server's
	// data. When the answer arrives the overlay is removed and the server's version is what
	// remains, so a refusal rolls itself back.
	const asked = new SvelteMap<string, boolean>();
	const rows = $derived(
		data.rows.map((row) => ({ ...row, ticked: asked.get(row.name) ?? row.ticked }))
	);

	// One helper for every row. Each row is sent and answered on its own, and a second press of
	// a row takes the place of the first.
	const save = saveForm({
		answer: () => form,
		again: 'replace',
		after: 'keep',
		sending: (fields) => {
			const name = String(fields.get('name'));
			asked.set(name, fields.get('ticked') === 'yes');
			return () => asked.delete(name);
		}
	});

	const query = $derived(data.wait ? `&wait=${data.wait}` : '');
</script>

<svelte:head>
	<title>Stress: a set of like forms</title>
</svelte:head>

<div class="mx-auto max-w-7xl px-6 py-16">
	<h1 class="font-display text-3xl font-semibold tracking-tight">A set of like forms</h1>

	<ul class="mt-8 flex max-w-md flex-col gap-2">
		{#each rows as row (row.name)}
			<li>
				<!-- The query is repeated: without JavaScript the answer lands on the action's address. -->
				<form method="POST" action="?/tick{query}" {@attach save.attach}>
					<input type="hidden" name="name" value={row.name} />
					<!-- The state that is wanted, and not a flip: see +page.server.ts. -->
					<input type="hidden" name="ticked" value={row.ticked ? 'no' : 'yes'} />
					<button
						aria-pressed={row.ticked}
						class="flex h-11 w-full items-center gap-3 rounded-md border border-border bg-card px-3 font-medium"
					>
						<!-- The box is drawn in the text's colour, so it shows in forced-colors mode too. -->
						<span
							aria-hidden="true"
							class="grid size-5 place-items-center rounded-sm border-2 border-current"
						>
							{#if row.ticked}
								<svg
									viewBox="0 0 24 24"
									class="size-4"
									fill="none"
									stroke="currentColor"
									stroke-width="4"
								>
									<path d="M5 12.5l4.5 4.5L19 7.5" />
								</svg>
							{/if}
						</span>
						{row.name}
					</button>
				</form>
			</li>
		{/each}
	</ul>

	<!-- A plain post and a full page load, so the page starts again as well as the server. -->
	<form method="POST" action="?/reset{query}" class="mt-3">
		<button class="h-11 rounded-md border border-border bg-card px-5 font-medium">Reset</button>
	</form>

	<p role="status" data-state={save.status} class={['mt-3 min-h-12', save.failed && 'font-medium']}>
		{save.message}
	</p>

	<p class="mt-6 text-muted-foreground">This sentence must not move.</p>
</div>
