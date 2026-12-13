import { casterTriangles, gpuTime, look, openWheel, picture, type View } from './stage.ts';

/*
 * Saves pictures of the wheel from nine fixed views, whole and apart, into a folder, and says the
 * GPU's time for a frame at each. With `pnpm dev` running:
 *
 *   node e2e/wheel/views.ts <folder> [level]
 *
 * A change that should leave the picture alone is checked by saving them before and after, and
 * comparing the two folders (see compare.ts).
 */

const VIEWS: Record<string, View> = {
	first: { apart: 0, alpha: -2.25, beta: 1.38, radius: 1.75 },
	front: { apart: 0, alpha: -1.9, beta: 1.4, radius: 0.6 },
	behind: { apart: 0, alpha: 1.7, beta: 1.45, radius: 0.7 },
	side: { apart: 0, alpha: 0, beta: 1.35, radius: 1.75 },
	above: { apart: 0, alpha: -2.25, beta: 0.6, radius: 2.2 },
	'apart-33': { apart: 0.33, alpha: 1.9, beta: 1.4, radius: 1.6 },
	'apart-66': { apart: 0.66, alpha: 1.9, beta: 1.4, radius: 1.8 },
	'apart-100': { apart: 1, alpha: 0.5, beta: 1.38, radius: 2.6 },
	'apart-100-front': { apart: 1, alpha: -2.25, beta: 1.3, radius: 2.6 }
};

const [folder, level] = process.argv.slice(2);
if (!folder) throw new Error('Usage: node e2e/wheel/views.ts <folder> [level]');

const { browser, page, errors } = await openWheel({ level });
console.log(`${await casterTriangles(page)} triangles cast shadows`);
for (const [name, view] of Object.entries(VIEWS)) {
	await look(page, view);
	await picture(page, `${folder}/${name}.png`);
	console.log(`${name.padEnd(16)} ${(await gpuTime(page, 2000)).toFixed(1)} ms on the GPU`);
}
await browser.close();
if (errors.length) throw new Error(errors.join('\n'));
