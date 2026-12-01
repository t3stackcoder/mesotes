<!-- A scroller holding messages, with its button to the end and its button to the start. -->
<script lang="ts">
	import { Bubble, BubbleContent } from '#lib/components/ui/bubble/index.ts';
	import { Message, MessageContent } from '#lib/components/ui/message/index.ts';
	import {
		MessageScroller,
		MessageScrollerButton,
		MessageScrollerContent,
		MessageScrollerItem,
		MessageScrollerProvider,
		MessageScrollerViewport
	} from '#lib/components/ui/message-scroller/index.ts';

	const messages = Array.from({ length: 12 }, (_, index) => index + 1);
</script>

<div class="h-72">
	<MessageScrollerProvider>
		<MessageScroller>
			<MessageScrollerViewport aria-label="Messages">
				<MessageScrollerContent>
					{#each messages as number (number)}
						<MessageScrollerItem scrollAnchor={number === messages.length}>
							<Message align={number % 2 ? 'start' : 'end'}>
								<MessageContent>
									<Bubble variant={number % 2 ? 'muted' : 'default'}>
										<BubbleContent>Message {number}</BubbleContent>
									</Bubble>
								</MessageContent>
							</Message>
						</MessageScrollerItem>
					{/each}
				</MessageScrollerContent>
			</MessageScrollerViewport>
			<MessageScrollerButton direction="start" />
			<MessageScrollerButton direction="end" />
		</MessageScroller>
	</MessageScrollerProvider>
</div>
