<!-- Button groups in both orientations, with a separator and a text part. -->
<script lang="ts">
	import {
		ButtonGroup,
		ButtonGroupSeparator,
		ButtonGroupText,
		buttonGroupVariants,
		type ButtonGroupOrientation
	} from '#lib/components/ui/button-group/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';

	const orientations = Object.keys(buttonGroupVariants.variants.orientation) as ButtonGroupOrientation[];
</script>

{#each orientations as orientation (orientation)}
	<ButtonGroup {orientation} aria-label="The {orientation} group">
		<ButtonGroupText>Page {orientation}</ButtonGroupText>
		<Button variant="outline">First</Button>
		<Button variant="outline">Second</Button>
		<ButtonGroupSeparator />
		<Button variant="outline" disabled>Third</Button>
	</ButtonGroup>
{/each}
