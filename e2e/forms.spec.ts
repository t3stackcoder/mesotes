import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { expectNoAxeViolations } from './axe.ts';
import { compose } from './compose.ts';
import { recordedShifts, recordShifts } from './frames.ts';

/**
 * These tests put the form helper (apps/web/src/lib/forms) under pressure, through the pages
 * under /stress/forms. Each of those pages says what it asks, in its +page.server.ts.
 *
 * What the pages hold is shared, so every test starts by resetting it.
 */

const ANSWERS = '/stress/forms/answers';
const BURST = '/stress/forms/burst';
const EARLY = '/stress/forms/early-input';
const ROWS = '/stress/forms/rows';
const SET = '/stress/forms/set';

const SLOW = 'Still sending. The server is slow to answer.';
const UNANSWERED = 'No answer came back. It may not have been saved: send it again.';
const UNREADABLE = 'No answer could be read. It may not have been saved: send it again.';
const OFFLINE = 'There is no connection. Send it again when there is one.';
const BEHIND = 'Saved, but this page has not caught up. Reload it to see the change.';
const FAULT = 'Something went wrong on our side. It has been recorded.';

/** Posts a form as a browser without JavaScript would. The server checks where a form is from. */
const post = (
	request: APIRequestContext,
	baseURL: string | undefined,
	path: string,
	form: Record<string, string> = {}
) => request.post(path, { form, headers: { origin: baseURL ?? '' }, maxRedirects: 0 });

/** Posts the answers page's form as the helper does, and returns the status it was answered with. */
async function send(
	request: APIRequestContext,
	baseURL: string | undefined,
	action: 'send' | 'sendAfresh',
	fields: Record<string, string>
) {
	const response = await request.post(`${ANSWERS}?/${action}`, {
		form: { note: '', password: '', ...fields },
		headers: { origin: baseURL ?? '', accept: 'application/json', 'x-sveltekit-action': 'true' }
	});
	return response.status();
}

/**
 * A title no other test has sent. Without JavaScript a form carries no key, and the server
 * takes two posts that are the same, a second apart or less, for one press.
 */
const unsent = () => `Title ${randomUUID().slice(0, 8)}`;

/**
 * Presses a button that says it is busy. A visitor can, which is the point of the button being
 * `aria-disabled` and not disabled. Playwright would wait for it to stop being busy.
 */
const pressWhileBusy = { force: true };

/** Resolves once the page's forms are being sent in place and not by the browser. */
const hydrated = (page: Page) => expect(page.locator('[data-hydrated]')).toBeAttached();

