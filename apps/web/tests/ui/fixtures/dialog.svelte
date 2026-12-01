<!-- A dialog, closed, with its header, title, description, footer and close buttons. -->
<script lang="ts">
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import { buttonVariants } from '#lib/components/ui/button/index.ts';
</script>

<Dialog.Root>
	<Dialog.Trigger class={buttonVariants({ variant: 'outline' })}>Open dialog</Dialog.Trigger>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Edit profile</Dialog.Title>
			<Dialog.Description>Change how others see you.</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer>
			<Dialog.Close class={buttonVariants({ variant: 'outline' })}>Cancel</Dialog.Close>
			<Dialog.Close class={buttonVariants()}>Save</Dialog.Close>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
