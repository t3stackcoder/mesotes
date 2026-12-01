<!-- A toggle group of each variant, size, orientation and spacing, single and multiple, and disabled. -->
<script lang="ts">
	import BoldIcon from '@lucide/svelte/icons/bold';
	import ItalicIcon from '@lucide/svelte/icons/italic';
	import UnderlineIcon from '@lucide/svelte/icons/underline';
	import { toggleVariants, type ToggleSize, type ToggleVariant } from '#lib/components/ui/toggle/index.ts';
	import { ToggleGroup, ToggleGroupItem } from '#lib/components/ui/toggle-group/index.ts';

	const variants = Object.keys(toggleVariants.variants.variant) as ToggleVariant[];
	const sizes = Object.keys(toggleVariants.variants.size) as ToggleSize[];
	const orientations = ['horizontal', 'vertical'] as const;
	const spacings = [0, 2];

	let multiple = $state(['bold', 'italic']);
	let single = $state('bold');
</script>

{#each variants as variant (variant)}
	{#each sizes as size (size)}
		<ToggleGroup type="multiple" {variant} {size} bind:value={multiple} aria-label="{variant} {size}">
			<ToggleGroupItem value="bold" aria-label="Bold, {variant} {size}"><BoldIcon /></ToggleGroupItem>
			<ToggleGroupItem value="italic" aria-label="Italic, {variant} {size}"><ItalicIcon /></ToggleGroupItem>
			<ToggleGroupItem value="underline" aria-label="Underline, {variant} {size}"><UnderlineIcon /></ToggleGroupItem>
		</ToggleGroup>
	{/each}
{/each}
{#each orientations as orientation (orientation)}
	{#each spacings as spacing (spacing)}
		<ToggleGroup type="single" variant="outline" {orientation} {spacing} bind:value={single} aria-label="{orientation}, spacing {spacing}">
			<ToggleGroupItem value="bold">Bold {orientation} {spacing}</ToggleGroupItem>
			<ToggleGroupItem value="italic">Italic {orientation} {spacing}</ToggleGroupItem>
		</ToggleGroup>
	{/each}
{/each}
<ToggleGroup type="single" disabled aria-label="Disabled">
	<ToggleGroupItem value="bold">Bold disabled</ToggleGroupItem>
	<ToggleGroupItem value="italic">Italic disabled</ToggleGroupItem>
</ToggleGroup>
<ToggleGroup type="single" aria-label="One item disabled">
	<ToggleGroupItem value="bold">Bold</ToggleGroupItem>
	<ToggleGroupItem value="italic" disabled>Italic disabled</ToggleGroupItem>
</ToggleGroup>
