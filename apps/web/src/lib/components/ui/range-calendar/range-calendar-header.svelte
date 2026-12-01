<script lang="ts">
	import { RangeCalendar as RangeCalendarPrimitive } from "bits-ui";
	import { cn } from "#lib/utils.ts";

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: RangeCalendarPrimitive.HeaderProps = $props();
</script>

<RangeCalendarPrimitive.Header
	bind:ref
	class={cn(
		"flex h-(--cell-size) w-full items-center justify-center gap-1.5 text-sm font-medium",
		className
	)}
	{...restProps}
>
	<!-- A div, not bits-ui's <header>: in a popover a header reads as the page's banner. -->
	{#snippet child({ props })}
		<div {...props}>{@render children?.()}</div>
	{/snippet}
</RangeCalendarPrimitive.Header>
