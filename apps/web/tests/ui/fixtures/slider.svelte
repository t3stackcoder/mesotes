<!-- A slider with one thumb, a range of two, a stepped one, a vertical one and a disabled one. -->
<script lang="ts">
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Slider } from '#lib/components/ui/slider/index.ts';

	let single = $state(40);
	let range = $state([20, 70]);
	let stepped = $state(50);
	let vertical = $state(50);
</script>

<Label id="slider-single-label">Volume</Label>
<Slider type="single" bind:value={single} aria-labelledby="slider-single-label" />
<Label id="slider-range-label">Price</Label>
<Slider type="multiple" bind:value={range} aria-labelledby="slider-range-label" />
<Label id="slider-stepped-label">Stepped</Label>
<Slider type="single" bind:value={stepped} step={10} aria-labelledby="slider-stepped-label" />
<Label id="slider-vertical-label">Vertical</Label>
<Slider type="single" orientation="vertical" bind:value={vertical} aria-labelledby="slider-vertical-label" />
<Label id="slider-disabled-label">Disabled</Label>
<Slider type="single" value={30} disabled aria-labelledby="slider-disabled-label" />
