<template>
	<section class="grid grid-cols-[256px_auto] grid-rows-[56px_auto] max-lg:grid-cols-1">
		<template v-if="account.canManageProbes">
			<PopupUnadoptedProbeDetected/>
			<PopupLocalNetworkAccess/>
		</template>
		<Toast class="max-[440px]:left-5 max-[440px]:w-auto"/>

		<header class="col-span-2 flex items-center border-b bg-dark-800 px-6 py-3 text-surface-0 max-lg:pr-3 max-sm:pl-4 max-sm:pr-2">
			<NuxtLink to="/">
				<img class="h-6" src="~/assets/images/gp-logo-white.svg" alt="Globalping logo">
			</NuxtLink>
			<NuxtLink to="https://www.jsdelivr.com/" class="m-2 mr-auto text-xs text-bluegray-600 no-underline hover:underline">by jsDelivr</NuxtLink>

			<div class="flex min-w-0 items-center max-lg:hidden">
				<NuxtLink v-if="!auth.adminMode && !auth.impersonation" class="ml-6 text-surface-0 no-underline hover:underline" to="https://www.jsdelivr.com/" target="_blank">
					<i class="pi pi-external-link text-bluegray-300"/>
					<span class="m-2">jsDelivr</span>
				</NuxtLink>
				<NuxtLink v-if="!auth.adminMode && !auth.impersonation" class="ml-6 text-surface-0 no-underline hover:underline" to="https://globalping.io" target="_blank">
					<i class="pi pi-external-link text-bluegray-300"/>
					<span class="m-2">Globalping</span>
				</NuxtLink>
				<p class="mx-6 shrink-0 whitespace-nowrap">Account tier: <span class="rounded-full bg-[#35425A] px-3 py-2 font-semibold">{{ capitalize(account.current.user_type) }}</span></p>
				<div v-if="auth.isAdmin" class="mr-2 flex items-center gap-2">
					<Button
						class="relative text-surface-0 hover:bg-transparent"
						:class="{ '!bg-[#35425A]': auth.adminMode || auth.impersonation }"
						text
						rounded
						aria-label="Admin Panel"
						@click="toggleAdminPanel"
					>
						<i class="pi pi-user-edit text-[1.3rem]"/>
						<span v-if="auth.adminMode" class="text-sm font-bold">Admin Mode</span>
						<span v-if="auth.impersonation" class="text-sm font-bold">Impersonating {{ auth.impersonation.github_username }}</span>
					</Button>
				</div>
				<Button class="relative mr-4 text-surface-0 hover:bg-transparent" text rounded aria-label="Notifications" @click="toggleNotifications">
					<i class="pi pi-bell text-[1.3rem]"/>
					<i v-if="inboxNotificationIds.length" class="pi pi-circle-fill absolute right-3 top-1 text-[0.4rem] text-primary"/>
				</Button>
				<Button
					class="flex items-center !bg-[#29374c] !py-1.5 !pl-2 !pr-3 text-surface-0 hover:!bg-[#35425A]"
					text
					rounded
					aria-label="Profile"
					@click="toggleProfile"
				>
					<AccountAvatar
						:github-id="account.current.github_id"
						:icon="account.current.org_id ? 'pi pi-building' : 'pi pi-user'"
						class="-mr-0.5 size-6 rounded-full text-[1.1rem]"
					/>
					<p class="max-w-48 truncate font-semibold xl:max-w-64">{{ account.current.name }}<span v-if="account.current.org_id" class="ml-1 font-normal opacity-70">({{ account.personal.name }})</span></p>
					<i class="pi pi-chevron-down" style="font-size: .7rem;"/>
				</Button>
				<TieredMenu
					ref="profilePanel"
					:model="items"
					class="!left-auto !right-6"
					:pt="{
						itemContent: ({ context }) => ({ class: { 'bg-surface-200 dark:bg-dark-600': context.focused } }),
						submenu: { class: '!left-auto !right-full w-max rounded-md max-w-[calc(100vw-100%-48px)]', 'aria-label': 'Switch account', 'aria-labelledby': undefined },
					}"
					:pt-options="{ mergeProps: true }"
					auto-display
					popup
				>
					<template #item="{ item, props, hasSubmenu }">
						<router-link v-if="item.route" v-slot="{ href, navigate }" :to="item.route" custom>
							<a v-ripple :href="href" v-bind="props.action" @click="navigate">
								<span :class="item.icon"/>
								<span class="ml-2">{{ item.label }}</span>
							</a>
						</router-link>
						<a
							v-else
							v-ripple
							:href="item.url"
							:target="item.target"
							v-bind="props.action">
							<AccountAvatar v-if="item.key" :github-id="item.githubId" :icon="item.icon" class="size-5 rounded-full" :class="{ 'text-primary': item.active }"/>
							<span v-else :class="item.icon" class="w-3.5 shrink-0 text-center !text-xs"/>
							<span class="ml-2 min-w-0 grow truncate" :class="{ 'font-bold text-primary': item.active }" :title="typeof item.label === 'string' ? item.label : undefined">{{ item.label }}</span>
							<Tag v-if="item.badge" class="ml-6 h-[21px] shrink-0 bg-surface-100 !py-0 font-normal text-bluegray-600 dark:border-white/15 dark:bg-transparent dark:text-bluegray-300" severity="secondary" :value="item.badge"/>
							<i v-if="hasSubmenu" class="pi pi-angle-right ml-4 text-xs"/>
						</a>
					</template>
				</TieredMenu>
			</div>

			<GPDialog v-model:visible="manageAccountsDialog" header="Manage accounts" size="large">
				<GpDialogContentManageAccounts/>
			</GPDialog>

			<div class="hidden max-lg:flex">
				<Button class="relative mr-4 text-surface-0 hover:bg-transparent" text aria-label="Notifications" @click="toggleNotifications">
					<i class="pi pi-bell text-[1.3rem]"/>
					<i v-if="inboxNotificationIds.length" class="pi pi-circle-fill absolute right-3 top-1 text-[0.4rem] text-primary"/>
				</Button>
				<Button class="text-[1.5rem] text-surface-0 hover:bg-transparent" icon="pi pi-bars" aria-label="Menu" text @click="mobileSidebar = true"/>
				<Drawer v-model:visible="mobileSidebar" class="mobile-nav border bg-surface-100 pt-4">
					<template #header>
						<div class="mr-2 flex min-w-0 flex-1 items-center gap-3" data-pc-section="title">
							<AccountAvatar
								:github-id="account.current.github_id"
								:icon="account.current.org_id ? 'pi pi-building' : 'pi pi-user'"
								class="size-8 rounded-full text-[1.1rem] ring-1 ring-black/10 dark:ring-white/15"
							/>
							<div class="min-w-0">
								<p class="truncate text-lg font-semibold leading-tight">{{ account.current.name }}</p>
								<p v-if="account.current.org_id" class="truncate text-sm leading-tight opacity-70">{{ account.personal.name }}</p>
							</div>
						</div>
					</template>

					<NuxtLink active-class="active" class="sidebar-link" to="/" @click="mobileSidebar = false"><i class="pi pi-home sidebar-link-icon"/>Overview</NuxtLink>
					<NuxtLink active-class="active" class="sidebar-link" :class="{'active': $route.path.startsWith('/probes')}" to="/probes" @click="mobileSidebar = false"><NuxtIcon class="pi sidebar-link-icon" name="probe"/>Probes</NuxtLink>
					<NuxtLink active-class="active" class="sidebar-link" to="/credits" @click="mobileSidebar = false"><NuxtIcon class="pi sidebar-link-icon" name="coin"/>Credits</NuxtLink>
					<NuxtLink active-class="active" class="sidebar-link" to="/tokens" @click="mobileSidebar = false"><i class="pi pi-database sidebar-link-icon"/>Tokens</NuxtLink>
					<NuxtLink v-if="auth.isAdmin && auth.adminMode" active-class="active" class="sidebar-link" to="/sponsors" @click="mobileSidebar = false">
						<i class="pi pi-users sidebar-link-icon"/>Sponsors<i class="pi pi-shield ml-auto pr-4 text-xs text-bluegray-400" aria-hidden="true"/>
					</NuxtLink>
					<NuxtLink active-class="active" class="sidebar-link" :to="settingsRoute" @click="mobileSidebar = false"><i class="pi pi-cog sidebar-link-icon"/>Settings</NuxtLink>
					<div v-if="!auth.adminMode" class="my-2 flex flex-col border-y py-2">
						<p class="px-4 py-2 text-sm font-bold text-bluegray-500">Switch account</p>
						<button v-for="item in accountOptions" :key="item.key" class="sidebar-link" :class="{ 'font-bold !text-primary': item.active }" @click="item.command(); mobileSidebar = false">
							<AccountAvatar
								:github-id="item.githubId"
								:icon="item.icon"
								class="sidebar-link-icon rounded-full"
								:class="{ '!text-primary': item.active, '!text-sm': item.key === 'manage-accounts' }"
							/>
							<span class="w-0 grow truncate text-left" :title="item.label">{{ item.label }}</span>
							<Tag v-if="item.badge" class="ml-6 shrink-0 bg-surface-0 font-normal text-bluegray-600 dark:border-white/15 dark:bg-transparent dark:text-bluegray-300 dark:[[data-p-selected=true]_&]:border-transparent dark:[[data-p-selected=true]_&]:bg-surface-0 dark:[[data-p-selected=true]_&]:text-primary-700" severity="secondary" :value="item.badge"/>
						</button>
					</div>
					<button active-class="active" class="sidebar-link" @click="auth.logout"><i class="pi pi-sign-out sidebar-link-icon !text-sm" aria-hidden="true"/>Sign out</button>
					<div class="flex flex-col border-t pt-2">
						<NuxtLink class="sidebar-link" to="https://www.jsdelivr.com/" target="_blank">
							<i class="pi pi-external-link sidebar-link-icon !text-sm" aria-hidden="true"/>jsDelivr
						</NuxtLink>
						<NuxtLink class="sidebar-link" to="https://globalping.io" target="_blank">
							<i class="pi pi-external-link sidebar-link-icon !text-sm" aria-hidden="true"/>Globalping
						</NuxtLink>
					</div>

					<div v-if="auth.isAdmin" class="mb-2 mt-4 flex flex-col gap-4 border-b pb-4">
						<AdminPanel/>
					</div>

					<div v-if="!isSponsor" class="mt-8 rounded-xl border bg-surface-0 p-6 dark:border-dark-400 dark:bg-dark-500">
						<p class="mb-2 font-bold">Sponsorship</p>
						<p class="mb-6">Support the development of our products by becoming a sponsor.</p>
						<NuxtLink to="https://github.com/sponsors/jsdelivr" tabindex="-1" target="_blank" rel="noopener">
							<Button label="Become a Sponsor" severity="contrast"/>
						</NuxtLink>
					</div>
				</Drawer>
			</div>
			<Popover
				ref="notificationsPanel"
				class="absolute !ml-4 !mt-2 !overflow-hidden !rounded-xl bg-surface-0 dark:bg-main-bg"
				:pt:content="{ class: 'flex items-center !rounded-xl border dark:border-table-border'}"
			>
				<div class="relative flex w-[calc(100vw-32px)] flex-col gap-6 rounded-xl p-4 sm:w-[38rem] sm:p-6">
					<div class="flex flex-col items-center justify-between gap-y-2 sm:h-10 sm:flex-row">
						<h1 class="text-lg font-bold leading-6">Your notifications</h1>
						<span
							v-if="inboxNotificationIds.length"
							class="rounded-full bg-primary px-2 py-1 text-sm font-bold leading-[17px] text-bluegray-0 sm:ml-2 sm:mr-auto"
						>
							{{ formatNumber(inboxNotificationIds.length) }} unread
						</span>
						<Button
							v-if="inboxNotificationIds.length"
							:disabled="auth.adminMode || !!auth.impersonation"
							severity="secondary"
							outlined
							label="Mark all as read"
							icon="pi pi-check-circle text-lg"
							@click="markAllNotificationsAsRead()"
						/>
						<Button
							class="!absolute right-2 top-2 sm:hidden"
							severity="secondary"
							text
							rounded
							icon="pi pi-times"
							aria-label="Close notifications"
							@click="toggleNotifications"
						/>
					</div>

					<Accordion
						v-if="headerNotifications.length"
						class="box-border flex w-full flex-col gap-y-2"
					>
						<AccordionPanel
							v-for="notification in headerNotifications"
							:key="notification.id"
							:value="notification.id"
							class="!rounded-xl border-none bg-surface-50 !p-0 !pb-4 dark:!border dark:!border-solid dark:!border-table-border dark:bg-dark-800"
							:class="{ 'bg-gradient-to-r from-[rgba(244,252,247,1)] to-[rgba(229,252,246,1)] dark:!bg-dark-700 dark:bg-none': notification.status === 'inbox' }"
							@click="!auth.adminMode && !auth.impersonation && markNotificationsAsRead(notification.status === 'inbox' ? [ notification.id ] : [])"
						>
							<AccordionHeader
								class="relative -mb-4 !p-4 !pr-8 text-left [&[aria-expanded='true']>i]:rotate-90"
								:pt="{ toggleIcon: '!hidden' }"
							>
								<div class="flex flex-col !items-start gap-y-1">
									<span
										class="text-sm font-semibold leading-5 text-[#4b5563] dark:!text-dark-0"
										:class="{ '!text-bluegray-900 dark:!text-bluegray-0': notification.status === 'inbox' }"
									>
										<template v-if="notification.status === 'inbox'">
											{{ notification.subject.slice(0, notification.subject.lastIndexOf(' ') + 1) }}<span class="whitespace-nowrap">{{ notification.subject.slice(notification.subject.lastIndexOf(' ') + 1) }}<span class="mb-px ml-2 inline-block size-2 rounded-full bg-primary-500"/></span>
										</template>
										<template v-else>{{ notification.subject }}</template>
									</span>

									<span class="text-sm font-normal leading-4 text-bluegray-500">
										{{ formatDateTime(notification.timestamp) }}
									</span>
								</div>

								<i class="pi pi-chevron-right duration-400 absolute right-4 top-[19px] text-bluegray-900 transition-all ease-in-out dark:!text-dark-0"/>
							</AccordionHeader>

							<AccordionContent
								class="z-0 overflow-hidden px-4 py-0 font-normal leading-[18px] text-bluegray-900"
								:pt="{content: '!p-0 !pt-2 text-sm font-normal leading-[18px] text-bluegray-900 overflow-hidden dark:text-bluegray-0'}"
							>
								<!-- eslint-disable-next-line vue/no-v-html -->
								<span v-if="notification.message" v-interpolation class="[&_a]:font-semibold [&_a]:text-primary [&_p:last-child]:mb-0 [&_p]:mb-[18px] [&_p_strong]:break-all [&_ul:last-child]:mb-0 [&_ul]:my-[18px] [&_ul]:list-disc [&_ul]:pl-6" v-html="notification.message"/>
							</AccordionContent>
						</AccordionPanel>
					</Accordion>

					<p v-else class="w-80 p-4">No notifications</p>

					<NuxtLink
						to="/notifications"
						class="ps-4 font-bold leading-4 text-primary"
						@click="toggleNotifications"
					>
						Go to Notifications page
					</NuxtLink>
				</div>
			</Popover>
		</header>

		<aside class="flex flex-col border-r bg-surface-100 p-4 max-lg:hidden dark:bg-dark-700">
			<NuxtLink active-class="active" class="sidebar-link" to="/"><i class="pi pi-home sidebar-link-icon"/>Overview</NuxtLink>
			<NuxtLink active-class="active" class="sidebar-link" :class="{'active': $route.path.startsWith('/probes')}" to="/probes"><NuxtIcon class="pi sidebar-link-icon" name="probe"/>Probes</NuxtLink>
			<NuxtLink active-class="active" class="sidebar-link" to="/credits"><NuxtIcon class="pi sidebar-link-icon" name="coin"/>Credits</NuxtLink>
			<NuxtLink active-class="active" class="sidebar-link" to="/tokens"><i class="pi pi-database sidebar-link-icon"/>Tokens</NuxtLink>
			<NuxtLink v-if="auth.isAdmin && auth.adminMode" active-class="active" class="sidebar-link" to="/sponsors">
				<i class="pi pi-users sidebar-link-icon"/>Sponsors<i class="pi pi-shield ml-auto pr-4 text-xs text-bluegray-400" aria-hidden="true"/>
			</NuxtLink>
			<div v-if="!isSponsor" class="mt-auto rounded-xl border bg-surface-0 p-6 dark:border-dark-400 dark:bg-dark-500">
				<p class="mb-2 font-bold">Sponsorship</p>
				<p class="mb-6">Support the development of our products by becoming a sponsor.</p>
				<NuxtLink to="https://github.com/sponsors/jsdelivr" tabindex="-1" target="_blank" rel="noopener">
					<Button label="Become a Sponsor" severity="contrast"/>
				</NuxtLink>
			</div>
		</aside>

		<div ref="content" class="overflow-auto">
			<div class="mx-auto h-full max-w-[1664px]">
				<slot/>
			</div>
		</div>
		<NavigationGuard ref="navigationGuard"/>
		<OnboardingDialog/>
		<Popover
			ref="adminPanel"
			class="absolute !ml-4 !mt-2 !overflow-hidden !rounded-xl bg-[var(--p-surface-0)] dark:bg-[var(--main-bg)]"
			:pt:content="{ class: 'flex items-center !rounded-xl border dark:border-[var(--table-border)]'}"
		>
			<AdminPanel class="max-w-[20rem]"/>
		</Popover>
	</section>
