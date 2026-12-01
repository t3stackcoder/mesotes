<script lang="ts">
	import * as ResizablePrimitive from "paneforge";
	import { cn, type WithoutChildrenOrChild } from "#lib/utils.ts";

	let {
		ref = $bindable(null),
		class: className,
		withHandle = false,
		...restProps
	}: WithoutChildrenOrChild<ResizablePrimitive.PaneResizerProps> & {
		withHandle?: boolean;
	} = $props();
</script>

<ResizablePrimitive.PaneResizer
	bind:ref
	data-slot="resizable-handle"
	class={cn(
		"relative z-10 flex w-px items-center justify-center bg-border target-size focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden data-[direction=vertical]:h-px data-[direction=vertical]:w-full [&[data-direction=vertical]>div]:rotate-90",
		className
	)}
	{...restProps}
>
	{#if withHandle}
		<div class="bg-border h-6 w-1 rounded-lg z-10 flex shrink-0"></div>
	{/if}
</ResizablePrimitive.PaneResizer>
