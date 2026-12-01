<!-- An image held to a wide ratio and one held to a square. -->
<script lang="ts">
	import * as AspectRatio from '#lib/components/ui/aspect-ratio/index.ts';

	const image =
		"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3Crect width='16' height='9' fill='%23336'/%3E%3C/svg%3E";
	const ratios = [
		{ name: 'wide', ratio: 16 / 9 },
		{ name: 'square', ratio: 1 }
	];
</script>

{#each ratios as { name, ratio } (name)}
	<div class="w-48">
		<AspectRatio.Root {ratio}>
			<img src={image} alt="A blue panel, {name}" class="size-full rounded-lg object-cover" />
		</AspectRatio.Root>
	</div>
{/each}