</template>

<script lang="ts" setup>
	import { defaults } from 'chart.js';
	import capitalize from 'lodash/capitalize';
	import { useAccountAvatarUrl } from '~/composables/useAccountAvatarUrl';
	import { useNotifications } from '~/composables/useNotifications';
	import { useAccount } from '~/store/account';
	import { useAppearance } from '~/store/appearance';
	import { useAuth } from '~/store/auth';
	import { formatDateTime } from '~/utils/date-formatters';
	import { formatNumber } from '~/utils/format-number';
	import { sendErrorToast } from '~/utils/send-toast';

	const auth = useAuth();
	const account = useAccount();
	const appearance = useAppearance();
	const { headerNotifications, inboxNotificationIds, markNotificationsAsRead, markAllNotificationsAsRead, updateHeaderNotifications } = useNotifications();

	const isFormDirty = ref(false);
	provide('form-dirty', isFormDirty);

	const content = ref<HTMLElement>();
	const route = useRoute();

	// Pages scroll inside this container rather than the window, so the router's scroll reset doesn't reach it.
	watch(() => route.path, () => content.value?.scrollTo({ top: 0 }));

	useHead({
		meta: [
			{ name: 'theme-color', content: appearance.theme === 'light' ? '#ffffff' : '#17233a' },
		],
	});

	// ADMIN
	const adminPanel = ref();
	const toggleAdminPanel = async (event: Event) => {
		adminPanel.value.toggle(event);
	};

	// NOTIFICATIONS
	const notificationsPanel = ref();
	const toggleNotifications = async (event: Event) => {
		notificationsPanel.value.toggle(event);
	};

	updateHeaderNotifications();

	// NOTIFICATIONS END

	// PROFILE

	const settingsRoute = computed(() => account.canManageOrg ? '/settings?tab=organization' : '/settings');
	const manageAccountsDialog = ref(false);
	const navigationGuard = ref();

	// The switch is saved before the reload, so unsaved changes must be confirmed first.
	const switchAccount = async (accountId: string | null) => {
		if (accountId !== account.activeId && await navigationGuard.value.confirmLeave()) {
			// A probe page would switch back to the account of its probe.
			if (route.name === 'probes-id') {
				await navigateTo('/probes');
			}

			await account.switchTo(accountId);
		}
	};

	const accountOptions = computed(() => [
		{
			key: 'personal',
			label: account.personal.name,
			badge: 'Personal',
			githubId: account.personal.github_id,
			icon: 'pi pi-user',
			active: !account.current.org_id,
			command: () => switchAccount(null).catch(sendErrorToast),
		},
		...account.selectedOrgs.map(membership => ({
			key: membership.org.account,
			label: membership.org.name,
			badge: capitalize(membership.role),
			githubId: membership.org.github_id,
			icon: 'pi pi-building',
			active: membership.org.account === account.current.id,
			command: () => switchAccount(membership.org.account).catch(sendErrorToast),
		})),
		{
			key: 'manage-accounts',
			label: 'Manage accounts',
			githubId: undefined,
			active: false,
			badge: undefined,
			icon: 'pi pi-sliders-h',
			command: () => { manageAccountsDialog.value = true; },
		},
	]);

	const getAvatarUrl = useAccountAvatarUrl();

	onMounted(() => {
		if (auth.adminMode) {
			return;
		}

		for (const { active, githubId } of accountOptions.value) {
			const url = getAvatarUrl(githubId);

			if (!active && url) {
				const image = new Image();
				image.fetchPriority = 'low';
				image.src = url;
			}
		}
	});

	const items = computed(() => [
		{
			label: 'Settings',
			icon: 'pi pi-cog',
			route: settingsRoute.value,
		},
		...auth.adminMode ? [] : [
			{
				label: 'Switch account',
				icon: 'pi pi-arrow-right-arrow-left',
				items: accountOptions.value,
			},
		],
		{
			separator: true,
		},
		{
			label: 'Sign out',
			icon: 'pi pi-sign-out',
			command: auth.logout,
		},
	]);

	const profilePanel = ref();
	const toggleProfile = async (event: Event) => {
		profilePanel.value.toggle(event);
	};

	const isSponsor = computed(() => account.current.user_type === 'sponsor' || account.current.user_type === 'special');

	// PROFILE END

	const mobileSidebar = ref(false);

	const documentStyle = getComputedStyle(document.documentElement);

	// DEFAULT CHART STYLES
	defaults.font = {
		family: documentStyle.getPropertyValue('font-family'),
		weight: 500,
		size: 10.5,
	};
	// DEFAULT CHART STYLES END
