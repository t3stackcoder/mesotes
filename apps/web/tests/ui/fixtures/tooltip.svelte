<!-- A tooltip on a button, closed, inside its provider. -->
<script lang="ts">
	import * as Tooltip from '#lib/components/ui/tooltip/index.ts';
	import { buttonVariants } from '#lib/components/ui/button/index.ts';
</script>

<Tooltip.Provider>
	<Tooltip.Root>
		<Tooltip.Trigger class={buttonVariants({ variant: 'outline' })}>Open tooltip</Tooltip.Trigger>
		<Tooltip.Content>Add to library</Tooltip.Content>
	</Tooltip.Root>
</Tooltip.Provider>