/** Holds every script back, as a slow connection would, until the returned function is called. */
async function holdScripts(page: Page) {
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/*.js', async (route) => {
		await held;
		await route.continue();
	});
	return release;
}

const status = (page: Page) => page.getByRole('status');
const sendButton = (page: Page) => page.getByRole('button', { name: /^Send/ });
const saveButton = (page: Page) => page.getByRole('button', { name: /^Sav/ });
const saves = (page: Page) => page.locator('[data-saves]');

/** Whether a request is the answers page's form being sent. */
const isSend = (url: URL) => url.pathname === ANSWERS && url.search.startsWith('?/send');

test.beforeEach(async ({ request, baseURL }) => {
	for (const page of [ANSWERS, BURST, SET]) await post(request, baseURL, `${page}?/reset`);
});

test.describe('an answer of every kind', () => {
	test('a save is said, empties the form, and leaves the visitor where they were', async ({
		page
	}) => {
		await page.goto(`${ANSWERS}?wait=50`);
		await hydrated(page);
		await page.getByLabel('Title').fill('First');
		await page.getByLabel('Note').fill('A note');
		await sendButton(page).click();

		await expect(status(page)).toHaveText('Saved.');
		await expect(page.getByLabel('Title')).toHaveValue('');
		await expect(page.getByLabel('Note')).toHaveValue('');
		// The page's data was loaded again in place: the address and its query are as they were,
		// and so is the keyboard.
		await expect(saves(page)).toHaveText('1');
		expect(new URL(page.url()).search).toBe('?wait=50');
		await expect(sendButton(page)).toBeFocused();
	});

	test('a field the server turns down is marked, focused and described, and nothing moves', async ({
		page
	}) => {
		await recordShifts(page);
		await page.goto(`${ANSWERS}?as=invalid`);
		await hydrated(page);
		const title = page.getByLabel('Title');
		await title.fill('Mine');
		await page.getByLabel('Note').fill('Kept');
		await page.getByLabel('Password').fill('correct horse battery staple');

		const answered = page.waitForResponse((response) => isSend(new URL(response.url())));
		await sendButton(page).click();

		await expect(status(page)).toHaveText('Not saved. See what is marked.');
		await expect(title).toHaveValue('Mine');
		await expect(title).toHaveAttribute('aria-invalid', 'true');
		await expect(title).toHaveAccessibleDescription('stress: the server turned this field down.');
		await expect(title).toBeFocused();
		await expect(page.getByLabel('Note')).toHaveValue('Kept');
		await expect(saves(page)).toHaveText('0');
		expect(await recordedShifts(page)).toEqual([]);

		// What was typed is sent back, but for the field the action names as secret.
		const answer = await (await answered).text();
		expect(answer).toContain('Mine');
		expect(answer).not.toContain('correct horse battery staple');
	});

	test('a field the schema turns down says why', async ({ page }) => {
		await page.goto(ANSWERS);
		await hydrated(page);
		const title = page.getByLabel('Title');
		await title.fill('x'.repeat(41));
		await sendButton(page).click();

		await expect(title).toHaveAccessibleDescription('Keep the title to 40 characters.');
		await expect(title).toHaveValue('x'.repeat(41));
		await expect(title).toBeFocused();
	});

	test('a form the server turns down as a whole says so, with the text still in it', async ({
		page
	}) => {
		await page.goto(`${ANSWERS}?as=refused`);
		await hydrated(page);
		const title = page.getByLabel('Title');
		await title.fill('Mine');
		await sendButton(page).click();

		await expect(status(page)).toHaveText('stress: the server turned the form down.');
		await expect(title).toHaveValue('Mine');
		await expect(title).not.toHaveAttribute('aria-invalid');
	});

	test('a fault in the action costs neither the page nor the text, and tells nothing', async ({
		page
	}) => {
		await page.goto(`${ANSWERS}?as=throw`);
		await hydrated(page);
		await page.getByLabel('Title').fill('Mine');
		await sendButton(page).click();

		await expect(status(page)).toHaveText(FAULT);
		await expect(page.getByLabel('Title')).toHaveValue('Mine');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('A form, answered: throw');
		expect(await page.content()).not.toContain('No visitor should ever read');
	});

	test('a redirect is followed', async ({ page }) => {
		await page.goto(`${ANSWERS}?as=redirect`);
		await hydrated(page);
		await page.getByLabel('Title').fill('Mine');
		await sendButton(page).click();

		await expect(status(page)).toHaveText('Arrived by redirect.');
		expect(new URL(page.url()).search).toBe('?arrived');
		await expect(page.getByLabel('Title')).toHaveValue('');
	});

	test('a redirect is not followed once the visitor has gone elsewhere', async ({ page }) => {
		await page.goto(`${ANSWERS}?as=redirect&wait=1000`);
		await hydrated(page);
		await page.getByLabel('Title').fill('Mine');
		const answered = page.waitForResponse((response) => isSend(new URL(response.url())));
		await sendButton(page).click();
		await page.getByRole('link', { name: 'Another page' }).click();
		await expect(page).toHaveURL(BURST);

		await answered;
		await page.waitForTimeout(300);
		await expect(page).toHaveURL(BURST);
	});

	test('a slow answer is said to be slow, and a second press while it is out is ignored', async ({
		page
	}) => {
		let posts = 0;
		page.on('request', (request) => {
			if (isSend(new URL(request.url()))) posts += 1;
		});
		await page.goto(`${ANSWERS}?wait=1500`);
		await hydrated(page);
		await page.getByLabel('Title').fill('Mine');
		await sendButton(page).click();

		// Marked busy for a screen reader from the press, and saying so a moment later.
		await expect(sendButton(page)).toHaveAttribute('aria-disabled', 'true');
		await expect(page.getByRole('button', { name: 'Sending' })).toBeVisible();
		await sendButton(page).click(pressWhileBusy);
		await expect(status(page)).toHaveAttribute('data-state', 'slow');
		await expect(status(page)).toHaveText(SLOW);

		await expect(status(page)).toHaveText('Saved.');
		await expect(status(page)).toHaveAttribute('data-state', 'idle');
		await expect(sendButton(page)).toHaveAttribute('aria-disabled', 'false');
		await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible();
		await expect(saves(page)).toHaveText('1');
		expect(posts).toBe(1);
	});

	test('an answer that never comes is given up on, and the server does not save after that', async ({
		page
	}) => {
		await page.goto(`${ANSWERS}?wait=2500&limit=1200`);
		await hydrated(page);
		await page.getByLabel('Title').fill('Mine');
		await sendButton(page).click();

		await expect(status(page)).toHaveAttribute('data-state', 'slow');
		await expect(status(page)).toHaveAttribute('data-state', 'unanswered');
		await expect(status(page)).toHaveText(UNANSWERED);
		await expect(page.getByLabel('Title')).toHaveValue('Mine');
		await expect(sendButton(page)).toHaveAttribute('aria-disabled', 'false');

		// The action has finished waiting by now. It looked before it wrote.
		await page.waitForTimeout(1800);
		await page.reload();
		await expect(saves(page)).toHaveText('0');
	});

	test('an answer does not undo what was typed after the form was sent', async ({ page }) => {
		await page.goto(`${ANSWERS}?wait=700`);
		await hydrated(page);
		await page.getByLabel('Title').fill('First');
		await sendButton(page).click();
		const note = page.getByLabel('Note');
		await note.fill('The next entry');

		await expect(status(page)).toHaveText('Saved.');
		await expect(note).toHaveValue('The next entry');
		await expect(note).toBeFocused();
	});

	test('a refusal does not take the keyboard from a visitor who has moved on', async ({ page }) => {
		await page.goto(`${ANSWERS}?as=invalid&wait=700`);
		await hydrated(page);
		const title = page.getByLabel('Title');
		await title.fill('Mine');
		await sendButton(page).click();
		const note = page.getByLabel('Note');
		await note.fill('Still typing');

		await expect(title).toHaveAttribute('aria-invalid', 'true');
		await expect(note).toBeFocused();
		await expect(note).toHaveValue('Still typing');
	});

	test('a field the browser turns down says so itself, and nothing is sent', async ({ page }) => {
		let posts = 0;
		page.on('request', (request) => {
			if (isSend(new URL(request.url()))) posts += 1;
		});
		await page.goto(ANSWERS);
		await hydrated(page);
		const title = page.getByLabel('Title');
		await sendButton(page).click();

		const tooltip = page.getByRole('alert');
		await expect(tooltip).toHaveText('A title is needed.');
		await expect(title).toBeFocused();
		await expect(title).toHaveAttribute('aria-invalid', 'true');
		await expectNoAxeViolations(page);

		// It goes when the visitor starts to put the field right.
		await title.pressSequentially('M');
		await expect(tooltip).toHaveCount(0);
		await expect(title).not.toHaveAttribute('aria-invalid');
		expect(posts).toBe(0);
	});

	test('what is typed before the scripts arrive is still there when they do', async ({ page }) => {
		const release = await holdScripts(page);
		await page.goto(ANSWERS, { waitUntil: 'commit' });
		await page.getByLabel('Title').fill('Typed early');
		await page.getByLabel('Note').fill('And a note');
		await expect(page.locator('[data-hydrated]')).toHaveCount(0);

		release();
		await hydrated(page);
		await expect(page.getByLabel('Title')).toHaveValue('Typed early');
		await expect(page.getByLabel('Note')).toHaveValue('And a note');
	});

	for (const theme of ['dark', 'light']) {
		test(`meets WCAG in the ${theme} theme, at rest and refused`, async ({
			page,
			context,
			baseURL
		}) => {
			await context.addCookies([{ name: 'theme', value: theme, url: baseURL }]);
			await page.goto(`${ANSWERS}?as=invalid`);
			await hydrated(page);
			await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
			await expectNoAxeViolations(page);

			await page.getByLabel('Title').fill('Mine');
			await sendButton(page).click();
			await expect(status(page)).toHaveText('Not saved. See what is marked.');
			await expectNoAxeViolations(page);
		});
	}
});

test.describe('a connection that fails', () => {
	test('a send whose answer is lost is sent once more, and saved once', async ({ page }) => {
		const keys: (string | null)[] = [];
		await page.route(isSend, async (route) => {
			keys.push(new URLSearchParams(route.request().postData() ?? '').get('__send'));
			if (keys.length > 1) return route.continue();
			// The server acts on the first, and its answer is lost on the way back.
			await route.fetch();
			await route.abort('connectionreset');
		});
		await page.goto(ANSWERS);
		await hydrated(page);
		await page.getByLabel('Title').fill('Mine');
		await sendButton(page).click();

		// The second went under the first one's key, so the server answered it from memory.
		await expect(status(page)).toHaveText('Saved.');
		await expect(saves(page)).toHaveText('1');
		expect(keys).toHaveLength(2);
		expect(keys[0]).toMatch(/^[0-9a-f]{32}$/);
		expect(keys[1]).toBe(keys[0]);
	});

	test('a send that never reaches the server is sent once more, and saved once', async ({
		page
	}) => {
		let posts = 0;
		await page.route(isSend, (route) =>
			++posts > 1 ? route.continue() : route.abort('connectionreset')
		);
		await page.goto(ANSWERS);
		await hydrated(page);
		await page.getByLabel('Title').fill('Mine');
		await sendButton(page).click();

		await expect(status(page)).toHaveText('Saved.');
		await expect(saves(page)).toHaveText('1');
		expect(posts).toBe(2);
	});

	test('with no server to reach, the visitor is told, and sends again under the same key', async ({
		page
	}) => {
		const keys: (string | null)[] = [];
		let reachable = false;
		await page.route(isSend, (route) => {
			keys.push(new URLSearchParams(route.request().postData() ?? '').get('__send'));
			return reachable ? route.continue() : route.abort('connectionrefused');
		});
		await page.route('**/_app/version.json', (route) =>
			reachable ? route.continue() : route.abort('connectionrefused')
		);
		await page.goto(ANSWERS);
		await hydrated(page);
		const title = page.getByLabel('Title');
		await title.fill('Mine');
		await sendButton(page).click();

		// Told without a second try: there was nothing to send it to.
		await expect(status(page)).toHaveText(UNREADABLE);
		await expect(title).toHaveValue('Mine');
		expect(keys).toHaveLength(1);

		reachable = true;
		await sendButton(page).click();
		await expect(status(page)).toHaveText('Saved.');
		await expect(saves(page)).toHaveText('1');
		expect(keys[1]).toBe(keys[0]);
	});

	test('offline, the visitor is told so, and the form goes when the connection is back', async ({
		page,
		context
	}) => {
		await page.goto(ANSWERS);
		await hydrated(page);
		const title = page.getByLabel('Title');
		await title.fill('Mine');

		await context.setOffline(true);
		await sendButton(page).click();
		await expect(status(page)).toHaveText(OFFLINE);
		await expect(title).toHaveValue('Mine');

		await context.setOffline(false);
		await sendButton(page).click();
		await expect(status(page)).toHaveText('Saved.');
		await expect(saves(page)).toHaveText('1');
	});

	test('an answer that is not an action’s leaves the form on the page', async ({ page }) => {
		let posts = 0;
		await page.route(isSend, (route) => {
			posts += 1;
			return route.fulfill({ contentType: 'application/json', body: '{"type":"error"}' });
		});
		await page.goto(ANSWERS);
		await hydrated(page);
		await page.getByLabel('Title').fill('Mine');
		await sendButton(page).click();

		await expect(status(page)).toHaveText(UNREADABLE);
		await expect(page.getByLabel('Title')).toHaveValue('Mine');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('A form, answered: saved');
		// The one more try it is given, and no more.
		expect(posts).toBe(2);
	});

	test('a form that something in front of the server turns away says so', async ({ page }) => {
		let posts = 0;
		await page.route(isSend, (route) => {
			posts += 1;
			return route.fulfill({ status: 403, contentType: 'text/html', body: '<h1>Sign in</h1>' });
		});
		await page.goto(ANSWERS);
		await hydrated(page);
		await page.getByLabel('Title').fill('Mine');
		await sendButton(page).click();

		await expect(status(page)).toHaveText(/^Turned away before it was read \(error 403/);
		await expect(page.getByLabel('Title')).toHaveValue('Mine');
		// It never reached the action, so there is nothing a second try would change.
		expect(posts).toBe(1);
	});

	test('a save whose reload fails is still said, and the page says it is behind', async ({
		page
	}) => {
		let reloads = true;
		await page.route('**/__data.json*', (route) =>
			reloads ? route.continue() : route.abort('connectionreset')
		);
		await page.goto(ANSWERS);
		await hydrated(page);
		const title = page.getByLabel('Title');

		reloads = false;
		await title.fill('First');
		await sendButton(page).click();
		await expect(status(page)).toHaveText(BEHIND);
		await expect(title).toHaveValue('');
		// The page is still the page, showing what the server held before the save.
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('A form, answered: saved');
		await expect(saves(page)).toHaveText('0');

		reloads = true;
		await title.fill('Second');
		await sendButton(page).click();
		await expect(status(page)).toHaveText('Saved.');
		await expect(saves(page)).toHaveText('2');
	});
});

test.describe('a press that arrives more than once', () => {
	test('is saved once under one key, and again under another', async ({
		page,
		request,
		baseURL
	}) => {
		expect(await send(request, baseURL, 'send', { title: 'Mine', __send: 'key-one' })).toBe(200);
		expect(await send(request, baseURL, 'send', { title: 'Mine', __send: 'key-one' })).toBe(200);
		await page.goto(ANSWERS);
		await expect(saves(page)).toHaveText('1');

		expect(await send(request, baseURL, 'send', { title: 'Mine', __send: 'key-two' })).toBe(200);
		await page.reload();
		await expect(saves(page)).toHaveText('2');
	});

	test('is acted on every time by an action that says not to remember', async ({
		page,
		request,
		baseURL
	}) => {
		await send(request, baseURL, 'sendAfresh', { title: 'Mine', __send: 'key-three' });
		await send(request, baseURL, 'sendAfresh', { title: 'Mine', __send: 'key-three' });
		await page.goto(ANSWERS);
		await expect(saves(page)).toHaveText('2');
	});

	test('without a key, is one press if it is the same and arrives within a second', async ({
		page,
		request,
		baseURL
	}) => {
		const title = unsent();
		await Promise.all([
			send(request, baseURL, 'send', { title }),
			send(request, baseURL, 'send', { title })
		]);
		await page.goto(ANSWERS);
		await expect(saves(page)).toHaveText('1');

		// A person sending the same thing again later means it.
		await page.waitForTimeout(1100);
		await send(request, baseURL, 'send', { title });
		await page.reload();
		await expect(saves(page)).toHaveText('2');
	});

	test('what is not a form at all is turned away as the sender’s mistake', async ({
		request,
		baseURL
	}) => {
		const response = await request.post(`${ANSWERS}?/send`, {
			data: 'not a form',
			headers: {
				origin: baseURL ?? '',
				'content-type': 'text/plain',
				accept: 'application/json',
				'x-sveltekit-action': 'true'
			}
		});
		expect(response.status()).toBe(400);
		expect(await response.text()).toContain('What was sent could not be read as a form.');
	});
});

test.describe('a form sent again before its answer', () => {
	async function sendOneTwoThree(page: Page) {
		const number = page.getByLabel('A number, 1 to 9');
		for (const value of ['1', '2', '3']) {
			await number.fill(value);
			await saveButton(page).click(pressWhileBusy);
		}
	}

	test('ignores the later sends, by default', async ({ page }) => {
		await page.goto(BURST);
		await hydrated(page);
		await sendOneTwoThree(page);

		await expect(page.locator('[data-told]')).toHaveText('saved 1');
		await expect(page.locator('[data-held]')).toHaveText('1');
		await expect(page.locator('[data-arrivals]')).toHaveText('1');
		// The field keeps what was typed last, ready to be sent.
		await expect(page.getByLabel('A number, 1 to 9')).toHaveValue('3');
	});

	test('lets the newest take the place of the rest, and it is the last thing written', async ({
		page
	}) => {
		await page.goto(`${BURST}?again=replace`);
		await hydrated(page);
		await sendOneTwoThree(page);

		// 1 was let finish, 2 was never sent, and 3 went when 1 had been answered. Sent together,
		// 3 would have been answered first and 1 written last.
		await expect(page.locator('[data-told]')).toHaveText('saved 3');
		await expect(page.locator('[data-held]')).toHaveText('3');
		await expect(page.locator('[data-arrivals]')).toHaveText('1, 3');
		await expect(status(page)).toHaveAttribute('data-state', 'idle');
	});
});

test.describe('a field of every kind', () => {
	const entered = {
		text: 'typed',
		count: 7,
		notes: 'typed\nnotes',
		agree: true,
		size: 'large',
		extras: ['wrap', 'rush'],
		colour: 'blue',
		days: ['mon', 'wed']
	};

	async function enter(page: Page) {
		await page.getByLabel('Text', { exact: true }).fill('typed');
		await page.getByLabel('Number').fill('7');
		await page.getByLabel('Text area').fill('typed\nnotes');
		await page.getByLabel('Checkbox', { exact: true }).check();
		await page.getByRole('radio', { name: 'large' }).check();
		await page.getByRole('checkbox', { name: 'wrap' }).check();
		await page.getByRole('checkbox', { name: 'card' }).uncheck();
		await page.getByRole('checkbox', { name: 'rush' }).check();
		await page.getByLabel('Select', { exact: true }).selectOption('blue');
		await page.getByLabel('Select, multiple').selectOption(['mon', 'wed']);
	}

	async function expectEntered(page: Page) {
		await expect(page.getByLabel('Text', { exact: true })).toHaveValue('typed');
		await expect(page.getByLabel('Number')).toHaveValue('7');
		await expect(page.getByLabel('Text area')).toHaveValue('typed\nnotes');
		await expect(page.getByLabel('Checkbox', { exact: true })).toBeChecked();
		await expect(page.getByRole('radio', { name: 'large' })).toBeChecked();
		await expect(page.getByRole('radio', { name: 'medium' })).not.toBeChecked();
		await expect(page.getByRole('checkbox', { name: 'wrap' })).toBeChecked();
		await expect(page.getByRole('checkbox', { name: 'card' })).not.toBeChecked();
		await expect(page.getByRole('checkbox', { name: 'rush' })).toBeChecked();
		await expect(page.getByLabel('Select', { exact: true })).toHaveValue('blue');
		await expect(page.getByLabel('Select, multiple')).toHaveValues(['mon', 'wed']);
	}

	test('keeps what was entered before the scripts arrived, and sends it as the right kinds', async ({
		page
	}) => {
		const release = await holdScripts(page);
		await page.goto(EARLY, { waitUntil: 'commit' });
		await enter(page);
		await expect(page.locator('[data-hydrated]')).toHaveCount(0);

		release();
		await hydrated(page);
		await expectEntered(page);

		await saveButton(page).click();
		await expect(status(page)).toHaveText('Saved.');
		expect(JSON.parse(await page.locator('[data-sent]').innerText())).toEqual(entered);
		// It edits what the server holds, so a save leaves the fields as they are.
		await expectEntered(page);
	});

	test('keeps what was entered through a refusal', async ({ page }) => {
		await page.goto(`${EARLY}?as=refused`);
		await hydrated(page);
		await enter(page);
		await saveButton(page).click();

		await expect(status(page)).toHaveText('stress: the server turned the form down.');
		await expectEntered(page);
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('is sent as the right kinds', async ({ page }) => {
			await page.goto(EARLY);
			await enter(page);
			await saveButton(page).click();

			await expect(status(page)).toHaveText('Saved.');
			expect(JSON.parse(await page.locator('[data-sent]').innerText())).toEqual(entered);
		});

		test('comes back from a refusal holding what was entered', async ({ page }) => {
			await page.goto(`${EARLY}?as=refused`);
			await enter(page);
			await saveButton(page).click();

			await expect(status(page)).toHaveText('stress: the server turned the form down.');
			await expectEntered(page);
		});
	});
});

test.describe('a form of five hundred rows', () => {
	const row = (page: Page, number: number) => page.getByRole('row').nth(number);

	async function spoil(page: Page) {
		await row(page, 3).getByLabel('Price').fill('abc');
		await row(page, 500).getByLabel('Name').fill('');
	}

	test('marks the rows that were turned down, keeps the rest, and saves them all once put right', async ({
		page
	}) => {
		await page.goto(`${ROWS}?n=500`);
		await hydrated(page);
		await spoil(page);
		await saveButton(page).click();

		await expect(status(page)).toHaveText('2 of 500 rows refused.');
		const price = row(page, 3).getByLabel('Price');
		await expect(price).toHaveAttribute('aria-invalid', 'true');
		await expect(price).toHaveAccessibleDescription('The price must be a number.');
		// The first field that was turned down, in the order they stand in the form.
		await expect(price).toBeFocused();
		await expect(row(page, 500).getByLabel('Name')).toHaveAccessibleDescription(
			'A name is needed.'
		);
		await expect(page.getByLabel('Name')).toHaveCount(500);
		await expect(row(page, 250).getByLabel('Name')).toHaveValue('Item 250');

		await price.fill('12');
		await row(page, 500).getByLabel('Name').fill('Item 500');
		await saveButton(page).click();
		await expect(status(page)).toHaveText('Saved 500 rows.');
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('comes back from a refusal with every row as it was typed', async ({ page }) => {
			await page.goto(`${ROWS}?n=500`);
			await spoil(page);
			await saveButton(page).click();

			await expect(status(page)).toHaveText('2 of 500 rows refused.');
			await expect(page.getByLabel('Name')).toHaveCount(500);
			await expect(row(page, 3).getByLabel('Price')).toHaveValue('abc');
			await expect(row(page, 3).getByLabel('Price')).toHaveAccessibleDescription(
				'The price must be a number.'
			);
			await expect(row(page, 500).getByLabel('Name')).toHaveValue('');
			await expect(row(page, 250).getByLabel('Name')).toHaveValue('Item 250');
		});
	});
});

test.describe('a set of like forms', () => {
	const tick = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

	test('sends and answers each on its own, and shows each change at once', async ({ page }) => {
		await page.goto(`${SET}?wait=300`);
		await hydrated(page);
		for (const name of ['Ash', 'Birch', 'Cedar']) {
			await tick(page, name).click();
			// Before the server could have answered: shown on the assumption that it will agree.
			await expect(tick(page, name)).toHaveAttribute('aria-pressed', 'true');
		}
		await expect(status(page)).toHaveAttribute('data-state', 'idle');

		await page.reload();
		for (const name of ['Ash', 'Birch', 'Cedar']) {
			await expect(tick(page, name)).toHaveAttribute('aria-pressed', 'true');
		}
	});

	test('keeps a refusal said while the rows around it are saved', async ({ page }) => {
		await page.goto(`${SET}?wait=600`);
		await hydrated(page);
		await tick(page, 'Refused').click();
		await tick(page, 'Ash').click();

		// The refusal comes first and is said at once, while the other row is still out.
		await expect(status(page)).toHaveText('stress: Refused cannot be ticked.');
		// The save that follows it has nothing to say, and does not speak over it.
		await expect(status(page)).toHaveAttribute('data-state', 'idle');
		await expect(status(page)).toHaveText('stress: Refused cannot be ticked.');
		// The refused row rolled itself back, and the other was saved.
		await expect(tick(page, 'Refused')).toHaveAttribute('aria-pressed', 'false');
		await expect(tick(page, 'Ash')).toHaveAttribute('aria-pressed', 'true');
	});

	test('ends where the last press left it, however fast the presses came', async ({ page }) => {
		await page.goto(`${SET}?wait=40`);
		await hydrated(page);

		// Seven presses of each of three rows, all at once and at uneven gaps. An odd number,
		// so each row should end the other way up from where it began.
		await page.evaluate(
			() =>
				new Promise<void>((resolve) => {
					let last = 0;
					for (const form of Array.from(document.querySelectorAll('li form')).slice(0, 3)) {
						let at = 0;
						for (let press = 0; press < 7; press += 1) {
							at += 20 + Math.random() * 100;
							setTimeout(() => (form as HTMLFormElement).requestSubmit(), at);
						}
						last = Math.max(last, at);
					}
					setTimeout(resolve, last + 50);
				})
		);

		await expect(status(page)).toHaveAttribute('data-state', 'idle');
		for (const name of ['Ash', 'Birch', 'Cedar']) {
			await expect(tick(page, name)).toHaveAttribute('aria-pressed', 'true');
		}
		// What the page shows is what the server holds.
		await page.reload();
		for (const name of ['Ash', 'Birch', 'Cedar']) {
			await expect(tick(page, name)).toHaveAttribute('aria-pressed', 'true');
		}
	});
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('a save comes back at the form, and says so', async ({ page }) => {
		await page.goto(ANSWERS);
		await page.getByLabel('Title').fill(unsent());
		await sendButton(page).click();

		await expect(status(page)).toHaveText('Saved.');
		await expect(page.getByLabel('Title')).toHaveValue('');
		await expect(saves(page)).toHaveText('1');
	});

	test('a refusal comes back with what was typed, but for the secret', async ({ page }) => {
		await page.goto(`${ANSWERS}?as=invalid`);
		await page.getByLabel('Title').fill('Mine');
		await page.getByLabel('Note').fill('Kept\nover two lines');
		await page.getByLabel('Password').fill('correct horse battery staple');
		await sendButton(page).click();

		await expect(status(page)).toHaveText('Not saved. See what is marked.');
		const title = page.getByLabel('Title');
		await expect(title).toHaveValue('Mine');
		await expect(title).toHaveAttribute('aria-invalid', 'true');
		await expect(title).toHaveAccessibleDescription('stress: the server turned this field down.');
		await expect(page.getByLabel('Note')).toHaveValue('Kept\nover two lines');
		await expect(page.getByLabel('Password')).toHaveValue('');
		expect(await page.content()).not.toContain('correct horse battery staple');
	});

	test('a fault in the action comes back as the form, and tells nothing', async ({ page }) => {
		await page.goto(`${ANSWERS}?as=throw`);
		await page.getByLabel('Title').fill('Mine');
		await sendButton(page).click();

		await expect(status(page)).toHaveText(FAULT);
		await expect(page.getByLabel('Title')).toHaveValue('Mine');
		expect(await page.content()).not.toContain('No visitor should ever read');
	});

	test('a tick comes back ticked', async ({ page }) => {
		await page.goto(SET);
		await page.getByRole('button', { name: 'Ash', exact: true }).click();
		await expect(page.getByRole('button', { name: 'Ash', exact: true })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
	});
});

// Last, because it restarts the server every other test is using.
test('a form sent after the server restarted under the page is saved, once', async ({
	page,
	request
}) => {
	await page.goto(ANSWERS);
	await hydrated(page);
	await page.getByLabel('Title').fill('Through a restart');

	// The connections the page was keeping open are dead now, and the browser does not know.
	compose('restart', 'web');
	await expect(async () => expect((await request.get(ANSWERS)).ok()).toBe(true)).toPass();

	await sendButton(page).click();
	await expect(status(page)).toHaveText('Saved.');
	await expect(saves(page)).toHaveText('1');
});
