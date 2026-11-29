<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	const sources = {
		compute: 'Computed by the Rust service',
		database: 'Read from Postgres',
		cache: 'Served from the Redis cache'
	};
</script>

<svelte:head>
	<title>Prime factorization · Mesotes</title>
</svelte:head>

<div class="max-w-prose space-y-8">
	<div class="space-y-3">
		<h1 class="font-display text-4xl font-semibold tracking-tight">Prime factorization</h1>
		<p class="text-ink-muted">
			The web app asks the Go API. The API answers from Redis or Postgres when it can, and asks
			the Rust service when it can't.
		</p>
	</div>

	<form
		method="POST"
		class="space-y-2 rounded-lg border border-border bg-surface p-6"
		use:enhance={() =>
			({ update }) =>
				update({ reset: false })}
	>
		<label for="n" class="block font-medium">Number</label>
		<p id="n-hint" class="text-sm text-ink-muted">A whole number from 2 to 9007199254740991.</p>
		<div class="flex flex-wrap gap-3">
			<input
				id="n"
				name="n"
				required
				inputmode="numeric"
				autocomplete="off"
				value={form?.n ?? ''}
				aria-describedby={form?.error ? 'n-hint n-error' : 'n-hint'}
				aria-invalid={form?.error ? true : undefined}
				class="h-11 min-w-0 flex-1 rounded-md border border-border bg-surface px-3"
			/>
			<!-- The transparent border shows as the button outline in forced-colors mode. -->
			<button
				class="h-11 rounded-md border border-transparent bg-accent px-5 font-medium text-on-accent hover:bg-accent-strong"
			>
				Factorize
			</button>
		</div>
	</form>

	<div role="status">
		{#if form?.error}
			<p id="n-error" class="text-danger">{form.error}</p>
		{:else if form?.factors}
			<dl class="space-y-4">
				<div>
					<dt class="text-sm text-ink-muted">Prime factors of {form.n}</dt>
					<dd class="font-display text-2xl font-semibold">{form.factors.join(' × ')}</dd>
				</div>
				<div>
					<dt class="text-sm text-ink-muted">Source</dt>
					<dd>{sources[form.source]}</dd>
				</div>
			</dl>
		{/if}
	</div>
</div>
