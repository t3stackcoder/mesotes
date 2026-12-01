<!-- Every badge variant as text, with an icon, and as a link. -->
<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import { Badge, badgeVariants, type BadgeVariant } from '#lib/components/ui/badge/index.ts';

	const variants = Object.keys(badgeVariants.variants.variant) as BadgeVariant[];
</script>

{#each variants as variant (variant)}
	<div class="flex flex-wrap items-center gap-2">
		<Badge {variant}>{variant}</Badge>
		<Badge {variant}><CheckIcon data-icon="inline-start" />{variant} icon</Badge>
		<Badge {variant} href="#badge-{variant}">{variant} link</Badge>
	</div>
{/each}
