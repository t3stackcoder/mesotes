<!-- A collapsible that is open and one that is closed. -->
<script lang="ts">
	import * as Collapsible from '#lib/components/ui/collapsible/index.ts';
	import { buttonVariants } from '#lib/components/ui/button/index.ts';

	const states = [true, false];
</script>

{#each states as open (open)}
	<Collapsible.Root {open} class="flex flex-col gap-2">
		<Collapsible.Trigger class={buttonVariants({ variant: 'outline' })}>
			Details, {open ? 'open' : 'closed'}
		</Collapsible.Trigger>
		<Collapsible.Content>More about the thing, {open ? 'open' : 'closed'}.</Collapsible.Content>
	</Collapsible.Root>
{/each}
