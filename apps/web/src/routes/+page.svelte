<script lang="ts">
	import type { Component } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import Detour from '#lib/scenes/Detour.svelte';
	import Lanes from '#lib/scenes/Lanes.svelte';
	import OneDoor from '#lib/scenes/OneDoor.svelte';
	import Open from '#lib/scenes/Open.svelte';
	import Reach from '#lib/scenes/Reach.svelte';
	import Ready from '#lib/scenes/Ready.svelte';
	import Remembered from '#lib/scenes/Remembered.svelte';

	// `hue` is the scene colour a section's picture is drawn in; see `data-hue`
	// in layout.css. Without one, it is drawn in the accent.
	const benefits: { id: string; heading: string; body: string; Scene: Component; hue?: string }[] = [
		{
			id: 'speed',
			heading: 'Pages arrive ready.',
			body: 'Each page is finished before it leaves the server. Your visitors see content at once, not a loading spinner, even on an old phone or a weak signal.',
			Scene: Ready
		},
		{
			id: 'memory',
			heading: 'Ask once. Instant from then on.',
			body: 'The first time anyone asks a hard question, Mesotes works out the answer and keeps it. Everyone after that gets it from memory, so the questions asked most are answered fastest.',
			Scene: Remembered,
			hue: 'emerald'
		},
		{
			id: 'load',
			heading: 'Heavy work never holds up the line.',
			body: "Hard jobs run in a lane of their own at full speed. One visitor's big request never slows another's small one.",
			Scene: Lanes,
			hue: 'violet'
		},
		{
			id: 'resilience',
			heading: 'Still answering on a bad day.',
			body: 'If the fast memory fails, answers take a little longer. They still arrive, and they are still right. Your visitors see a slower moment, not an error page.',
			Scene: Detour,
			hue: 'rose'
		},
		{
			id: 'everyone',
			heading: 'Fast for everyone who shows up.',
			body: 'Built to the highest level of the Web Content Accessibility Guidelines (WCAG 2.2, level AAA). It reads clearly in light and dark, works by keyboard and screen reader, and keeps still for people who ask for less motion.',
			Scene: Open,
			hue: 'teal'
		},
		{
			id: 'safety',
			heading: 'One door in.',
			body: 'Only the front door faces the internet. Your data and everything that works on it stay behind it, out of reach.',
			Scene: OneDoor,
			hue: 'fuchsia'
		}
	];

	// The proof under the hero: this page load's real figures, read from the
	// browser's own timings. A figure the browser can't supply is left out,
	// never guessed.
	let answered = $state<number>();
	let painted = $state<number>();
	let weight = $state<number>();

	$effect(() => {
		const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
		if (navigation?.responseStart) answered = navigation.responseStart - navigation.requestStart;

		const paints = new PerformanceObserver((list) => {
			const [paint] = list.getEntriesByName('first-contentful-paint');
			if (paint) painted = paint.startTime;
		});
		paints.observe({ type: 'paint', buffered: true });

		// Compressed sizes of the document and every file it loaded, which are
		// only complete once the page has finished loading.
		const weigh = () => {
			const files = [
				...performance.getEntriesByType('navigation'),
				...performance.getEntriesByType('resource')
			] as PerformanceResourceTiming[];
			const bytes = files.reduce((total, file) => total + file.encodedBodySize, 0);
			if (bytes > 0) weight = bytes;
		};
		if (document.readyState === 'complete') weigh();
		else window.addEventListener('load', weigh, { once: true });

		return () => {
			paints.disconnect();
			window.removeEventListener('load', weigh);
		};
	});

	const milliseconds = (duration: number) =>
		duration < 1 ? 'Under 1 ms' : `${Math.round(duration)} ms`;

	// Marks a scene that is out of view, and layout.css pauses it.
	const pauseOffscreen: Attachment<HTMLElement> = (scene) => {
		const observer = new IntersectionObserver(([entry]) => {
			scene.toggleAttribute('data-offscreen', !entry.isIntersecting);
		});
		observer.observe(scene);
		return () => observer.disconnect();
	};
</script>

<svelte:head>
	<title>Mesotes · Fast for every visitor. Every time.</title>
	<meta
		name="description"
		content="Mesotes is a web stack for products that feel instant: on the first visit, on the thousandth, on a busy day and on a bad one."
	/>
