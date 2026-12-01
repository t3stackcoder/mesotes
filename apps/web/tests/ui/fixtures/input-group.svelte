<!-- An input group with an addon at every alignment, with text, an icon and a button, a textarea one, invalid and disabled. -->
<script lang="ts">
	import SearchIcon from '@lucide/svelte/icons/search';
	import {
		InputGroup,
		InputGroupAddon,
		InputGroupButton,
		InputGroupInput,
		InputGroupText,
		InputGroupTextarea
	} from '#lib/components/ui/input-group/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
</script>

<div class="flex flex-col gap-2">
	<Label for="input-group-start">Inline start</Label>
	<InputGroup>
		<InputGroupAddon><SearchIcon /></InputGroupAddon>
		<InputGroupInput id="input-group-start" placeholder="Search" />
	</InputGroup>
</div>
<div class="flex flex-col gap-2">
	<Label for="input-group-end">Inline end</Label>
	<InputGroup>
		<InputGroupInput id="input-group-end" />
		<InputGroupAddon align="inline-end"><InputGroupText>.com</InputGroupText></InputGroupAddon>
	</InputGroup>
</div>
<div class="flex flex-col gap-2">
	<Label for="input-group-button">Button</Label>
	<InputGroup>
		<InputGroupInput id="input-group-button" />
		<InputGroupAddon align="inline-end"><InputGroupButton>Copy</InputGroupButton></InputGroupAddon>
	</InputGroup>
</div>
<div class="flex flex-col gap-2">
	<Label for="input-group-block-start">Block start</Label>
	<InputGroup>
		<InputGroupAddon align="block-start"><InputGroupText>Address</InputGroupText></InputGroupAddon>
		<InputGroupInput id="input-group-block-start" />
	</InputGroup>
</div>
<div class="flex flex-col gap-2">
	<Label for="input-group-block-end">Block end</Label>
	<InputGroup>
		<InputGroupTextarea id="input-group-block-end" />
		<InputGroupAddon align="block-end"><InputGroupText>0 characters</InputGroupText></InputGroupAddon>
	</InputGroup>
</div>
<div class="flex flex-col gap-2">
	<Label for="input-group-invalid">Invalid</Label>
	<InputGroup>
		<InputGroupAddon><InputGroupText>$</InputGroupText></InputGroupAddon>
		<InputGroupInput id="input-group-invalid" aria-invalid="true" />
	</InputGroup>
</div>
<div class="flex flex-col gap-2">
	<Label for="input-group-disabled">Disabled</Label>
	<InputGroup>
		<InputGroupAddon><InputGroupText>$</InputGroupText></InputGroupAddon>
		<InputGroupInput id="input-group-disabled" disabled />
	</InputGroup>
</div>
