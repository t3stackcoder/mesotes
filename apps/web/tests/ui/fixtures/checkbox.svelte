<!-- A checkbox unchecked, checked, indeterminate, invalid and disabled. -->
<script lang="ts">
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';

	let unchecked = $state(false);
	let checked = $state(true);
	let indeterminate = $state(true);
</script>

<div class="flex items-center gap-3">
	<Checkbox id="checkbox-unchecked" bind:checked={unchecked} />
	<Label for="checkbox-unchecked">Unchecked</Label>
</div>
<div class="flex items-center gap-3">
	<Checkbox id="checkbox-checked" bind:checked />
	<Label for="checkbox-checked">Checked</Label>
</div>
<div class="flex items-center gap-3">
	<Checkbox id="checkbox-indeterminate" bind:indeterminate />
	<Label for="checkbox-indeterminate">Indeterminate</Label>
</div>
<div class="flex items-center gap-3">
	<Checkbox id="checkbox-invalid" aria-invalid="true" />
	<Label for="checkbox-invalid">Invalid</Label>
</div>
<div class="flex items-center gap-3">
	<Checkbox id="checkbox-disabled" disabled />
	<Label for="checkbox-disabled">Disabled</Label>
</div>
<div class="flex items-center gap-3">
	<Checkbox id="checkbox-disabled-checked" disabled checked />
	<Label for="checkbox-disabled-checked">Disabled and checked</Label>
</div>
