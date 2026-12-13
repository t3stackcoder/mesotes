import { readdirSync } from 'node:fs';
import { compare, launch } from './stage.ts';

/*
 * Compares the pictures in two folders, name by name, to the pixel (see views.ts):
 *
 *   node e2e/wheel/compare.ts <before> <after>
 *
 * Where two differ, a picture of where is saved beside the second, as `differs-<name>`. Fails if
 * any do, so a change that should leave the picture alone can be held to it.
 */

const [before, after] = process.argv.slice(2);
if (!before || !after) throw new Error('Usage: node e2e/wheel/compare.ts <before> <after>');

const browser = await launch();
let differing = 0;
for (const name of readdirSync(before).filter((file) => file.endsWith('.png') && !file.startsWith('differs-'))) {
	const { differ, most } = await compare(browser, `${before}/${name}`, `${after}/${name}`, `${after}/differs-${name}`);
	if (most > 0) differing++;
	console.log(`${name.padEnd(22)} ${(100 * differ).toFixed(4)}% of pixels differ by more than 2 of 255, and the most is ${most}`);
}
await browser.close();
if (differing) process.exitCode = 1;