</script>

<style scoped>
	.sidebar-link {
		position: relative;
		height: 40px;
		width: 100%;
		padding: 4px;
		margin-bottom: 8px;
		border-radius: 6px;
		text-decoration: none;
		border: 1px solid transparent;
		display: flex;
		align-items: center;
		box-sizing: border-box;
	}

	.sidebar-link-icon {
		@apply pl-4 pr-3 text-lg text-bluegray-400;
	}

	.mobile-nav .sidebar-link-icon {
		@apply ml-4 mr-2.5 inline-flex size-5 shrink-0 items-center justify-center p-0;
	}

	.dark .sidebar-link {
		color: var(--p-surface-0);
	}

	.sidebar-link.active {
		background: var(--p-surface-0);
		font-weight: 600;
		border: 1px solid var(--p-surface-300);
	}

	.dark .sidebar-link.active {
		background: var(--dark-500);
		border-color: var(--dark-400);
	}

	.sidebar-link.active .pi {
		color: var(--main-900);
	}

	.sidebar-link.active:before {
		content: "";
		background: var(--p-primary-color);
		border-radius: 5px;
		position: absolute;
		left: 5px;
		top: 7px;
		bottom: 7px;
		width: 3px;
	}

	.sidebar-link:hover {
		background: var(--p-surface-0);
		border: 1px solid var(--p-surface-300);
	}

	.dark .sidebar-link:hover {
		background: var(--dark-500);
		border-color: var(--dark-400);
	}
</style>
