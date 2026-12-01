<!-- Progress at nothing, part of the way and complete. -->
<script lang="ts">
	import * as Progress from '#lib/components/ui/progress/index.ts';

	const values = [0, 40, 100];
</script>

{#each values as value (value)}
	<Progress.Root {value} aria-label="Upload, {value} percent" />
{/each}
