<!-- A table with a caption, a header, a body of rows and a footer. -->
<script lang="ts">
	import * as Table from '#lib/components/ui/table/index.ts';

	const rows = [
		{ item: 'Pencil', quantity: 4, price: 2 },
		{ item: 'Notebook', quantity: 1, price: 6 }
	];
	const total = rows.reduce((sum, { quantity, price }) => sum + quantity * price, 0);
</script>

<Table.Root>
	<Table.Caption>Items in the basket</Table.Caption>
	<Table.Header>
		<Table.Row>
			<Table.Head>Item</Table.Head>
			<Table.Head>Quantity</Table.Head>
			<Table.Head class="text-right">Price</Table.Head>
		</Table.Row>
	</Table.Header>
	<Table.Body>
		{#each rows as { item, quantity, price } (item)}
			<Table.Row>
				<Table.Cell>{item}</Table.Cell>
				<Table.Cell>{quantity}</Table.Cell>
				<Table.Cell class="text-right">${price}</Table.Cell>
			</Table.Row>
		{/each}
	</Table.Body>
	<Table.Footer>
		<Table.Row>
			<Table.Cell colspan={2}>Total</Table.Cell>
			<Table.Cell class="text-right">${total}</Table.Cell>
		</Table.Row>
	</Table.Footer>
</Table.Root>
