<!-- A context menu, closed, with every kind of item, a submenu and the destructive item. -->
<script lang="ts">
	import * as ContextMenu from '#lib/components/ui/context-menu/index.ts';

	let showBookmarks = $state(true);
	let showUrls = $state(false);
	let person = $state('pedro');
</script>

<ContextMenu.Root>
	<ContextMenu.Trigger class="flex h-36 w-72 items-center justify-center rounded-lg border border-dashed text-sm">
		Right-click here
	</ContextMenu.Trigger>
	<ContextMenu.Content class="w-56" aria-label="Page actions">
		<ContextMenu.Label>Page</ContextMenu.Label>
		<ContextMenu.Group>
			<ContextMenu.GroupHeading>Navigate</ContextMenu.GroupHeading>
			<ContextMenu.Item>Back <ContextMenu.Shortcut>Alt+Left</ContextMenu.Shortcut></ContextMenu.Item>
			<ContextMenu.Item inset>Inset item</ContextMenu.Item>
			<ContextMenu.Item disabled>Disabled item</ContextMenu.Item>
		</ContextMenu.Group>
		<ContextMenu.Separator />
		<ContextMenu.CheckboxItem bind:checked={showBookmarks}>Show bookmarks</ContextMenu.CheckboxItem>
		<ContextMenu.CheckboxItem bind:checked={showUrls}>Show full URLs</ContextMenu.CheckboxItem>
		<ContextMenu.Separator />
		<ContextMenu.RadioGroup bind:value={person} aria-label="People">
			<ContextMenu.RadioItem value="pedro">Pedro</ContextMenu.RadioItem>
			<ContextMenu.RadioItem value="colm">Colm</ContextMenu.RadioItem>
		</ContextMenu.RadioGroup>
		<ContextMenu.Separator />
		<ContextMenu.Sub>
			<ContextMenu.SubTrigger>More tools</ContextMenu.SubTrigger>
			<ContextMenu.SubContent>
				<ContextMenu.Item>Save page</ContextMenu.Item>
				<ContextMenu.Item>Developer tools</ContextMenu.Item>
			</ContextMenu.SubContent>
		</ContextMenu.Sub>
		<ContextMenu.Separator />
		<ContextMenu.Item variant="destructive">Delete</ContextMenu.Item>
	</ContextMenu.Content>
</ContextMenu.Root>
