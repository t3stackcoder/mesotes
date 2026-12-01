<!-- Tabs in each list variant and orientation, with one active, one inactive and one disabled. -->
<script lang="ts">
	import * as Tabs from '#lib/components/ui/tabs/index.ts';
	import { tabsListVariants, type TabsListVariant } from '#lib/components/ui/tabs/index.ts';

	const variants = Object.keys(tabsListVariants.variants.variant) as TabsListVariant[];
	const orientations = ['horizontal', 'vertical'] as const;
</script>

{#each variants as variant (variant)}
	{#each orientations as orientation (orientation)}
		{@const name = `${variant}-${orientation}`}
		<Tabs.Root value="{name}-a" {orientation}>
			<Tabs.List {variant} aria-label="Tabs, {name}">
				<Tabs.Trigger value="{name}-a">Account</Tabs.Trigger>
				<Tabs.Trigger value="{name}-b">Billing</Tabs.Trigger>
				<Tabs.Trigger value="{name}-c" disabled>Archive</Tabs.Trigger>
			</Tabs.List>
			<Tabs.Content value="{name}-a">Account panel, {name}.</Tabs.Content>
			<Tabs.Content value="{name}-b">Billing panel, {name}.</Tabs.Content>
			<Tabs.Content value="{name}-c">Archive panel, {name}.</Tabs.Content>
		</Tabs.Root>
	{/each}
{/each}
