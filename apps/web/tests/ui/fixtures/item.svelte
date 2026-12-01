<!-- Every item variant at every size, every media variant, a link item, and a group with a separator. -->
<script lang="ts">
	import FileIcon from '@lucide/svelte/icons/file';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Item from '#lib/components/ui/item/index.ts';
	import { itemVariants, type ItemSize, type ItemVariant } from '#lib/components/ui/item/item.svelte';
	import { itemMediaVariants, type ItemMediaVariant } from '#lib/components/ui/item/item-media.svelte';

	const variants = Object.keys(itemVariants.variants.variant) as ItemVariant[];
	const sizes = Object.keys(itemVariants.variants.size) as ItemSize[];
	const medias = Object.keys(itemMediaVariants.variants.variant) as ItemMediaVariant[];
	const image =
		"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'%3E%3Crect width='8' height='8' fill='%23c60'/%3E%3C/svg%3E";
</script>

<Item.Group>
	{#each variants as variant (variant)}
		{#each sizes as size (size)}
			<Item.Root {variant} {size} role="listitem">
				<Item.Content>
					<Item.Title>{variant} {size}</Item.Title>
					<Item.Description>What this item is.</Item.Description>
				</Item.Content>
				<Item.Actions><Button variant="outline" size="sm">Open {variant} {size}</Button></Item.Actions>
			</Item.Root>
		{/each}
		<Item.Separator decorative />
	{/each}
</Item.Group>

{#each medias as media (media)}
	<Item.Root variant="outline">
		<Item.Header>Header, {media}</Item.Header>
		<Item.Media variant={media}>
			{#if media === 'image'}
				<img src={image} alt="" />
			{:else}
				<FileIcon />
			{/if}
		</Item.Media>
		<Item.Content>
			<Item.Title>Media {media}</Item.Title>
			<Item.Description>With a header and a footer.</Item.Description>
		</Item.Content>
		<Item.Footer>Footer, {media}</Item.Footer>
	</Item.Root>
{/each}

<Item.Root variant="outline">
	{#snippet child({ props })}
		<a href="#item-link" {...props}>
			<Item.Content><Item.Title>An item that is a link</Item.Title></Item.Content>
		</a>
	{/snippet}
</Item.Root>
