<script lang="ts">
	import { untrack } from 'svelte';
	import Field from '#lib/forms/Field.svelte';
	import { saveForm } from '#lib/forms/save-form.svelte.ts';
	import Submit from '#lib/forms/Submit.svelte';
	import Textarea from '#lib/forms/Textarea.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The time limit is fixed when the form is set up, so it is read once.
	const save = saveForm({ answer: () => form, limit: untrack(() => data.limit) });

	// The page's own query, repeated in the form's address: without JavaScript the answer
	// lands there.
	const query = $derived(
		[
			data.as && `as=${data.as}`,
			data.wait && `wait=${data.wait}`,
			data.limit && `limit=${data.limit}`
		]
			.filter(Boolean)
			.map((part) => `&${part}`)
			.join('')
	);
</script>

<svelte:head>
	<title>Stress: a form, an action's answers</title>
</svelte:head>

<div class="mx-auto max-w-7xl px-6 py-16">
	<h1 class="font-display text-3xl font-semibold tracking-tight">
		A form, answered: {data.as ?? 'saved'}
	</h1>

	<form method="POST" action="?/send{query}" {@attach save.attach} class="mt-8 max-w-md">
		<Field
			name="title"
			label="Title"
			required
			autocomplete="off"
			faults={{ missing: 'A title is needed.' }}
			defaultValue={save.answer?.values?.title}
			error={save.answer?.errors?.title}
		/>

		<label for="note" class="mt-3 block font-medium">Note</label>
		<Textarea
			id="note"
			name="note"
			rows={2}
			defaultValue={save.answer?.values?.note}
			aria-invalid={save.answer?.errors?.note ? 'true' : undefined}
			aria-describedby="note-error"
			class="mt-1.5 block w-full rounded-md border border-border bg-card px-3 py-2"
		/>
		<p id="note-error" class="mt-1 min-h-5 text-sm font-medium">
			{save.answer?.errors?.note ?? ''}
		</p>

		<Field
			name="password"
			type="password"
			label="Password"
			autocomplete="off"
			class="mt-3"
			defaultValue={save.answer?.values?.password}
			error={save.answer?.errors?.password}
		/>

		<Submit label="Send" working="Sending" busy={save.busy} class="mt-3" />

		<!-- Two lines: the longest thing it has to say fills both in a narrow window. -->
		<p
			role="status"
			data-state={save.status}
			class={['mt-3 min-h-12', save.failed && 'font-medium']}
		>
			{save.message || (data.arrived ? 'Arrived by redirect.' : '')}
		</p>
	</form>

	<p class="mt-6">Saved <span data-saves>{data.saves}</span> times.</p>

	<p class="mt-6">
		<a href="/stress/forms/burst" class="font-medium text-primary underline underline-offset-4">
			Another page
		</a>
	</p>

	<p class="mt-6 text-muted-foreground">This sentence must not move.</p>
</div>
