<!-- A message from the assistant and one from the user, with an avatar, header, footer and bubbles, and one without an avatar. -->
<script lang="ts">
	import { Avatar, AvatarFallback } from '#lib/components/ui/avatar/index.ts';
	import { Bubble, BubbleContent } from '#lib/components/ui/bubble/index.ts';
	import {
		Message,
		MessageAvatar,
		MessageContent,
		MessageFooter,
		MessageGroup,
		MessageHeader
	} from '#lib/components/ui/message/index.ts';
</script>

<MessageGroup>
	<Message>
		<MessageAvatar>
			<Avatar><AvatarFallback>AI</AvatarFallback></Avatar>
		</MessageAvatar>
		<MessageContent>
			<MessageHeader>Assistant</MessageHeader>
			<Bubble variant="muted"><BubbleContent>How can I help?</BubbleContent></Bubble>
			<Bubble variant="muted"><BubbleContent>Ask me anything.</BubbleContent></Bubble>
			<MessageFooter>10:01</MessageFooter>
		</MessageContent>
	</Message>
	<Message align="end">
		<MessageAvatar>
			<Avatar><AvatarFallback>You</AvatarFallback></Avatar>
		</MessageAvatar>
		<MessageContent>
			<MessageHeader>You</MessageHeader>
			<Bubble><BubbleContent>Tell me about the weather.</BubbleContent></Bubble>
			<MessageFooter>10:02</MessageFooter>
		</MessageContent>
	</Message>
	<Message>
		<MessageContent>
			<Bubble variant="ghost"><BubbleContent>A reply without an avatar.</BubbleContent></Bubble>
		</MessageContent>
	</Message>
</MessageGroup>
