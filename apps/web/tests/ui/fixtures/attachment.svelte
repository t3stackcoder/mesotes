<!-- Every size and orientation in each state, an image, a button and a link, with actions. -->
<script lang="ts">
	import FileIcon from '@lucide/svelte/icons/file-text';
	import XIcon from '@lucide/svelte/icons/x';
	import {
		Attachment,
		AttachmentAction,
		AttachmentActions,
		AttachmentContent,
		AttachmentDescription,
		AttachmentGroup,
		AttachmentMedia,
		AttachmentTitle,
		AttachmentTrigger,
		attachmentVariants,
		type AttachmentOrientation,
		type AttachmentSize,
		type AttachmentState
	} from '#lib/components/ui/attachment/index.ts';

	const sizes = Object.keys(attachmentVariants.variants.size) as NonNullable<AttachmentSize>[];
	const orientations = Object.keys(attachmentVariants.variants.orientation) as NonNullable<AttachmentOrientation>[];
	const states: AttachmentState[] = ['idle', 'uploading', 'processing', 'error', 'done'];
	const image =
		"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Crect width='40' height='40' fill='%2394a3b8'/%3E%3C/svg%3E";
</script>

{#each orientations as orientation (orientation)}
	{#each sizes as size (size)}
		<AttachmentGroup>
			{#each states as state (state)}
				<Attachment {state} {size} {orientation}>
					<AttachmentMedia>
						<FileIcon />
					</AttachmentMedia>
					<AttachmentContent>
						<AttachmentTitle>{state} file.pdf</AttachmentTitle>
						<AttachmentDescription>{orientation} {size}, {state}</AttachmentDescription>
					</AttachmentContent>
					<AttachmentActions>
						<AttachmentAction aria-label="Remove {state} {orientation} {size}"><XIcon /></AttachmentAction>
					</AttachmentActions>
				</Attachment>
			{/each}
		</AttachmentGroup>
	{/each}
{/each}

<AttachmentGroup>
	<Attachment>
		<AttachmentMedia variant="image"><img src={image} alt="" /></AttachmentMedia>
		<AttachmentContent>
			<AttachmentTitle>photo.png</AttachmentTitle>
			<AttachmentDescription>Image</AttachmentDescription>
		</AttachmentContent>
	</Attachment>
	<Attachment state="uploading">
		<AttachmentMedia variant="image"><img src={image} alt="" /></AttachmentMedia>
	</Attachment>
	<Attachment>
		<AttachmentMedia><FileIcon /></AttachmentMedia>
		<AttachmentContent>
			<AttachmentTitle>report.pdf</AttachmentTitle>
			<AttachmentDescription>Opens a button</AttachmentDescription>
		</AttachmentContent>
		<AttachmentTrigger aria-label="Open report.pdf" />
	</Attachment>
	<Attachment>
		<AttachmentMedia><FileIcon /></AttachmentMedia>
		<AttachmentContent>
			<AttachmentTitle>notes.pdf</AttachmentTitle>
			<AttachmentDescription>Opens a link</AttachmentDescription>
		</AttachmentContent>
		<AttachmentTrigger>
			{#snippet child({ props })}
				<a {...props} href="#attachment-notes"><span class="sr-only">Open notes.pdf</span></a>
			{/snippet}
		</AttachmentTrigger>
	</Attachment>
</AttachmentGroup>
