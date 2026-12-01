<!-- A sheet from each side, closed, each with its header, title, description, footer and close buttons. -->
<script lang="ts">
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import { buttonVariants } from '#lib/components/ui/button/index.ts';
	import type { Side } from '#lib/components/ui/sheet/sheet-content.svelte';

	const sides: Side[] = ['top', 'right', 'bottom', 'left'];
</script>

<div class="flex flex-wrap gap-2">
	{#each sides as side (side)}
		<Sheet.Root>
			<Sheet.Trigger class={buttonVariants({ variant: 'outline' })}>Open {side} sheet</Sheet.Trigger>
			<Sheet.Content {side}>
				<Sheet.Header>
					<Sheet.Title>Edit {side} sheet</Sheet.Title>
					<Sheet.Description>Make changes here.</Sheet.Description>
				</Sheet.Header>
				<Sheet.Footer>
					<Sheet.Close class={buttonVariants()}>Save</Sheet.Close>
				</Sheet.Footer>
			</Sheet.Content>
		</Sheet.Root>
	{/each}
</div>
