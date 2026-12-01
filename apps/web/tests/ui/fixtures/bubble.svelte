<!-- Every variant from either side, as text, a button and a link, and reactions in each place. -->
<script lang="ts">
	import {
		Bubble,
		BubbleContent,
		BubbleGroup,
		BubbleReactions,
		bubbleReactionsVariants,
		bubbleVariants,
		type BubbleReactionsAlign,
		type BubbleReactionsSide,
		type BubbleVariant
	} from '#lib/components/ui/bubble/index.ts';

	const variants = Object.keys(bubbleVariants.variants.variant) as NonNullable<BubbleVariant>[];
	const sides = Object.keys(bubbleReactionsVariants.variants.side) as NonNullable<BubbleReactionsSide>[];
	const aligns = Object.keys(bubbleReactionsVariants.variants.align) as NonNullable<BubbleReactionsAlign>[];
</script>

{#each variants as variant (variant)}
	<BubbleGroup>
		<Bubble {variant}>
			<BubbleContent>A {variant} bubble from the start.</BubbleContent>
		</Bubble>
		<Bubble {variant} align="end">
			<BubbleContent>A {variant} bubble from the end.</BubbleContent>
		</Bubble>
		<Bubble {variant}>
			<BubbleContent>
				{#snippet child({ props })}
					<button {...props} type="button">A {variant} button bubble</button>
				{/snippet}
			</BubbleContent>
		</Bubble>
		<Bubble {variant}>
			<BubbleContent>
				{#snippet child({ props })}
					<a {...props} href="#bubble-{variant}">A {variant} link bubble</a>
				{/snippet}
			</BubbleContent>
		</Bubble>
	</BubbleGroup>
{/each}

<BubbleGroup class="gap-8">
	{#each sides as side (side)}
		{#each aligns as align (align)}
			<Bubble variant="muted" class="my-2">
				<BubbleContent>Reactions {side} {align}</BubbleContent>
				<BubbleReactions {side} {align}><span role="img" aria-label="Thumbs up">👍</span> 2</BubbleReactions>
			</Bubble>
		{/each}
	{/each}
	<Bubble variant="muted" class="mb-2">
		<BubbleContent>Reactions as a button</BubbleContent>
		<BubbleReactions>
			<button type="button" class="min-h-11 min-w-11 rounded-full px-2">
				<span role="img" aria-label="Heart, 1">❤️</span> 1
			</button>
		</BubbleReactions>
	</Bubble>
</BubbleGroup>
