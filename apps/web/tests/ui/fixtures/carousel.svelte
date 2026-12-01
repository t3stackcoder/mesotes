<!-- A carousel of three slides in each orientation, with previous and next controls. -->
<script lang="ts">
	import * as Carousel from '#lib/components/ui/carousel/index.ts';

	const orientations = ['horizontal', 'vertical'] as const;
</script>

{#each orientations as orientation (orientation)}
	<div class={orientation === 'horizontal' ? 'px-12' : 'py-12'}>
		<Carousel.Root {orientation} aria-label="The {orientation} carousel" class="w-full max-w-xs">
			<Carousel.Content class={orientation === 'vertical' ? 'h-24' : ''}>
				{#each [1, 2, 3] as slide (slide)}
					<Carousel.Item aria-label="{slide} of 3">
						<div class="flex h-20 items-center justify-center rounded-lg border">Slide {slide}</div>
					</Carousel.Item>
				{/each}
			</Carousel.Content>
			<Carousel.Previous />
			<Carousel.Next />
		</Carousel.Root>
	</div>
{/each}
