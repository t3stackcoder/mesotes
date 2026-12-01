<!-- Every status of a line, and a collapsible trace collapsed and expanded. -->
<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import LoaderIcon from '@lucide/svelte/icons/loader-circle';
	import {
		Trace,
		TraceCollapsible,
		TraceCollapsibleContent,
		TraceCollapsibleTrigger,
		TraceDescription,
		TraceIcon,
		TraceLine,
		TraceTitle,
		type TraceLineStatus
	} from '#lib/components/ui/trace/index.ts';

	const statuses: (TraceLineStatus | undefined)[] = [undefined, 'running', 'error', 'pending'];
</script>

<Trace>
	{#each statuses as status (status)}
		<TraceLine {status}>
			<TraceIcon>
				{#if status === 'running'}<LoaderIcon />{:else}<CheckIcon />{/if}
			</TraceIcon>
			<TraceTitle>A {status ?? 'finished'} step</TraceTitle>
			<TraceDescription>2s</TraceDescription>
		</TraceLine>
	{/each}
</Trace>

{#each [false, true] as open (open)}
	<TraceCollapsible {open}>
		<TraceCollapsibleTrigger>
			<TraceLine>
				<TraceTitle>{open ? 'Expanded' : 'Collapsed'} trace</TraceTitle>
				<TraceDescription>2 steps</TraceDescription>
			</TraceLine>
		</TraceCollapsibleTrigger>
		<TraceCollapsibleContent>
			<Trace>
				<TraceLine><TraceTitle>First step</TraceTitle></TraceLine>
				<TraceLine status="error"><TraceTitle>Second step failed</TraceTitle></TraceLine>
			</Trace>
		</TraceCollapsibleContent>
	</TraceCollapsible>
{/each}
