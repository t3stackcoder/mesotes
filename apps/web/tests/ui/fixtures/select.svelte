<!-- A select of each size with a fruit chosen, one with a placeholder, an invalid one and a disabled one. -->
<script lang="ts">
	import { Label } from '#lib/components/ui/label/index.ts';
	import {
		Select,
		SelectContent,
		SelectGroup,
		SelectItem,
		SelectLabel,
		SelectSeparator,
		SelectTrigger,
		SelectValue
	} from '#lib/components/ui/select/index.ts';

	const fruits = [
		{ value: 'apple', label: 'Apple' },
		{ value: 'pear', label: 'Pear' },
		{ value: 'kiwi', label: 'Kiwi' }
	];
	const sizes = ['default', 'sm'] as const;

	let fruit = $state('pear');
</script>

{#snippet content()}
	<SelectContent>
		<SelectGroup>
			<SelectLabel>Fruits</SelectLabel>
			{#each fruits as { value, label } (value)}
				<SelectItem {value} {label} />
			{/each}
		</SelectGroup>
		<SelectSeparator />
		<SelectItem value="durian" label="Durian" disabled />
	</SelectContent>
{/snippet}

<div class="flex flex-col gap-2">
	<Label for="select-fruit">Fruit</Label>
	<Select type="single" bind:value={fruit} items={fruits}>
		<SelectTrigger id="select-fruit"><SelectValue placeholder="Pick a fruit" /></SelectTrigger>
		{@render content()}
	</Select>
</div>
{#each sizes as size (size)}
	<div class="flex flex-col gap-2">
		<Label for="select-placeholder-{size}">Placeholder, {size}</Label>
		<Select type="single" items={fruits}>
			<SelectTrigger id="select-placeholder-{size}" {size}><SelectValue placeholder="Pick a fruit" /></SelectTrigger>
			{@render content()}
		</Select>
	</div>
{/each}
<div class="flex flex-col gap-2">
	<Label for="select-invalid">Invalid fruit</Label>
	<Select type="single" items={fruits}>
		<SelectTrigger id="select-invalid" aria-invalid="true"><SelectValue placeholder="Pick a fruit" /></SelectTrigger>
		{@render content()}
	</Select>
</div>
<div class="flex flex-col gap-2">
	<Label for="select-disabled">Disabled fruit</Label>
	<Select type="single" items={fruits} disabled>
		<SelectTrigger id="select-disabled"><SelectValue placeholder="Pick a fruit" /></SelectTrigger>
		{@render content()}
	</Select>
</div>
