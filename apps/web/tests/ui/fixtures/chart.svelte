<!-- A bar chart of two series, named, with the same data as a table for a screen reader. -->
<script lang="ts">
	import { BarChart } from 'layerchart';
	import * as Chart from '#lib/components/ui/chart/index.ts';

	const data = [
		{ month: 'Jan', desktop: 186, mobile: 80 },
		{ month: 'Feb', desktop: 305, mobile: 200 },
		{ month: 'Mar', desktop: 237, mobile: 120 }
	];
	const config = {
		desktop: { label: 'Desktop', color: 'var(--chart-1)' },
		mobile: { label: 'Mobile', color: 'var(--chart-2)' }
	} satisfies Chart.ChartConfig;
	const series = Object.entries(config).map(([key, { label, color }]) => ({ key, label, color }));
</script>

<figure class="max-w-md">
	<Chart.Container {config} role="img" aria-labelledby="chart-caption" class="min-h-48 w-full">
		<BarChart {data} x="month" {series} seriesLayout="group" axis="x">
			{#snippet tooltip()}
				<Chart.Tooltip />
			{/snippet}
		</BarChart>
	</Chart.Container>
	<table class="sr-only">
		<caption>Visitors per month, by device</caption>
		<thead>
			<tr>
				<th scope="col">Month</th>
				<th scope="col">Desktop</th>
				<th scope="col">Mobile</th>
			</tr>
		</thead>
		<tbody>
			{#each data as row (row.month)}
				<tr><th scope="row">{row.month}</th><td>{row.desktop}</td><td>{row.mobile}</td></tr>
			{/each}
		</tbody>
	</table>
	<figcaption id="chart-caption" class="text-sm">Visitors per month, by device</figcaption>
</figure>
