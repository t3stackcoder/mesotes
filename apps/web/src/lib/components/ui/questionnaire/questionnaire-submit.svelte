<script lang="ts">
	import { Questionnaire as QuestionnairePrimitive } from "@shadcn-svelte/primitives/questionnaire";
	import {
		buttonVariants,
		type ButtonSize,
		type ButtonVariant,
	} from "#lib/components/ui/button/index.ts";
	import { cn } from "#lib/utils.ts";

	let {
		ref = $bindable(null),
		class: className,
		size = "default",
		variant = "default",
		...restProps
	}: QuestionnairePrimitive.SubmitProps & {
		size?: ButtonSize;
		variant?: ButtonVariant;
	} = $props();
</script>

<QuestionnairePrimitive.Submit
	bind:ref
	data-slot="questionnaire-submit"
	data-size={size}
	data-variant={variant}
	class={cn(
		buttonVariants({ size, variant }),
		"col-start-3 row-start-1 min-h-11 justify-self-end sm:min-h-0",
		className
	)}
	{...restProps}
/>
