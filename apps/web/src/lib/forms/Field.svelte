<!--
	One field of a form that saves: its label, the input, and the line under it where the server's
	message for it is shown. It is the markup src/lib/forms/save-form.svelte.ts leaves to the page,
	written once.

	The message's line is always there and one line tall, so a message arriving moves nothing.
	A message too long for one line wraps, and then does move what is under it: cut short it
	would stay still, but the visitor could not read why the field was turned down. So the
	sentences shown in it are best written to fit. The message is tied to the input for a screen
	reader, and marks it invalid.

	The input takes what the server sent as its default and is otherwise left to the browser:
	there is no `value` here to bind, for the reasons the helper gives. So text typed before the
	page has hydrated stays where it was typed.

	The browser still checks the field before the form is sent (`required`, `type`, `minlength`),
	and still refuses to send it. What it is not left to do is say so: its bubble differs in every
	browser, in looks and in words, and cannot be styled. The field says it instead, in a tooltip
	of its own, pointing at the input. The tooltip lies over the page and takes no room in it, so
	it moves nothing either. Before the page has hydrated, and with no JavaScript, the bubble is
	the browser's own, which is the same check with different looks.

	A field that was turned down is marked by a heavier border in the colour of the text, and
	its message by its weight: the site has no colour that means an error.

	The input's attributes are named one by one, and a field that needs another gets it added
	here. Passing through whatever is given (`{...rest}`) would cost less to write and every
	page 1.3 KB to download: Svelte's code for spreading attributes is shared by the whole site
	once any page uses it, and the landing page has a budget (e2e/landing.spec.ts).
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue, HTMLInputAttributes } from 'svelte/elements';

	type Props = Pick<
		HTMLInputAttributes,
		'type' | 'required' | 'minlength' | 'autocomplete' | 'inputmode'
	> & {
		name: string;
		label: string;
		/** The server's message for this field, if it turned it down. */
		error?: string;
		/**
		 * What the field says when the browser turns it down, by what is wrong: nothing in it, not
		 * the kind of thing asked for (an email address), or too short. Best the server's own
		 * sentence for the same fault, so the visitor is told one thing whoever catches it.
		 */
		faults?: { missing?: string; mismatch?: string; short?: string };
		/** What the field holds on arrival: what the server sent back, or what it has saved. */
		defaultValue?: string;
		/** Something to stand at the end of the label's line, such as a link. */
		aside?: Snippet;
		class?: ClassValue;
	};

	let {
		name,
		label,
		type,
		required,
		minlength,
		autocomplete,
		inputmode,
		error,
		faults,
		defaultValue = '',
		aside,
		class: className
	}: Props = $props();

	const uid = $props.id();

	/** What the tooltip says, while it is showing. */
	let fault = $state('');

	function sayFault(event: Event & { currentTarget: HTMLInputElement }) {
		// This is what keeps the browser's bubble away. The form is still not sent.
		event.preventDefault();

		// Every field at fault is told, in order. Only the first speaks and takes the keyboard,
		// as the browser would have had it: one thing to put right at a time.
		const field = event.currentTarget;
		if (field.form?.querySelector('input:invalid, select:invalid, textarea:invalid') !== field) {
			return;
		}

		const { valueMissing, typeMismatch, tooShort } = field.validity;
		const own = valueMissing
			? faults?.missing
			: typeMismatch
				? faults?.mismatch
				: tooShort
					? faults?.short
					: undefined;
		// The browser's sentence where the page wrote none: a fault is never left unexplained.
		fault = own ?? field.validationMessage;
		field.focus();
	}

	/** The tooltip goes when the visitor starts to put it right, or leaves the field. */
	function hush() {
		fault = '';
	}
</script>

<div class={className}>
	<div class="flex items-baseline justify-between gap-3">
		<label for="{uid}-input" class="font-medium">{label}</label>
		{@render aside?.()}
	</div>
	<div class="relative mt-1.5">
		<!-- The ring is drawn inside the border, so the heavier edge changes no size. -->
		<input
			id="{uid}-input"
			{name}
			{type}
			{required}
			{minlength}
			{autocomplete}
			{inputmode}
			{defaultValue}
			aria-invalid={error || fault ? 'true' : undefined}
			aria-describedby="{uid}-error"
			oninvalid={sayFault}
			oninput={hush}
			onblur={hush}
			class="h-11 w-full rounded-md border border-border bg-surface px-3 placeholder:text-ink-muted aria-invalid:border-ink aria-invalid:inset-ring aria-invalid:inset-ring-ink"
		/>
		{#if fault}
			<!--
				An alert, so that it is read out when it appears: the keyboard may already be in
				the field, and a description is only read on the way in.
			-->
			<p role="alert" class="tooltip">{fault}</p>
		{/if}
	</div>
	<p id="{uid}-error" class="mt-1 min-h-5 text-sm font-medium wrap-anywhere">{error ?? ''}</p>
</div>

<style>
	/* Under the input, over what follows it, and above the fields after this one. */
	.tooltip {
		position: absolute;
		top: calc(100% + 0.625rem);
		left: 0.75rem;
		z-index: 1;
		max-width: calc(100% - 1.5rem);
		border: 1px solid var(--color-border);
		border-radius: 0.5rem;
		background-color: var(--color-surface);
		padding: 0.375rem 0.75rem;
		font-size: 0.875rem;
		font-weight: 500;
		line-height: 1.25rem;
		box-shadow:
			0 10px 24px -6px oklch(0 0 0 / 0.18),
			0 2px 6px oklch(0 0 0 / 0.08);
		/* It drops the last 3px into place, so it is seen to arrive. */
		animation: arrive 120ms ease-out backwards;
	}

	/*
	 * The arrow: a square turned on its corner, half of it behind the tooltip's top edge, with
	 * the tooltip's background and the two sides of its border that show.
	 */
	.tooltip::before {
		position: absolute;
		top: -0.3125rem;
		left: 0.875rem;
		width: 0.5625rem;
		height: 0.5625rem;
		border-top: 1px solid var(--color-border);
		border-left: 1px solid var(--color-border);
		background-color: var(--color-surface);
		rotate: 45deg;
		content: '';
	}

	@keyframes arrive {
		from {
			translate: 0 -3px;
		}
	}
</style>
