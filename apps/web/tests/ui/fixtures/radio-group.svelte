<!-- A radio group with one item chosen, a horizontal one, an invalid one and a disabled one. -->
<script lang="ts">
	import { Label } from '#lib/components/ui/label/index.ts';
	import { RadioGroup, RadioGroupItem } from '#lib/components/ui/radio-group/index.ts';

	let plan = $state('team');
	const plans = ['solo', 'team', 'company'];
</script>

<RadioGroup bind:value={plan} aria-label="Plan">
	{#each plans as value (value)}
		<div class="flex items-center gap-3">
			<RadioGroupItem {value} id="radio-group-plan-{value}" />
			<Label for="radio-group-plan-{value}">{value}</Label>
		</div>
	{/each}
</RadioGroup>
<RadioGroup orientation="horizontal" class="flex" aria-label="Horizontal">
	{#each plans as value (value)}
		<div class="flex items-center gap-3">
			<RadioGroupItem {value} id="radio-group-horizontal-{value}" />
			<Label for="radio-group-horizontal-{value}">{value}</Label>
		</div>
	{/each}
</RadioGroup>
<RadioGroup aria-label="Invalid" aria-invalid="true">
	<div class="flex items-center gap-3">
		<RadioGroupItem value="a" id="radio-group-invalid-a" aria-invalid="true" />
		<Label for="radio-group-invalid-a">Invalid a</Label>
	</div>
	<div class="flex items-center gap-3">
		<RadioGroupItem value="b" id="radio-group-invalid-b" aria-invalid="true" />
		<Label for="radio-group-invalid-b">Invalid b</Label>
	</div>
</RadioGroup>
<RadioGroup disabled value="a" aria-label="Disabled">
	<div class="flex items-center gap-3">
		<RadioGroupItem value="a" id="radio-group-disabled-a" />
		<Label for="radio-group-disabled-a">Disabled a</Label>
	</div>
	<div class="flex items-center gap-3">
		<RadioGroupItem value="b" id="radio-group-disabled-b" />
		<Label for="radio-group-disabled-b">Disabled b</Label>
	</div>
</RadioGroup>
