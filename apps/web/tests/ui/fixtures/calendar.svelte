<!-- A calendar with a day chosen, with each caption layout, with a day disabled, two months and one without days outside the month. -->
<script lang="ts">
	import { CalendarDate, type DateValue } from '@internationalized/date';
	import { Calendar } from '#lib/components/ui/calendar/index.ts';

	const layouts = ['label', 'dropdown', 'dropdown-months', 'dropdown-years'] as const;

	let value = $state<DateValue>(new CalendarDate(2026, 6, 15));
	const placeholder = new CalendarDate(2026, 6, 1);
</script>

{#each layouts as captionLayout (captionLayout)}
	<Calendar type="single" bind:value {placeholder} {captionLayout} aria-label="Date, {captionLayout}" />
{/each}
<Calendar
	type="single"
	{placeholder}
	isDateDisabled={(date) => date.day % 7 === 0}
	disableDaysOutsideMonth
	aria-label="Date, with days disabled"
/>
<Calendar type="single" {placeholder} numberOfMonths={2} aria-label="Date, two months" />
<Calendar type="single" {placeholder} disabled aria-label="Date, disabled" />
