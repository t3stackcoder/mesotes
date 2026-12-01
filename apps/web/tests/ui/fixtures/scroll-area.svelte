<!-- Scroll areas that scroll up and down, across, and both ways, each named and each holding links to focus. -->
<script lang="ts">
	import * as ScrollArea from '#lib/components/ui/scroll-area/index.ts';

	const orientations = ['vertical', 'horizontal', 'both'] as const;
	const lines = Array.from({ length: 30 }, (_, i) => i + 1);
</script>

{#each orientations as orientation (orientation)}
	<ScrollArea.Root
		{orientation}
		role="region"
		aria-label="Scrolls {orientation}"
		class="h-32 w-56 rounded-lg border"
	>
		<div class="p-3" class:w-max={orientation !== 'vertical'}>
			{#each lines as line (line)}
				<p>
					<a href="#scroll-area-{orientation}-{line}">Line {line}</a>, with enough text to run past the edge of the area.
				</p>
			{/each}
		</div>
	</ScrollArea.Root>
{/each}
