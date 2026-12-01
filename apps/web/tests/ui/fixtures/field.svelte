<!-- A field in each orientation with a label, a description and an error, in a set with a legend, and a separator. -->
<script lang="ts">
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import {
		Field,
		FieldContent,
		FieldDescription,
		FieldError,
		FieldGroup,
		FieldLabel,
		FieldLegend,
		FieldSeparator,
		FieldSet,
		FieldTitle
	} from '#lib/components/ui/field/index.ts';
	import { fieldVariants, type FieldOrientation } from '#lib/components/ui/field/field.svelte';
	import { Input } from '#lib/components/ui/input/index.ts';

	const orientations = Object.keys(fieldVariants.variants.orientation) as NonNullable<FieldOrientation>[];
</script>

<FieldSet>
	<FieldLegend>Account</FieldLegend>
	<FieldDescription>Fields in each orientation.</FieldDescription>
	<FieldGroup>
		{#each orientations as orientation (orientation)}
			<Field {orientation}>
				<FieldLabel for="field-{orientation}">{orientation}</FieldLabel>
				<Input id="field-{orientation}" aria-describedby="field-{orientation}-description" />
				<FieldDescription id="field-{orientation}-description">A description of the {orientation} field.</FieldDescription>
			</Field>
		{/each}
		<FieldSeparator />
		<FieldSeparator>or</FieldSeparator>
		<Field data-invalid="true">
			<FieldLabel for="field-invalid">Invalid</FieldLabel>
			<Input id="field-invalid" aria-invalid="true" aria-describedby="field-invalid-error" />
			<FieldError id="field-invalid-error">This is wrong.</FieldError>
		</Field>
		<Field data-invalid="true">
			<FieldLabel for="field-errors">Several errors</FieldLabel>
			<Input id="field-errors" aria-invalid="true" aria-describedby="field-errors-error" />
			<FieldError id="field-errors-error" errors={[{ message: 'Too short.' }, { message: 'No digit.' }]} />
		</Field>
		<Field orientation="horizontal">
			<Checkbox id="field-checkbox" aria-describedby="field-checkbox-description" />
			<FieldContent>
				<FieldLabel for="field-checkbox">Subscribe</FieldLabel>
				<FieldDescription id="field-checkbox-description">Get the news by email.</FieldDescription>
			</FieldContent>
		</Field>
		<FieldLabel for="field-card">
			<Field orientation="horizontal">
				<FieldContent>
					<FieldTitle>Card</FieldTitle>
					<FieldDescription>A label around a whole field.</FieldDescription>
				</FieldContent>
				<Checkbox id="field-card" aria-label="Card" />
			</Field>
		</FieldLabel>
	</FieldGroup>
</FieldSet>
