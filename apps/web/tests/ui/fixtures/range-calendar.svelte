<!-- A range calendar with a range chosen, with each caption layout, with a day disabled, two months and one disabled. -->
<script lang="ts">
	import { CalendarDate } from '@internationalized/date';
	import { RangeCalendar } from '#lib/components/ui/range-calendar/index.ts';

	const layouts = ['label', 'dropdown', 'dropdown-months', 'dropdown-years'] as const;

	let value = $state({ start: new CalendarDate(2026, 6, 10), end: new CalendarDate(2026, 6, 18) });
	const placeholder = new CalendarDate(2026, 6, 1);
</script>

{#each layouts as captionLayout (captionLayout)}
	<RangeCalendar bind:value {placeholder} {captionLayout} aria-label="Range, {captionLayout}" />
{/each}
<RangeCalendar
	{placeholder}
	isDateDisabled={(date) => date.day % 7 === 0}
	disableDaysOutsideMonth
	aria-label="Range, with days disabled"
/>
<RangeCalendar {placeholder} numberOfMonths={2} aria-label="Range, two months" />
<RangeCalendar {placeholder} disabled aria-label="Range, disabled" />
