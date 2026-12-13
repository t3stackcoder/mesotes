<script lang="ts">
	import type { Component } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import Detail from '#lib/scenes/Detail.svelte';
	import Detour from '#lib/scenes/Detour.svelte';
	import Lanes from '#lib/scenes/Lanes.svelte';
	import OneDoor from '#lib/scenes/OneDoor.svelte';
	import Open from '#lib/scenes/Open.svelte';
	import Reach from '#lib/scenes/Reach.svelte';
	import Ready from '#lib/scenes/Ready.svelte';
	import Remembered from '#lib/scenes/Remembered.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	// `hue` is the scene colour a section's picture is drawn in; see `data-hue`
	// in layout.css. Without one, it is drawn in the accent. `link` is the way on
	// from a section to a page that shows what it says, and a note under it.
	const benefits: {
		id: string;
		heading: string;
		body: string;
		Scene: Component;
		hue?: string;
		link?: { href: string; label: string; note: string };
	}[] = [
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
			body: "Hard jobs get a lane of their own and take their turn in it. One visitor's big request never slows another's small one.",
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
		},
		// What the 3D helpers in packages/webgpu are for. The wheel that was built with them is a
		// link and nothing more: the engine is fetched by the wheel's own page, so this one stays
		// as light as it was.
		{
			id: 'detail',
			heading: 'Detail down to the last bolt.',
			body: "When a product has to be seen from every side, Mesotes draws it on the visitor's own graphics card. Every part is built in the browser, down to the marks stamped on a bolt head, with no model files to download. Each machine gets the most detail it can draw in time for every frame, so a fast one shows more and a slow one still moves smoothly.",
			Scene: Detail,
			link: {
				href: '/wheel',
				label: 'See a race wheel in 360°',
				note: 'Drawn with Babylon.js on WebGPU, so it needs a browser that has WebGPU.'
			}
		}
	];

	// Where the stack found an answer, in the page's own words: `compute` is the
	// Rust service, `cache` is Redis and `database` is Postgres.
	const sources = {
		compute: 'to work it out fresh',
		cache: 'to answer from fast memory',
		database: 'to answer from permanent memory'
	};

	// The proof under the hero: this page load's real figures, read from the
	// browser's own timings. A figure the browser can't supply is left out,
	// never guessed.
	let answered = $state<number>();
	let painted = $state<number>();
	let weight = $state<number>();

	$effect(() => {
		// Read together, so the figures appear together: one arriving later would
		// push the others aside. They wait for the first paint, and for the page
		// to finish loading, when the sizes of its files are complete.
		const measure = () => {
			const [paint] = performance.getEntriesByName('first-contentful-paint');
			if (!paint || document.readyState !== 'complete') return;
			paints.disconnect();

			const [navigation] = performance.getEntriesByType(
				'navigation'
			) as PerformanceNavigationTiming[];
			if (navigation?.responseStart) answered = navigation.responseStart - navigation.requestStart;
			painted = paint.startTime;
			// Compressed sizes of the document and every file it loaded.
			const files = [
				...performance.getEntriesByType('navigation'),
				...performance.getEntriesByType('resource')
			] as PerformanceResourceTiming[];
			const bytes = files.reduce((total, file) => total + file.encodedBodySize, 0);
			if (bytes > 0) weight = bytes;
		};
		const paints = new PerformanceObserver(measure);
		paints.observe({ type: 'paint', buffered: true });
		window.addEventListener('load', measure, { once: true });

		return () => {
			paints.disconnect();
			window.removeEventListener('load', measure);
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
	<section
		class="side-by-side grid min-h-[calc(100svh-4.25rem)] items-center gap-12 py-16 lg:grid-cols-2"
	>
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

	{#each benefits as { id, heading, body, Scene, hue, link }, index (id)}
		<section
			{id}
			class="side-by-side grid items-center gap-12 py-24 lg:grid-cols-2 lg:gap-x-20 lg:py-32"
		>
			<div class={['rise', index % 2 === 1 && 'lg:order-2']}>
				<h2 class="font-display text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
					{heading}
				</h2>
				<p class="mt-6 max-w-prose text-lg text-ink-muted">{body}</p>
				{#if link}
					<!-- The transparent border shows as the button outline in forced-colors mode. -->
					<a
						href={link.href}
						class="mt-10 inline-flex h-11 items-center rounded-md border border-transparent bg-accent px-5 font-medium text-on-accent hover:bg-accent-strong"
					>
						{link.label}
					</a>
					<p class="mt-3 text-sm text-ink-muted">{link.note}</p>
				{/if}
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

	<!--
		The stack itself, live: the form asks the API, and the answer says where it
		came from and how long the stack took. Without JavaScript the form posts
		and the page comes back at this section.
	-->
	<section id="try" class="py-24 lg:py-32">
		<div class="rise mx-auto max-w-2xl">
			<h2 class="font-display text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
				Ask it something hard.
			</h2>
			<p class="mt-6 max-w-prose text-lg text-ink-muted">
				Give Mesotes a whole number, and it finds the prime numbers that multiply to make it. The
				first time, it has to work the answer out. Ask again, and it answers from memory.
			</p>

			<form
				method="POST"
				action="#try"
				class="mt-10"
				use:enhance={() => {
					// SvelteKit moves the focus to the top of the page after an action,
					// as a new page would. This answer arrives in place, so the focus
					// goes back to where it was.
					const focused = document.activeElement;
					return async ({ update }) => {
						await update({ reset: false, invalidateAll: false });
						if (focused instanceof HTMLElement) focused.focus();
					};
				}}
			>
				<label for="n" class="block font-medium">Number</label>
				<p id="n-hint" class="mt-1 text-sm text-ink-muted">
					A whole number from 2 to 9007199254740991.
				</p>
				<div class="mt-3 flex flex-wrap gap-3">
					<!--
						`defaultValue`, not `value`: the server fills in the number that was
						asked, and the page leaves alone whatever the visitor has typed,
						including anything typed before its scripts arrived.
					-->
					<input
						id="n"
						name="n"
						required
						inputmode="numeric"
						autocomplete="off"
						defaultValue={form?.n ?? ''}
						aria-describedby={form?.error ? 'n-hint n-error' : 'n-hint'}
						aria-invalid={form?.error ? true : undefined}
						class="h-11 min-w-0 flex-1 rounded-md border border-border bg-surface px-3 tabular-nums"
					/>
					<!-- The transparent border shows as the button outline in forced-colors mode. -->
					<button
						class="h-11 rounded-md border border-transparent bg-accent px-5 font-medium text-on-accent hover:bg-accent-strong"
					>
						Find its factors
					</button>
				</div>
			</form>

			<!-- The height is reserved, so the closing section doesn't move when an answer arrives. -->
			<div role="status" class="mt-8 min-h-36">
				{#if form?.error}
					<p id="n-error" class="font-medium">{form.error}</p>
				{:else if form?.factors}
					<p class="text-sm text-ink-muted">The prime factors of {form.n}</p>
					<p class="font-display text-2xl font-semibold tabular-nums">
						{form.factors.join(' × ')}
					</p>
					<p class="mt-4 text-sm text-ink-muted">
						<strong class="block font-display text-2xl font-semibold text-ink tabular-nums">
							{milliseconds(form.took)}
						</strong>
						{sources[form.source]}
					</p>
				{/if}
			</div>
		</div>
	</section>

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
	/*
	 * A browser paints what it has, and a page can stall partway through
	 * arriving. These sections centre their two columns on each other, so one
	 * drawn half-built would move when the rest of it came. Each stays hidden
	 * until the section after it has begun to arrive, and so appears whole.
	 * Not `:last-child`, which browsers don't match while a page is arriving.
	 */
	.side-by-side:not(:has(+ section)) {
		visibility: hidden;
	}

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
