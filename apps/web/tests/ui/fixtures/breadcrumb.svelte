<!-- A trail with links, an ellipsis, a custom separator and the current page. -->
<script lang="ts">
	import SlashIcon from '@lucide/svelte/icons/slash';
	import * as Breadcrumb from '#lib/components/ui/breadcrumb/index.ts';
</script>

<Breadcrumb.Root>
	<Breadcrumb.List>
		<Breadcrumb.Item><Breadcrumb.Link href="#breadcrumb-home">Home</Breadcrumb.Link></Breadcrumb.Item>
		<Breadcrumb.Separator />
		<Breadcrumb.Item><Breadcrumb.Ellipsis /></Breadcrumb.Item>
		<Breadcrumb.Separator><SlashIcon /></Breadcrumb.Separator>
		<Breadcrumb.Item><Breadcrumb.Link href="#breadcrumb-components">Components</Breadcrumb.Link></Breadcrumb.Item>
		<Breadcrumb.Separator />
		<Breadcrumb.Item><Breadcrumb.Page>Breadcrumb</Breadcrumb.Page></Breadcrumb.Item>
	</Breadcrumb.List>
</Breadcrumb.Root>
