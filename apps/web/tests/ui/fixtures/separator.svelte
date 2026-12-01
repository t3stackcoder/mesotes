<!-- A separator in each orientation, as a divider that is announced and as one that is only drawn. -->
<script lang="ts">
	import { Separator } from '#lib/components/ui/separator/index.ts';

	const orientations = ['horizontal', 'vertical'] as const;
</script>

{#each orientations as orientation (orientation)}
	{#each [false, true] as decorative (decorative)}
		<div class={orientation === 'vertical' ? 'flex h-6 items-center gap-2' : 'flex flex-col gap-2'}>
			<span>Before</span>
			<Separator {orientation} {decorative} />
			<span>After, {orientation}{decorative ? ', decorative' : ''}</span>
		</div>
	{/each}
{/each}
