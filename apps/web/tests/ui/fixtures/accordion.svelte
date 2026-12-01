<!-- An accordion with the first item open, one closed, and one disabled. -->
<script lang="ts">
	import * as Accordion from '#lib/components/ui/accordion/index.ts';
</script>

<Accordion.Root type="single" value="accordion-shipping">
	<Accordion.Item value="accordion-shipping">
		<Accordion.Trigger>Shipping</Accordion.Trigger>
		<Accordion.Content>Orders leave the warehouse within two working days.</Accordion.Content>
	</Accordion.Item>
	<Accordion.Item value="accordion-returns">
		<Accordion.Trigger>Returns</Accordion.Trigger>
		<Accordion.Content>Send an item back within thirty days for a refund.</Accordion.Content>
	</Accordion.Item>
	<Accordion.Item value="accordion-gifts" disabled>
		<Accordion.Trigger>Gift cards (unavailable)</Accordion.Trigger>
		<Accordion.Content>Gift cards are not sold yet.</Accordion.Content>
	</Accordion.Item>
</Accordion.Root>
