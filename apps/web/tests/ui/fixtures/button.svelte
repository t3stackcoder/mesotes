<!-- Every variant at every size, and a button that is invalid, and one disabled. -->
<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { Button, buttonVariants, type ButtonSize, type ButtonVariant } from '#lib/components/ui/button/index.ts';

	const variants = Object.keys(buttonVariants.variants.variant) as ButtonVariant[];
	const sizes = Object.keys(buttonVariants.variants.size) as ButtonSize[];
</script>

{#each variants as variant (variant)}
	<div class="flex flex-wrap items-center gap-2">
		{#each sizes as size (size)}
			{#if size?.startsWith('icon')}
				<Button {variant} {size} aria-label="Add, {variant} {size}"><PlusIcon /></Button>
			{:else}
				<Button {variant} {size}>{variant} {size}</Button>
			{/if}
		{/each}
		<Button {variant} href="#{variant}">{variant} link</Button>
	</div>
{/each}
<Button aria-invalid="true">Invalid</Button>
<Button disabled>Disabled</Button>
