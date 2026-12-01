<script lang="ts">
	import { untrack } from 'svelte';
	import Field from '#lib/forms/Field.svelte';
	import { saveForm } from '#lib/forms/save-form.svelte.ts';
	import Submit from '#lib/forms/Submit.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The field keeps what was typed, so the next number can be sent at once. The rule for a
	// second send is fixed when the form is set up, so it is read once: another rule is another
	// page load.
	const save = saveForm({
		answer: () => form,
		again: untrack(() => data.again),
		after: 'keep'
	});
</script>

<svelte:head>
	<title>Stress: a form, sent again before its answer</title>
</svelte:head>

<div class="mx-auto max-w-7xl px-6 py-16">
	<h1 class="font-display text-3xl font-semibold tracking-tight">
		A form, sent again before its answer: {data.again}
	</h1>

	<form
		method="POST"
		action="?/save&again={data.again}"
		{@attach save.attach}
		class="mt-8 flex max-w-md items-start gap-3"
	>
		<Field
			name="value"
			type="number"
			label="A number, 1 to 9"
			class="flex-1"
			defaultValue={save.answer?.values?.value ?? '1'}
			error={save.answer?.errors?.value}
		/>
		<!-- Level with the input: under a label's line and the gap below it. -->
		<Submit label="Save" working="Saving" busy={save.busy} class="mt-7.5" />
	</form>

	<!-- A plain post and a full page load, so the page starts again as well as the server. -->
	<form method="POST" action="?/reset&again={data.again}" class="mt-3">
		<button class="h-11 rounded-md border border-border bg-card px-5 font-medium">Reset</button>
	</form>

	<p role="status" data-state={save.status} class={['mt-3 min-h-12', save.failed && 'font-medium']}>
		{save.message}
	</p>

	<dl class="mt-3 grid max-w-xl grid-cols-[14rem_minmax(0,1fr)] gap-y-2 tabular-nums">
		<dt class="text-muted-foreground">The page was last told</dt>
		<dd data-told class="min-h-6">{save.answer?.saved ? `saved ${save.answer.saved}` : ''}</dd>
		<dt class="text-muted-foreground">The server holds</dt>
		<dd data-held class="min-h-6">{data.held}</dd>
		<dt class="text-muted-foreground">Arrived at the server</dt>
		<dd data-arrivals class="min-h-6">{data.arrivals.join(', ')}</dd>
	</dl>

	<p class="mt-6 text-muted-foreground">This sentence must not move.</p>
</div>
