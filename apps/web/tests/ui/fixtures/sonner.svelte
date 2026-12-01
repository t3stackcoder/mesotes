<!-- The toaster, and a button for each kind of toast. -->
<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { Toaster } from '#lib/components/ui/sonner/index.ts';
	import { buttonVariants } from '#lib/components/ui/button/index.ts';

	const theme = (document.documentElement.dataset.theme ?? 'system') as 'light' | 'dark' | 'system';
	const toasts = [
		['Show default toast', () => toast('Event created')],
		['Show success toast', () => toast.success('Saved')],
		['Show info toast', () => toast.info('Heads up')],
		['Show warning toast', () => toast.warning('Careful')],
		['Show error toast', () => toast.error('Failed')],
		['Show loading toast', () => toast.loading('Working')],
		['Show toast with action', () => toast('Deleted', { action: { label: 'Undo', onClick: () => {} } })]
	] as const;
</script>

<Toaster {theme} />
<div class="flex flex-wrap gap-2">
	{#each toasts as [label, show] (label)}
		<button type="button" class={buttonVariants({ variant: 'outline' })} onclick={show}>{label}</button>
	{/each}
</div>
