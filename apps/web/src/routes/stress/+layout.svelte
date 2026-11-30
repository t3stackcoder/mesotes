<!--
	The pages under /stress are not part of the site, and nothing links to them. Each one puts a
	question to a part of it, and the e2e tests ask it (e2e/forms.spec.ts).
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// A page's own parts are mounted before this is, so once it says so, every form on the page
	// is being sent in place. A test that means to press one waits for that.
	let hydrated = $state(false);
	onMount(() => {
		hydrated = true;
	});
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<div data-hydrated={hydrated ? '' : undefined}>
	{@render children()}
</div>
