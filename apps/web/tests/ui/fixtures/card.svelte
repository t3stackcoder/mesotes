<!-- A card at each size, with a header, a title, a description, an action, content and a footer. -->
<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';

	const sizes = ['default', 'sm'] as const;
</script>

{#each sizes as size (size)}
	<Card.Root {size} class="max-w-sm">
		<Card.Header>
			<Card.Title>A {size} card</Card.Title>
			<Card.Description>What the card is about.</Card.Description>
			<Card.Action><Button variant="outline" size="sm">Edit {size}</Button></Card.Action>
		</Card.Header>
		<Card.Content>The body of the card.</Card.Content>
		<Card.Footer><Button size="sm">Save {size}</Button></Card.Footer>
	</Card.Root>
{/each}
