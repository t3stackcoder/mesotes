<!-- A questionnaire of single choices with descriptions and shortcuts, one of multiple choices, a text answer, and an invalid item with its error. -->
<script lang="ts">
	import {
		Questionnaire,
		QuestionnaireActions,
		QuestionnaireChoice,
		QuestionnaireChoiceDescription,
		QuestionnaireChoices,
		QuestionnaireDescription,
		QuestionnaireError,
		QuestionnaireInput,
		QuestionnaireItem,
		QuestionnaireNext,
		QuestionnairePrevious,
		QuestionnaireProgress,
		QuestionnaireSkip,
		QuestionnaireSubmit,
		QuestionnaireTitle
	} from '#lib/components/ui/questionnaire/index.ts';

	let item = $state('plan');
</script>

<Questionnaire bind:item shortcuts="numbers" aria-label="Single choice">
	<QuestionnaireProgress />
	<QuestionnaireItem name="plan" required>
		<QuestionnaireTitle>Which plan?</QuestionnaireTitle>
		<QuestionnaireDescription>Pick one.</QuestionnaireDescription>
		<QuestionnaireChoices>
			<QuestionnaireChoice value="solo">
				Solo
				<QuestionnaireChoiceDescription>For one person.</QuestionnaireChoiceDescription>
			</QuestionnaireChoice>
			<QuestionnaireChoice value="team">
				Team
				<QuestionnaireChoiceDescription>For a few.</QuestionnaireChoiceDescription>
			</QuestionnaireChoice>
			<QuestionnaireChoice value="company" disabled>Company</QuestionnaireChoice>
		</QuestionnaireChoices>
	</QuestionnaireItem>
	<QuestionnaireItem name="extras" multiple>
		<QuestionnaireTitle>Which extras?</QuestionnaireTitle>
		<QuestionnaireChoices>
			<QuestionnaireChoice value="backup" defaultChecked>Backup</QuestionnaireChoice>
			<QuestionnaireChoice value="support">Support</QuestionnaireChoice>
		</QuestionnaireChoices>
	</QuestionnaireItem>
	<QuestionnaireItem name="note">
		<QuestionnaireTitle>Anything else?</QuestionnaireTitle>
		<QuestionnaireInput aria-label="Anything else" />
	</QuestionnaireItem>
	<QuestionnaireActions>
		<QuestionnairePrevious>Back</QuestionnairePrevious>
		<QuestionnaireSkip>Skip</QuestionnaireSkip>
		<QuestionnaireNext>Next</QuestionnaireNext>
		<QuestionnaireSubmit>Send</QuestionnaireSubmit>
	</QuestionnaireActions>
</Questionnaire>

<Questionnaire aria-label="Invalid">
	<QuestionnaireItem name="email" invalid>
		<QuestionnaireTitle>Your email</QuestionnaireTitle>
		<QuestionnaireInput type="email" aria-label="Your email" aria-invalid="true" />
		<QuestionnaireError>That is not an email.</QuestionnaireError>
	</QuestionnaireItem>
	<QuestionnaireActions>
		<QuestionnaireSubmit>Send</QuestionnaireSubmit>
	</QuestionnaireActions>
</Questionnaire>

<Questionnaire aria-label="Disabled">
	<QuestionnaireItem name="color">
		<QuestionnaireTitle>Favourite colour</QuestionnaireTitle>
		<QuestionnaireInput aria-label="Favourite colour" disabled />
	</QuestionnaireItem>
</Questionnaire>
