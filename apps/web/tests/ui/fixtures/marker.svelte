<!-- Every variant, with an icon and without, holding text and a link, and a marker that is a link. -->
<script lang="ts">
	import InfoIcon from '@lucide/svelte/icons/info';
	import { Marker, MarkerContent, MarkerIcon, markerVariants, type MarkerVariant } from '#lib/components/ui/marker/index.ts';

	const variants = Object.keys(markerVariants.variants.variant) as NonNullable<MarkerVariant>[];
</script>

{#each variants as variant (variant)}
	<Marker {variant}>
		<MarkerContent>A {variant} marker</MarkerContent>
	</Marker>
	<Marker {variant}>
		<MarkerIcon><InfoIcon /></MarkerIcon>
		<MarkerContent>A {variant} marker with an icon</MarkerContent>
	</Marker>
	<Marker {variant}>
		<MarkerContent>A {variant} marker with <a href="#marker-{variant}">a link</a></MarkerContent>
	</Marker>
{/each}
<Marker>
	{#snippet child({ props })}
		<a {...props} href="#marker-whole">A marker that is a link</a>
	{/snippet}
</Marker>
