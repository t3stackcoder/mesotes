<!-- Panes side by side with a grip on the handle, and stacked with a plain handle. -->
<script lang="ts">
	import * as Resizable from '#lib/components/ui/resizable/index.ts';
</script>

<div class="h-32 rounded-lg border">
	<Resizable.PaneGroup direction="horizontal">
		<Resizable.Pane defaultSize={50}><div class="p-2">One</div></Resizable.Pane>
		<Resizable.Handle withHandle aria-label="Resize one and two" />
		<Resizable.Pane defaultSize={50}><div class="p-2">Two</div></Resizable.Pane>
	</Resizable.PaneGroup>
</div>
<div class="h-48 rounded-lg border">
	<Resizable.PaneGroup direction="vertical">
		<Resizable.Pane defaultSize={40}><div class="p-2">Three</div></Resizable.Pane>
		<Resizable.Handle aria-label="Resize three and four" />
		<Resizable.Pane defaultSize={60}><div class="p-2">Four</div></Resizable.Pane>
	</Resizable.PaneGroup>
</div>
