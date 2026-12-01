<!-- A navigation menu, closed: two triggers with content, and a plain link. -->
<script lang="ts">
	import * as NavigationMenu from '#lib/components/ui/navigation-menu/index.ts';
	import { navigationMenuTriggerStyle } from '#lib/components/ui/navigation-menu/navigation-menu-trigger.svelte';

	const started = ['Introduction', 'Installation', 'Typography'];
	const components = ['Alert dialog', 'Hover card', 'Progress'];
</script>

<NavigationMenu.Root aria-label="Main">
	<NavigationMenu.List>
		<NavigationMenu.Item>
			<NavigationMenu.Trigger>Getting started</NavigationMenu.Trigger>
			<NavigationMenu.Content>
				<ul class="grid w-64 gap-1">
					{#each started as name (name)}
						<li><NavigationMenu.Link href="#navigation-menu-{name}">{name}</NavigationMenu.Link></li>
					{/each}
				</ul>
			</NavigationMenu.Content>
		</NavigationMenu.Item>
		<NavigationMenu.Item>
			<NavigationMenu.Trigger>Components</NavigationMenu.Trigger>
			<NavigationMenu.Content>
				<ul class="grid w-64 gap-1">
					{#each components as name (name)}
						<li><NavigationMenu.Link href="#navigation-menu-{name}">{name}</NavigationMenu.Link></li>
					{/each}
				</ul>
			</NavigationMenu.Content>
		</NavigationMenu.Item>
		<NavigationMenu.Item>
			<NavigationMenu.Link href="#navigation-menu-documentation" class={navigationMenuTriggerStyle()}>
				Documentation
			</NavigationMenu.Link>
		</NavigationMenu.Item>
	</NavigationMenu.List>
</NavigationMenu.Root>
