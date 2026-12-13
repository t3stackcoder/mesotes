/**
 * Leaves out of a shader what its entry point never reaches. Babylon writes a material's shader
 * round a library of every function a material could call, and what one material never calls is
 * nearly half the text. The browser reads a new shader on the thread it draws every page with,
 * and for as long as it reads, nothing on the page moves. A shader half as long is read in half
 * the time.
 *
 * `code` is WGSL as Babylon has it before it adds the shader's inputs. A function, constant,
 * structure or alias is left out when nothing that stays names it. Every variable stays, since
 * Babylon has counted them into the shader's bindings by then, and so does every line for
 * Babylon's own eyes, which begins with a `#`.
 */
export function prune(code: string) {
	// Comments go first, so that a brace or a name inside one counts for nothing.
	const source = code.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');

	// A declaration ends at a `;` or at the `}` that closes its body, outside every bracket.
	const declarations: string[] = [];
	let [depth, start] = [0, 0];
	for (let at = 0; at < source.length; at++) {
		const char = source[at];
		if ('{(['.includes(char)) depth++;
		else if ('})]'.includes(char)) depth--;
		if (depth > 0) continue;
		const ends = char === ';' || char === '}' || (char === '\n' && source.slice(start, at).trimStart().startsWith('#'));
		if (!ends) continue;
		declarations.push(source.slice(start, at + 1).trim());
		start = at + 1;
	}
	declarations.push(source.slice(start).trim());

	const parts = declarations.map((text) => {
		const named = /^(?:@\w+(?:\([^)]*\))?\s*)*(?:fn|const|struct|alias)\s+(\w+)/.exec(text);
		return {
			text,
			// What can be left out has a name to be reached by, and is not where the shader begins.
			name: named && !/@(?:vertex|fragment|compute)\b/.test(text) ? named[1] : undefined,
			names: text.match(/[A-Za-z_]\w*/g) ?? []
		};
	});
	const named = new Map(parts.filter((part) => part.name).map((part) => [part.name, part]));
	// What stays is what can't be left out, and whatever that names, and so on: the list grows as
	// it is gone through.
	const kept = new Set<(typeof parts)[number]>();
	const reached = parts.filter((part) => !part.name);
	for (const part of reached) {
		if (kept.has(part)) continue;
		kept.add(part);
		for (const name of part.names) {
			const other = named.get(name);
			if (other) reached.push(other);
		}
	}
	return parts
		.filter((part) => kept.has(part))
		.map((part) => part.text)
		.join('\n');
}
