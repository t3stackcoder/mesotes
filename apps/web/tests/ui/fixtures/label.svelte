<!-- A label for an input, one for a disabled input, and one wrapping its control. -->
<script lang="ts">
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
</script>

<div class="flex flex-col gap-2">
	<Label for="label-name">Name</Label>
	<Input id="label-name" />
</div>
<div class="flex flex-col gap-2">
	<Label for="label-disabled">Disabled</Label>
	<Input id="label-disabled" disabled />
</div>
<Label>
	Wrapped
	<Input />
</Label>
