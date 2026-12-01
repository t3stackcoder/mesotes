<!-- An inline command menu with groups, items, a link, shortcuts, a separator and the empty and loading states; and a command palette, closed. -->
<script lang="ts">
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import * as Command from '#lib/components/ui/command/index.ts';
	import { buttonVariants } from '#lib/components/ui/button/index.ts';

	let open = $state(false);
</script>

<Command.Root class="max-w-sm rounded-lg border" label="Commands">
	<Command.Input aria-label="Search commands" placeholder="Type a command or search" />
	<Command.List>
		<Command.Empty>No results found.</Command.Empty>
		<Command.Group heading="Suggestions">
			<Command.Item><CalendarIcon /> Calendar</Command.Item>
			<Command.LinkItem href="#command-settings"><SettingsIcon /> Settings <Command.Shortcut>Ctrl+S</Command.Shortcut></Command.LinkItem>
			<Command.Item disabled>Disabled</Command.Item>
		</Command.Group>
		<Command.Separator />
		<Command.Group heading="More">
			<Command.Item>Profile</Command.Item>
		</Command.Group>
	</Command.List>
	<!-- Beside the list: a listbox may hold only options and groups. -->
	<Command.Loading>Loading...</Command.Loading>
</Command.Root>

<button type="button" class={buttonVariants({ variant: 'outline' })} onclick={() => (open = true)}>
	Open command palette
</button>
<Command.Dialog bind:open>
	<Command.Input aria-label="Search the palette" placeholder="Type a command or search" />
	<Command.List>
		<Command.Empty>No results found.</Command.Empty>
		<Command.Group heading="Suggestions">
			<Command.Item>Calendar</Command.Item>
			<Command.Item>Settings</Command.Item>
		</Command.Group>
	</Command.List>
</Command.Dialog>
