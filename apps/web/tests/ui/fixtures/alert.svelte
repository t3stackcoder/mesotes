<!-- Every alert variant, with an icon, a title, a description and an action. -->
<script lang="ts">
	import InfoIcon from '@lucide/svelte/icons/info';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Alert from '#lib/components/ui/alert/index.ts';
	import { alertVariants, type AlertVariant } from '#lib/components/ui/alert/index.ts';

	const variants = Object.keys(alertVariants.variants.variant) as AlertVariant[];
</script>

{#each variants as variant (variant)}
	<Alert.Root {variant}>
		<InfoIcon />
		<Alert.Title>The {variant} alert</Alert.Title>
		<Alert.Description>Something you should know about.</Alert.Description>
		<Alert.Action><Button size="xs" variant="outline">Undo {variant}</Button></Alert.Action>
	</Alert.Root>
{/each}
