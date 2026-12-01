<!-- A menubar of three menus, closed: the first holds every kind of item, a submenu and the destructive item. -->
<script lang="ts">
	import * as Menubar from '#lib/components/ui/menubar/index.ts';

	let showBookmarks = $state(true);
	let showUrls = $state(false);
	let person = $state('benoit');
</script>

<Menubar.Root aria-label="Application">
	<Menubar.Menu>
		<Menubar.Trigger>File</Menubar.Trigger>
		<Menubar.Content>
			<Menubar.Label>Document</Menubar.Label>
			<Menubar.Group>
				<Menubar.GroupHeading>Actions</Menubar.GroupHeading>
				<Menubar.Item>New tab <Menubar.Shortcut>Ctrl+T</Menubar.Shortcut></Menubar.Item>
				<Menubar.Item inset>Inset item</Menubar.Item>
				<Menubar.Item disabled>Disabled item</Menubar.Item>
			</Menubar.Group>
			<Menubar.Separator />
			<Menubar.CheckboxItem bind:checked={showBookmarks}>Always show bookmarks</Menubar.CheckboxItem>
			<Menubar.CheckboxItem bind:checked={showUrls}>Always show full URLs</Menubar.CheckboxItem>
			<Menubar.Separator />
			<Menubar.RadioGroup bind:value={person} aria-label="People">
				<Menubar.RadioItem value="andy">Andy</Menubar.RadioItem>
				<Menubar.RadioItem value="benoit">Benoit</Menubar.RadioItem>
			</Menubar.RadioGroup>
			<Menubar.Separator />
			<Menubar.Sub>
				<Menubar.SubTrigger>Share</Menubar.SubTrigger>
				<Menubar.SubContent>
					<Menubar.Item>Email link</Menubar.Item>
					<Menubar.Item>Messages</Menubar.Item>
				</Menubar.SubContent>
			</Menubar.Sub>
			<Menubar.Separator />
			<Menubar.Item variant="destructive">Quit</Menubar.Item>
		</Menubar.Content>
	</Menubar.Menu>
	<Menubar.Menu>
		<Menubar.Trigger>Edit</Menubar.Trigger>
		<Menubar.Content>
			<Menubar.Item>Undo</Menubar.Item>
			<Menubar.Item>Redo</Menubar.Item>
		</Menubar.Content>
	</Menubar.Menu>
	<Menubar.Menu>
		<Menubar.Trigger>View</Menubar.Trigger>
		<Menubar.Content>
			<Menubar.Item>Zoom in</Menubar.Item>
			<Menubar.Item>Zoom out</Menubar.Item>
		</Menubar.Content>
	</Menubar.Menu>
</Menubar.Root>
