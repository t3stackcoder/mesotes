<!-- Skeletons as a circle and as lines of text, in a region that is busy. -->
<script lang="ts">
	import { Skeleton } from '#lib/components/ui/skeleton/index.ts';
</script>

<div class="flex items-center gap-4" aria-busy="true">
	<Skeleton class="size-12 rounded-full" />
	<div class="flex flex-col gap-2">
		<Skeleton class="h-4 w-48" />
		<Skeleton class="h-4 w-32" />
	</div>
</div>
