// Question: when an action answers a form in each of the ways an action can, what does the
// visitor see, is what they typed still there, and how many times was it saved? `?as=` chooses
// the answer, and each is worth asking with JavaScript and without it:
//
//   (nothing)  the form is saved
//   invalid    the server turns down one field
//   refused    the server turns down the whole form
//   throw      a fault in the action's own code
//   redirect   the action sends the visitor on
//   never      the action never answers
//
// `?wait=` makes the action take that many milliseconds, and `?limit=` is how long the form
// waits for an answer before it gives up.
//
// The form is built on src/lib/forms/save-form.svelte.ts and its action on `saveAction`, so
// every answer but the redirect should end on the form with the text still in it. The tests
// are in e2e/forms.spec.ts.
//
// The count of saves is shared by everyone using this page, and starts again when it is reset.
import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import * as z from 'zod';
import { refuse, saveAction, stopIfAbandoned } from '#lib/forms/server/save-action.ts';
import type { Actions, PageServerLoad } from './$types';

const ANSWERS = ['invalid', 'refused', 'throw', 'redirect', 'never'] as const;
const MAX_WAIT = 5000;

/** How many times the action has saved. */
let saves = 0;

const answerFor = (url: URL) => ANSWERS.find((answer) => answer === url.searchParams.get('as'));

const waitFor = (url: URL) =>
	Math.min(MAX_WAIT, Math.max(0, Number(url.searchParams.get('wait')) || 0));

const limitFor = (url: URL) => {
	const limit = Number(url.searchParams.get('limit'));
	return limit >= 100 && limit <= 60_000 ? limit : undefined;
};

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Settles when nobody is waiting for the request's answer any more. */
const abandoned = (signal: AbortSignal) =>
	new Promise<void>((resolve) => {
		if (signal.aborted) resolve();
		else signal.addEventListener('abort', () => resolve(), { once: true });
	});

export const load: PageServerLoad = ({ url }) => ({
	as: answerFor(url),
	wait: waitFor(url),
	limit: limitFor(url),
	arrived: url.searchParams.has('arrived'),
	saves
});

const Note = z.object({
	title: z.string().trim().min(1, 'A title is needed.').max(40, 'Keep the title to 40 characters.'),
	note: z.string().max(200, 'Keep the note to 200 characters.'),
	password: z.string()
});

async function send(_note: z.output<typeof Note>, event: RequestEvent) {
	const { url } = event;
	const as = answerFor(url);

	await pause(waitFor(url));

	if (as === 'invalid') refuse({ title: 'stress: the server turned this field down.' });
	if (as === 'refused') error(409, 'stress: the server turned the form down.');
	if (as === 'throw') {
		throw new Error('stress: thrown in an action. No visitor should ever read this sentence.');
	}
	if (as === 'redirect') redirect(303, `${url.pathname}?arrived`);
	if (as === 'never') await abandoned(event.request.signal);

	stopIfAbandoned(event);
	saves += 1;

	return { message: 'Saved.' };
}

export const actions = {
	send: saveAction('send', Note, send, { secret: ['password'] }),

	// The same, by an action whose answer cannot be given from memory.
	sendAfresh: saveAction('sendAfresh', Note, send, { secret: ['password'], remember: false }),

	reset: ({ url }) => {
		saves = 0;
		// Back to the page itself. Left at `?/reset`, a reload would offer to send the reset again.
		redirect(303, url.pathname);
	}
} satisfies Actions;
