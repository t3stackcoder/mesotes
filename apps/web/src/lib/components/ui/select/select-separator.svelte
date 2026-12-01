<script lang="ts">
	import { Separator } from "#lib/components/ui/separator/index.ts";
	import { cn } from "#lib/utils.ts";
	import type { Separator as SeparatorPrimitive } from "bits-ui";

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: SeparatorPrimitive.RootProps = $props();
</script>

<!-- Decorative: a listbox may hold only options and groups. -->
<Separator
	bind:ref
	decorative
	data-slot="select-separator"
	class={cn("bg-border -mx-1 my-1 h-px pointer-events-none", className)}
	{...restProps}
/>
