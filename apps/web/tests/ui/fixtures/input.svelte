<!-- An input of each text type, with a placeholder, a file input, and one invalid and one disabled. -->
<script lang="ts">
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';

	const types = ['text', 'email', 'password', 'number', 'search', 'tel', 'url', 'date', 'time'] as const;
</script>

{#each types as type (type)}
	<div class="flex flex-col gap-2">
		<Label for="input-{type}">{type}</Label>
		<Input id="input-{type}" {type} />
	</div>
{/each}
<div class="flex flex-col gap-2">
	<Label for="input-placeholder">With a placeholder</Label>
	<Input id="input-placeholder" placeholder="you@example.com" />
</div>
<div class="flex flex-col gap-2">
	<Label for="input-file">file</Label>
	<Input id="input-file" type="file" />
</div>
<div class="flex flex-col gap-2">
	<Label for="input-invalid">Invalid</Label>
	<Input id="input-invalid" aria-invalid="true" />
</div>
<div class="flex flex-col gap-2">
	<Label for="input-disabled">Disabled</Label>
	<Input id="input-disabled" disabled value="Disabled" />
</div>
