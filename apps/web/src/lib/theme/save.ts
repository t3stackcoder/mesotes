import type { Hue, Theme } from '#lib/theme.ts';

/**
 * Where a choice of theme or hue is sent to be kept (src/routes/theme/+server.ts): by the
 * controls' own forms without JavaScript, and by `save` with it.
 */
export const SAVE_ACTION = '/theme';

let saving: Promise<unknown> = Promise.resolve();

/**
 * Keeps a choice the page is already showing, in the background.
 *
 * Choices are sent one at a time, in the order they were made, so the last one made is the one
 * that is kept: a press slid across the theme switch makes several within a moment. A save
 * outlives the page it was made on, for a visitor who chooses and leaves at once. If one fails
 * (offline, say), the choice still holds for this page.
 */
export function save(choice: { theme: Theme } | { hue: Hue }) {
	const send = () =>
		fetch(SAVE_ACTION, {
			method: 'POST',
			body: new URLSearchParams(choice),
			// The answer is a redirect back to the page, for a browser without JavaScript.
			redirect: 'manual',
			keepalive: true
		});
	saving = saving.then(send).catch(() => {});
}
