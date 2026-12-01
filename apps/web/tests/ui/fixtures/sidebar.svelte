<!-- A collapsible sidebar with header, group, menu, sub-menu, badge, actions, skeleton, footer and rail, beside an inset holding the trigger. -->
<script lang="ts">
	import HomeIcon from '@lucide/svelte/icons/house';
	import InboxIcon from '@lucide/svelte/icons/inbox';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import {
		Sidebar,
		SidebarContent,
		SidebarFooter,
		SidebarGroup,
		SidebarGroupAction,
		SidebarGroupContent,
		SidebarGroupLabel,
		SidebarHeader,
		SidebarInput,
		SidebarInset,
		SidebarMenu,
		SidebarMenuAction,
		SidebarMenuBadge,
		SidebarMenuButton,
		SidebarMenuItem,
		SidebarMenuSkeleton,
		SidebarMenuSub,
		SidebarMenuSubButton,
		SidebarMenuSubItem,
		SidebarProvider,
		SidebarRail,
		SidebarSeparator,
		SidebarTrigger
	} from '#lib/components/ui/sidebar/index.ts';
</script>

<SidebarProvider>
	<Sidebar collapsible="icon">
		<SidebarHeader>
			<SidebarInput id="sidebar-search" aria-label="Search the sidebar" placeholder="Search" />
		</SidebarHeader>
		<SidebarSeparator />
		<SidebarContent>
			<SidebarGroup>
				<SidebarGroupLabel>Workspace</SidebarGroupLabel>
				<SidebarGroupAction aria-label="Add a project"><PlusIcon /></SidebarGroupAction>
				<SidebarGroupContent>
					<SidebarMenu>
						<SidebarMenuItem>
							<SidebarMenuButton isActive tooltipContent="Home">
								{#snippet child({ props })}
									<a {...props} href="#sidebar-home" aria-current="page"><HomeIcon /><span>Home</span></a>
								{/snippet}
							</SidebarMenuButton>
							<SidebarMenuAction aria-label="Home actions"><PlusIcon /></SidebarMenuAction>
							<SidebarMenuSub>
								<SidebarMenuSubItem>
									<SidebarMenuSubButton href="#sidebar-sub-one" isActive>First</SidebarMenuSubButton>
								</SidebarMenuSubItem>
								<SidebarMenuSubItem>
									<SidebarMenuSubButton href="#sidebar-sub-two" size="sm">Second</SidebarMenuSubButton>
								</SidebarMenuSubItem>
							</SidebarMenuSub>
						</SidebarMenuItem>
						<SidebarMenuItem>
							<SidebarMenuButton variant="outline" size="lg" tooltipContent="Inbox">
								<InboxIcon /><span>Inbox</span>
							</SidebarMenuButton>
							<SidebarMenuBadge>12</SidebarMenuBadge>
						</SidebarMenuItem>
						<SidebarMenuItem>
							<SidebarMenuButton size="sm" aria-disabled="true">Disabled</SidebarMenuButton>
						</SidebarMenuItem>
						<SidebarMenuItem><SidebarMenuSkeleton showIcon /></SidebarMenuItem>
					</SidebarMenu>
				</SidebarGroupContent>
			</SidebarGroup>
		</SidebarContent>
		<SidebarFooter>Signed in</SidebarFooter>
		<SidebarRail />
	</Sidebar>
	<SidebarInset>
		<header class="flex h-12 items-center gap-2 px-4">
			<SidebarTrigger />
			<h1 class="text-base font-medium">Page</h1>
		</header>
	</SidebarInset>
</SidebarProvider>
