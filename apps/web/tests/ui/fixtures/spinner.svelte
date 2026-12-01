<!-- Spinners at three sizes, and one with its own name. -->
<script lang="ts">
	import { Spinner } from '#lib/components/ui/spinner/index.ts';

	const sizes = ['size-4', 'size-6', 'size-8'];
</script>

<div class="flex items-center gap-4">
	{#each sizes as size (size)}
		<Spinner class={size} aria-label="Loading, {size}" />
	{/each}
	<Spinner aria-label="Saving" />
</div>
