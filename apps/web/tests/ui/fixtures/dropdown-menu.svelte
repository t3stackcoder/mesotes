<!-- A dropdown menu, closed, with every kind of item, a submenu and the destructive item. -->
<script lang="ts">
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.ts';
	import { buttonVariants } from '#lib/components/ui/button/index.ts';

	let showStatus = $state(true);
	let showPanel = $state(false);
	let position = $state('bottom');
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger class={buttonVariants({ variant: 'outline' })}>Open dropdown menu</DropdownMenu.Trigger>
	<DropdownMenu.Content class="w-56">
		<DropdownMenu.Label>My account</DropdownMenu.Label>
		<DropdownMenu.Group>
			<DropdownMenu.GroupHeading>Actions</DropdownMenu.GroupHeading>
			<DropdownMenu.Item>Profile</DropdownMenu.Item>
			<DropdownMenu.Item>Settings <DropdownMenu.Shortcut>Ctrl+S</DropdownMenu.Shortcut></DropdownMenu.Item>
			<DropdownMenu.Item inset>Inset item</DropdownMenu.Item>
			<DropdownMenu.Item disabled>Disabled item</DropdownMenu.Item>
		</DropdownMenu.Group>
		<DropdownMenu.Separator />
		<DropdownMenu.CheckboxItem bind:checked={showStatus}>Status bar</DropdownMenu.CheckboxItem>
		<DropdownMenu.CheckboxItem bind:checked={showPanel}>Panel</DropdownMenu.CheckboxItem>
		<DropdownMenu.Separator />
		<DropdownMenu.RadioGroup bind:value={position} aria-label="Panel position">
			<DropdownMenu.RadioItem value="top">Top</DropdownMenu.RadioItem>
			<DropdownMenu.RadioItem value="bottom">Bottom</DropdownMenu.RadioItem>
		</DropdownMenu.RadioGroup>
		<DropdownMenu.Separator />
		<DropdownMenu.Sub>
			<DropdownMenu.SubTrigger>Share</DropdownMenu.SubTrigger>
			<DropdownMenu.SubContent>
				<DropdownMenu.Item>Email</DropdownMenu.Item>
				<DropdownMenu.Item>Message</DropdownMenu.Item>
			</DropdownMenu.SubContent>
		</DropdownMenu.Sub>
		<DropdownMenu.Separator />
		<DropdownMenu.Item variant="destructive">Log out</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>
