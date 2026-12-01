<!-- A one-time code input of six digits in two groups with a separator, filled in, empty, invalid and disabled. -->
<script lang="ts">
	import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from '#lib/components/ui/input-otp/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';

	const fields = [
		{ id: 'filled', label: 'Filled', value: '123456' },
		{ id: 'empty', label: 'Empty', value: '' },
		{ id: 'invalid', label: 'Invalid', value: '12', invalid: true },
		{ id: 'disabled', label: 'Disabled', value: '1234', disabled: true }
	];
</script>

{#each fields as { id, label, value, invalid, disabled } (id)}
	<div class="flex flex-col gap-2">
		<Label for="input-otp-{id}">{label}</Label>
		<InputOTP inputId="input-otp-{id}" maxlength={6} {value} {disabled} aria-invalid={invalid ? 'true' : undefined}>
			{#snippet children({ cells })}
				<InputOTPGroup>
					{#each cells.slice(0, 3) as cell (cell)}
						<InputOTPSlot {cell} aria-invalid={invalid ? 'true' : undefined} />
					{/each}
				</InputOTPGroup>
				<InputOTPSeparator />
				<InputOTPGroup>
					{#each cells.slice(3) as cell (cell)}
						<InputOTPSlot {cell} aria-invalid={invalid ? 'true' : undefined} />
					{/each}
				</InputOTPGroup>
			{/snippet}
		</InputOTP>
	</div>
{/each}
