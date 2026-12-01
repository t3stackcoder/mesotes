<!-- A popover, a date picker and a combobox, closed. -->
<script lang="ts">
	import * as Command from '#lib/components/ui/command/index.ts';
	import * as Popover from '#lib/components/ui/popover/index.ts';
	import { buttonVariants } from '#lib/components/ui/button/index.ts';
	import { Calendar } from '#lib/components/ui/calendar/index.ts';

	const frameworks = ['SvelteKit', 'Next.js', 'Nuxt', 'Astro'];
</script>

<div class="flex flex-wrap gap-2">
	<Popover.Root>
		<Popover.Trigger class={buttonVariants({ variant: 'outline' })}>Open popover</Popover.Trigger>
		<Popover.Content aria-label="Dimensions">
			<Popover.Header>
				<Popover.Title>Dimensions</Popover.Title>
				<Popover.Description>Set the dimensions for the layer.</Popover.Description>
			</Popover.Header>
			<Popover.Close class={buttonVariants({ variant: 'outline' })}>Done</Popover.Close>
		</Popover.Content>
	</Popover.Root>

	<Popover.Root>
		<Popover.Trigger class={buttonVariants({ variant: 'outline' })}>Pick a date</Popover.Trigger>
		<Popover.Content class="w-auto p-0" aria-label="Date picker">
			<Calendar type="single" />
		</Popover.Content>
	</Popover.Root>

	<Popover.Root>
		<Popover.Trigger class={buttonVariants({ variant: 'outline' })}>Select a framework</Popover.Trigger>
		<Popover.Content class="p-0" aria-label="Frameworks">
			<Command.Root>
				<Command.Input aria-label="Search frameworks" placeholder="Search frameworks" />
				<Command.List>
					<Command.Empty>No framework found.</Command.Empty>
					<Command.Group>
						{#each frameworks as framework (framework)}
							<Command.Item value={framework}>{framework}</Command.Item>
						{/each}
					</Command.Group>
				</Command.List>
			</Command.Root>
		</Popover.Content>
	</Popover.Root>
</div>
