<!-- A toggle of every variant and size, off, on and with an icon, and one invalid and one disabled. -->
<script lang="ts">
	import BoldIcon from '@lucide/svelte/icons/bold';
	import { Toggle, toggleVariants, type ToggleSize, type ToggleVariant } from '#lib/components/ui/toggle/index.ts';

	const variants = Object.keys(toggleVariants.variants.variant) as ToggleVariant[];
	const sizes = Object.keys(toggleVariants.variants.size) as ToggleSize[];
</script>

{#each variants as variant (variant)}
	<div class="flex flex-wrap items-center gap-2">
		{#each sizes as size (size)}
			<Toggle {variant} {size}>{variant} {size} off</Toggle>
			<Toggle {variant} {size} pressed>{variant} {size} on</Toggle>
			<Toggle {variant} {size} aria-label="Bold, {variant} {size}"><BoldIcon /></Toggle>
		{/each}
	</div>
{/each}
<div class="flex flex-wrap items-center gap-2">
	<Toggle aria-invalid="true">Invalid</Toggle>
	<Toggle disabled>Disabled</Toggle>
	<Toggle disabled pressed>Disabled and on</Toggle>
</div>