</svelte:head>

<div class="mx-auto max-w-7xl px-6">
	<!--
		The hero fills the first screen below the header, which is 4.25rem tall.
		Its text does not animate in: it is there on the first frame.
	-->
	<section class="grid min-h-[calc(100svh-4.25rem)] items-center gap-12 py-16 lg:grid-cols-2">
		<div>
			<p class="font-medium tracking-wide text-accent">The Mesotes stack</p>
			<h1
				class="mt-5 font-display text-5xl font-semibold tracking-tight text-balance sm:text-6xl xl:text-7xl"
			>
				Fast for every visitor. Every time.
			</h1>
			<p class="mt-6 max-w-prose text-lg text-ink-muted">
				Mesotes is a web stack for products that feel instant: on the first visit, on the
				thousandth, on a busy day and on a bad one.
			</p>
			<!-- The transparent border shows as the button outline in forced-colors mode. -->
			<a
				href="#speed"
				class="mt-10 inline-flex h-11 items-center rounded-md border border-transparent bg-accent px-5 font-medium text-on-accent hover:bg-accent-strong"
			>
				See what makes it fast
			</a>

			<!-- The height is reserved, so nothing moves when the figures arrive. -->
			<div class="mt-12 min-h-20">
				{#if answered !== undefined || painted !== undefined || weight !== undefined}
					<div class="proof">
						<p class="text-sm text-ink-muted">This page, measured by your browser just now</p>
						<ul class="mt-2 flex gap-8 text-sm text-ink-muted">
							{#if answered !== undefined}
								<li>
									<strong class="block font-display text-2xl font-semibold text-ink tabular-nums">
										{milliseconds(answered)}
									</strong>
									to answer
								</li>
							{/if}
							{#if painted !== undefined}
								<li>
									<strong class="block font-display text-2xl font-semibold text-ink tabular-nums">
										{milliseconds(painted)}
									</strong>
									to appear
								</li>
							{/if}
							{#if weight !== undefined}
								<li>
									<strong class="block font-display text-2xl font-semibold text-ink tabular-nums">
										{Math.round(weight / 1024)} KB
									</strong>
									in total
								</li>
							{/if}
						</ul>
					</div>
				{/if}
			</div>
		</div>

		<div data-scene aria-hidden="true" {@attach pauseOffscreen} class="mx-auto w-full max-w-lg">
			<Reach />
		</div>
	</section>

	{#each benefits as { id, heading, body, Scene, hue }, index (id)}
		<section {id} class="grid items-center gap-12 py-24 lg:grid-cols-2 lg:gap-x-20 lg:py-32">
			<div class={['rise', index % 2 === 1 && 'lg:order-2']}>
				<h2 class="font-display text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
					{heading}
				</h2>
				<p class="mt-6 max-w-prose text-lg text-ink-muted">{body}</p>
			</div>
			<div
				data-scene
				data-hue={hue}
				aria-hidden="true"
				{@attach pauseOffscreen}
				class="enter mx-auto w-full max-w-lg"
			>
				<Scene />
			</div>
		</section>
	{/each}

	<section class="py-32 text-center lg:py-48">
		<h2 class="rise font-display text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
			Nothing extra. Nothing missing.
		</h2>
		<p class="rise mx-auto mt-6 max-w-prose text-lg text-ink-muted">
			That is why it is fast. Everything your product needs is here, and nothing is in the way.
		</p>
	</section>
</div>

<style>
	@media (prefers-reduced-motion: no-preference) {
		.proof {
			animation: appear 0.4s ease-out;
		}

		/*
		 * Entrances follow the scroll position, so no script runs while scrolling.
		 * Text rises but never fades: it can't come to rest at low contrast.
		 * Browsers without scroll timelines show the page still and complete.
		 */
		@supports (animation-timeline: view()) {
			.rise {
				animation: rise linear both;
				animation-timeline: view();
				animation-range: entry 0% cover 30%;
			}

			.enter {
				animation: enter linear both;
				animation-timeline: view();
				animation-range: entry 0% cover 35%;
			}
		}
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}

	@keyframes rise {
		from {
			transform: translateY(3rem);
		}
	}

	@keyframes enter {
		from {
			transform: scale(0.88);
			opacity: 0;
		}
	}
</style>
