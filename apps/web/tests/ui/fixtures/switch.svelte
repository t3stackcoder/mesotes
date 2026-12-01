<!-- A switch at each size, on and off, invalid and disabled. -->
<script lang="ts">
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';

	const sizes = ['default', 'sm'] as const;
</script>

{#each sizes as size (size)}
	<div class="flex min-h-5 items-center gap-3">
		<Switch id="switch-{size}-off" {size} />
		<Label for="switch-{size}-off">{size} off</Label>
	</div>
	<div class="flex min-h-5 items-center gap-3">
		<Switch id="switch-{size}-on" {size} checked />
		<Label for="switch-{size}-on">{size} on</Label>
	</div>
{/each}
<div class="flex min-h-5 items-center gap-3">
	<Switch id="switch-invalid" aria-invalid="true" />
	<Label for="switch-invalid">Invalid</Label>
</div>
<div class="flex min-h-5 items-center gap-3">
	<Switch id="switch-disabled" disabled />
	<Label for="switch-disabled">Disabled</Label>
</div>
<div class="flex min-h-5 items-center gap-3">
	<Switch id="switch-disabled-on" disabled checked />
	<Label for="switch-disabled-on">Disabled and on</Label>
</div>
