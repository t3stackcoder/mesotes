<!-- An empty state with each media variant, a title, a description and content. -->
<script lang="ts">
	import InboxIcon from '@lucide/svelte/icons/inbox';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Empty from '#lib/components/ui/empty/index.ts';
	import { emptyMediaVariants, type EmptyMediaVariant } from '#lib/components/ui/empty/empty-media.svelte';

	const variants = Object.keys(emptyMediaVariants.variants.variant) as EmptyMediaVariant[];
</script>

{#each variants as variant (variant)}
	<Empty.Root class="border">
		<Empty.Header>
			<Empty.Media {variant}><InboxIcon /></Empty.Media>
			<Empty.Title>Nothing here, {variant}</Empty.Title>
			<Empty.Description>Messages you get will appear here.</Empty.Description>
		</Empty.Header>
		<Empty.Content><Button variant="outline">Write {variant}</Button></Empty.Content>
	</Empty.Root>
{/each}
