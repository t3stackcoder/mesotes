<!-- Pagination at the first, a middle and the last page, with ellipses, and one with few pages. -->
<script lang="ts">
	import * as Pagination from '#lib/components/ui/pagination/index.ts';

	const cases = [
		{ label: 'first', page: 1, count: 100 },
		{ label: 'middle', page: 5, count: 100 },
		{ label: 'last', page: 10, count: 100 },
		{ label: 'few', page: 1, count: 30 }
	];
</script>

{#each cases as { label, page, count } (label)}
	<Pagination.Root {count} perPage={10} {page} aria-label="Pagination, {label} page">
		{#snippet children({ pages, currentPage })}
			<Pagination.Content>
				<Pagination.Item><Pagination.Previous /></Pagination.Item>
				{#each pages as item (item.key)}
					<Pagination.Item>
						{#if item.type === 'ellipsis'}
							<Pagination.Ellipsis />
						{:else}
							<Pagination.Link page={item} isActive={currentPage === item.value}>{item.value}</Pagination.Link>
						{/if}
					</Pagination.Item>
				{/each}
				<Pagination.Item><Pagination.Next /></Pagination.Item>
			</Pagination.Content>
		{/snippet}
	</Pagination.Root>
{/each}
