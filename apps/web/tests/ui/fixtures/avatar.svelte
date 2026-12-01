<!-- Avatars at every size, with an image and with a fallback only, with a badge, and in a group. -->
<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import * as Avatar from '#lib/components/ui/avatar/index.ts';

	const sizes = ['sm', 'default', 'lg'] as const;
	const image =
		"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'%3E%3Crect width='8' height='8' fill='%23c60'/%3E%3C/svg%3E";
</script>

{#each sizes as size (size)}
	<div class="flex flex-wrap items-center gap-4">
		<Avatar.Root {size}>
			<Avatar.Image src={image} alt="Ada, {size}" />
			<Avatar.Fallback>AD</Avatar.Fallback>
		</Avatar.Root>
		<Avatar.Root {size}>
			<Avatar.Fallback>GH</Avatar.Fallback>
		</Avatar.Root>
		<Avatar.Root {size}>
			<Avatar.Fallback>OK</Avatar.Fallback>
			<Avatar.Badge><CheckIcon /><span class="sr-only">Online</span></Avatar.Badge>
		</Avatar.Root>
		<Avatar.Group>
			<Avatar.Root {size}><Avatar.Fallback>AB</Avatar.Fallback></Avatar.Root>
			<Avatar.Root {size}><Avatar.Fallback>CD</Avatar.Fallback></Avatar.Root>
			<Avatar.GroupCount>+3</Avatar.GroupCount>
		</Avatar.Group>
	</div>
{/each}
