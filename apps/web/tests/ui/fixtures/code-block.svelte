<!-- Every variant and size with a title, actions and footer; plain, numbered, wrapped and highlighted code; every kind of line. -->
<script lang="ts">
	import FileIcon from '@lucide/svelte/icons/file-code';
	import {
		CodeBlock,
		CodeBlockActions,
		CodeBlockContent,
		CodeBlockCopyButton,
		CodeBlockFooter,
		CodeBlockHeader,
		CodeBlockLine,
		CodeBlockTitle,
		codeBlockLineVariants,
		codeBlockVariants,
		type CodeBlockLineVariant,
		type CodeBlockSize,
		type CodeBlockVariant
	} from '#lib/components/ui/code-block/index.ts';
	import { useHighlightedCode } from '#lib/hooks/use-highlighted-code.svelte.ts';

	const variants = Object.keys(codeBlockVariants.variants.variant) as NonNullable<CodeBlockVariant>[];
	const sizes: CodeBlockSize[] = ['default', 'sm'];
	const lineVariants = Object.keys(codeBlockLineVariants.variants.variant) as NonNullable<CodeBlockLineVariant>[];
	const code = 'const answer = 42;\nconsole.log(answer);\n';
	const lines = useHighlightedCode(
		() => code,
		() => 'ts'
	);
</script>

{#each variants as variant (variant)}
	{#each sizes as size (size)}
		<CodeBlock {variant} {size}>
			<CodeBlockHeader>
				<CodeBlockTitle><FileIcon />{variant}-{size}.ts</CodeBlockTitle>
				<CodeBlockActions><CodeBlockCopyButton value={code} /></CodeBlockActions>
			</CodeBlockHeader>
			<CodeBlockContent aria-label="{variant} {size} code" {code} />
			<CodeBlockFooter>TypeScript</CodeBlockFooter>
		</CodeBlock>
	{/each}
{/each}

<CodeBlock>
	<CodeBlockActions><CodeBlockCopyButton value={code} /></CodeBlockActions>
	<CodeBlockContent aria-label="Numbered code" {code} lineNumbers startLine={10} />
</CodeBlock>
<CodeBlock>
	<CodeBlockContent aria-label="Wrapped code" wrap code={'A long line that wraps. '.repeat(12)} />
</CodeBlock>
<CodeBlock>
	<CodeBlockContent aria-label="Highlighted code" lineNumbers>
		{#each lines.current as line, index (index)}
			<CodeBlockLine code={line} />
		{/each}
	</CodeBlockContent>
</CodeBlock>
<CodeBlock>
	<CodeBlockContent aria-label="Line variants" lineNumbers>
		{#each lineVariants as variant (variant)}
			<CodeBlockLine {variant} code="a {variant} line" />
		{/each}
	</CodeBlockContent>
</CodeBlock>
