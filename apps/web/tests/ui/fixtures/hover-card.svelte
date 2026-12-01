<!-- A hover card on a link, closed. -->
<script lang="ts">
	import * as HoverCard from '#lib/components/ui/hover-card/index.ts';
	import { buttonVariants } from '#lib/components/ui/button/index.ts';
</script>

<HoverCard.Root>
	<HoverCard.Trigger href="#hover-card" class={buttonVariants({ variant: 'link' })}>Open hover card</HoverCard.Trigger>
	<HoverCard.Content aria-label="About Mesotes">
		<p class="text-sm">Mesotes, the mean between too much and too little.</p>
	</HoverCard.Content>
</HoverCard.Root>
