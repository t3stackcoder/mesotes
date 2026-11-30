// Question: when one helper serves a set of like forms, the tick beside every row of a list, is
// each sent and answered on its own? And is a refusal still said when the rows around it are
// saved a moment later?
//
//   /stress/forms/set            every tick answers at once
//   /stress/forms/set?wait=300   every tick takes 300 ms, so ticks overlap their answers
//
// The last row cannot be ticked: the server turns it down every time. A tick posts the state it
// wants ("ticked: yes") and never a flip, so a tick that arrives twice changes nothing.
//
// What is ticked is shared by everyone using this page, and starts again when it is reset. The
// tests are in e2e/forms.spec.ts.
import { error, redirect } from '@sveltejs/kit';
import * as z from 'zod';
import { saveAction, stopIfAbandoned } from '#lib/forms/server/save-action.ts';
import type { Actions, PageServerLoad } from './$types';

const ROWS = ['Ash', 'Birch', 'Cedar', 'Refused'] as const;
const MAX_WAIT = 2000;

let ticked = new Set<string>();

const waitFor = (url: URL) =>
	Math.min(MAX_WAIT, Math.max(0, Number(url.searchParams.get('wait')) || 0));

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const load: PageServerLoad = ({ url }) => ({
	wait: waitFor(url),
	rows: ROWS.map((name) => ({ name, ticked: ticked.has(name) }))
});

const Tick = z.object({ name: z.enum(ROWS), ticked: z.enum(['yes', 'no']) });

export const actions = {
	tick: saveAction('tick', Tick, async (tick, event) => {
		await pause(waitFor(event.url));
		if (tick.name === 'Refused') error(409, 'stress: Refused cannot be ticked.');

		stopIfAbandoned(event);
		if (tick.ticked === 'yes') ticked.add(tick.name);
		else ticked.delete(tick.name);
	}),

	reset: ({ url }) => {
		ticked = new Set();
		// Back to the page itself, as slow as it was. Left at `?/reset`, a reload would offer to
		// send the reset again.
		redirect(303, `${url.pathname}?wait=${waitFor(url)}`);
	}
} satisfies Actions;
