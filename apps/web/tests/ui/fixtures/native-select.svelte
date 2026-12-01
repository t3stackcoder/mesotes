<!-- A native select of each size, with groups, invalid and disabled. -->
<script lang="ts">
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from '#lib/components/ui/native-select/index.ts';

	const sizes = ['default', 'sm'] as const;
</script>

{#snippet options()}
	<NativeSelectOption value="">Pick a fruit</NativeSelectOption>
	<NativeSelectOptGroup label="Orchard">
		<NativeSelectOption value="apple">Apple</NativeSelectOption>
		<NativeSelectOption value="pear">Pear</NativeSelectOption>
	</NativeSelectOptGroup>
	<NativeSelectOptGroup label="Vine">
		<NativeSelectOption value="grape">Grape</NativeSelectOption>
		<NativeSelectOption value="kiwi" disabled>Kiwi</NativeSelectOption>
	</NativeSelectOptGroup>
{/snippet}

{#each sizes as size (size)}
	<div class="flex flex-col gap-2">
		<Label for="native-select-{size}">{size}</Label>
		<NativeSelect id="native-select-{size}" {size}>{@render options()}</NativeSelect>
	</div>
{/each}
<div class="flex flex-col gap-2">
	<Label for="native-select-invalid">Invalid</Label>
	<NativeSelect id="native-select-invalid" aria-invalid="true">{@render options()}</NativeSelect>
</div>
<div class="flex flex-col gap-2">
	<Label for="native-select-disabled">Disabled</Label>
	<NativeSelect id="native-select-disabled" disabled>{@render options()}</NativeSelect>
</div>
