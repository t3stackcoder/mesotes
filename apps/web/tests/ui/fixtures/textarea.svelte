<!-- A textarea empty, with a placeholder, with text, invalid and disabled. -->
<script lang="ts">
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';

	let text = $state('Some words\nover two lines.');
</script>

<div class="flex flex-col gap-2">
	<Label for="textarea-empty">Empty</Label>
	<Textarea id="textarea-empty" />
</div>
<div class="flex flex-col gap-2">
	<Label for="textarea-placeholder">With a placeholder</Label>
	<Textarea id="textarea-placeholder" placeholder="Say something" />
</div>
<div class="flex flex-col gap-2">
	<Label for="textarea-text">With text</Label>
	<Textarea id="textarea-text" bind:value={text} />
</div>
<div class="flex flex-col gap-2">
	<Label for="textarea-invalid">Invalid</Label>
	<Textarea id="textarea-invalid" aria-invalid="true" />
</div>
<div class="flex flex-col gap-2">
	<Label for="textarea-disabled">Disabled</Label>
	<Textarea id="textarea-disabled" disabled value="Disabled" />
</div>
