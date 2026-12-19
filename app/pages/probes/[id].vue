<template>
	<div class="flex h-full flex-col p-6 pb-0">
		<div class="flex min-h-0 flex-1 flex-col gap-4">
			<div class="flex gap-2">
				<NuxtLink
					:to="probePageLink"
					class="mr-auto flex cursor-pointer items-center gap-2 focus-visible:rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-offset-2"
					aria-label="Go back to the list of probes"
				>
					<i class="pi pi-arrow-left text-bluegray-500 dark:text-bluegray-300"/>
					<span class="font-bold text-bluegray-500 dark:text-bluegray-300">Back to probes</span>
				</NuxtLink>

				<div v-if="probeDetails" class="flex items-center gap-1 rounded-full border border-surface-300 py-1 md:hidden dark:border-dark-600">
					<span v-tooltip.top="getOfflineDurationText(probeDetails)" class="flex items-center gap-2 pl-3">
						<i class="pi pi-circle-fill text-[8px]" :class="getProbeStatusColor(probeDetails)"/>

						<span class="font-bold text-bluegray-900 dark:text-bluegray-0">
							{{ getProbeStatusText(probeDetails) }}
						</span>
					</span>

					<span class="mx-1 rounded-full bg-surface-200 px-2 py-0.5 font-bold text-bluegray-900 dark:bg-dark-600 dark:text-bluegray-0">
						v{{ probeDetails.version }}
					</span>
				</div>
			</div>

			<div v-if="probeDetails" class="flex w-full flex-col items-center gap-4 sm:flex-row sm:flex-wrap">
				<ProbeNameInput :key="probeDetails.id" v-model:probe-details-updating="probeDetailsUpdating" v-model:probe="probeDetails"/>

				<div class="hidden items-center gap-1 rounded-full border border-surface-300 py-1 md:flex dark:border-dark-600">
					<span v-tooltip.top="getOfflineDurationText(probeDetails)" class="flex items-center gap-2 pl-3">
						<i class="pi pi-circle-fill text-[8px]" :class="getProbeStatusColor(probeDetails)"/>

						<span class="font-bold text-bluegray-900 dark:text-bluegray-0">
							{{ getProbeStatusText(probeDetails) }}
						</span>
					</span>

					<span class="mx-1 rounded-full bg-surface-200 px-2 py-0.5 font-bold text-bluegray-900 dark:bg-dark-600 dark:text-bluegray-0">
						v{{ probeDetails.version }}
					</span>
				</div>

				<div v-if="probeCreditsPerMonth" class="ml-auto flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-normal">
					<span class="whitespace-nowrap text-bluegray-900 dark:text-bluegray-0">
						Credits per month
					</span>

					<span class="flex h-[30px] items-center gap-2 rounded-md border border-surface-300 px-2 dark:border-dark-600">
						<NuxtIcon class="text-green-500" name="coin" aria-hidden="true"/>
						<span class="font-bold text-green-500">+{{ formatNumber(probeCreditsPerMonth) }}</span>
					</span>
				</div>
			</div>

			<show-more v-if="probeDetails" v-model:expanded="showMoreIps">
				<div
					class="flex flex-wrap content-start gap-2 rounded-xl bg-surface-100 p-4 dark:bg-dark-600"
				>
					<span class="flex h-[38px] w-full items-center whitespace-nowrap sm:w-auto">Primary IP:</span>
					<span class="relative flex h-9 items-center rounded-xl border border-surface-300 bg-white pl-3 pr-8 font-bold text-dark-800 dark:border-dark-600 dark:bg-dark-800 dark:text-bluegray-0">
						{{ probeDetails.ip }}
						<CopyButton :content="probeDetails.ip" class="!top-[7px] size-5 cursor-pointer [&>button]:!size-full [&>button]:!border-none [&>button]:!p-0"/>
					</span>

					<template v-if="probeDetails?.altIps?.length">
						<span class="flex h-[38px] w-full items-center whitespace-nowrap sm:w-auto">Alternative IPs:</span>
						<span
							v-for="(altIp, index) in limitIpsToShow()"
							:key="index"
							class="relative flex h-9 items-center rounded-xl border border-surface-300 bg-white pl-3 pr-8 font-bold text-dark-800 dark:border-dark-600 dark:bg-dark-800 dark:text-bluegray-0"
						>
							{{ altIp }}
							<CopyButton :content="altIp" class="!top-[7px] mb-px size-5 cursor-pointer [&>button]:!size-full [&>button]:!border-none [&>button]:!p-0"/>
						</span>
					</template>

					<button
						v-if="probeDetails.altIps.length > 1"
						:aria-label="showMoreIps ? 'Show fewer IPs' : 'Show more IPs'"
						class="flex h-[38px] w-28 cursor-pointer items-center justify-center font-bold text-bluegray-900 focus-visible:rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary dark:text-bluegray-0"
						@click="showMoreIps = !showMoreIps"
					>
						{{ showMoreIps ? 'Show less' : 'Show more' }}
					</button>
				</div>
			</show-more>

			<Message v-if="probeOrgNotSelected" severity="warn" icon="pi pi-exclamation-triangle" :pt="{ content: { class: 'flex items-center gap-2 px-3 py-2' }, text: { class: 'flex w-full flex-wrap items-center gap-2' } }">
				<span class="mr-auto">This probe belongs to the organization <b>{{ probeOrg!.name }}</b>, which is not in your “Switch account” menu. Add it to open the probe in that account.</span>
				<Button label="Add and switch" size="small" :loading="switching" :disabled="!!auth.impersonation" @click="addAndSwitch"/>
			</Message>

			<Message v-if="probeDetails?.isOutdated && probeDetails.hardwareDevice" severity="warn" icon="pi pi-exclamation-triangle">
				Your hardware probe is running an outdated firmware and we could not update it automatically. Please follow <NuxtLink class="font-semibold" to="https://github.com/jsdelivr/globalping-hwprobe#download-the-latest-firmware" target="_blank">our guide</NuxtLink> to update it manually.
			</Message>

			<Message v-else-if="probeDetails?.isOutdated && !probeDetails.hardwareDevice && !editingDisabled" severity="warn" icon="pi pi-exclamation-triangle">
				Your probe container is running an outdated software and we could not update it automatically. Please follow <NuxtLink class="font-semibold" to="#" @click="updateProbeDialog = true">our guide</NuxtLink> to update it manually.
			</Message>

			<Tabs v-if="probeDetails" :key="probeDetails.id" :value="activeTab" lazy class="flex min-h-0 flex-1 flex-col">
				<TabList ref="tabListRef" class="!border-b !border-surface-300 dark:!border-dark-600 [&_[data-pc-section='tablist']]:!border-none">
					<Tab
						v-for="tab in probeTabs"
						:key="tab.value"
						:value="tab.value"
						tabindex="0"
						class="border-none !px-4 !py-2 !text-[14px] !font-bold sm:!px-6"
						@click.capture="selectTab($event, tab.value)"
						@keydown.capture="selectTabWithKeyboard($event, tab.value)"
					>
						<NuxtIcon v-if="tab.svgIcon" :name="tab.svgIcon" class="pi mr-2 translate-y-px text-sm [&_svg]:inline-block [&_svg]:!align-text-bottom" filled aria-hidden="true"/>
						<i v-else :class="tab.icon" class="mr-2 translate-y-px text-sm" aria-hidden="true"/>
						{{ tab.label }}
					</Tab>
				</TabList>

				<TabPanels class="mt-6 flex min-h-0 flex-1 flex-col !bg-transparent !p-0">
					<TabPanel value="details" tabindex="-1">
						<ProbeTabDetails
							v-model:probe-details-updating="probeDetailsUpdating"
							v-model:probe="probeDetails"
							@restart="setActiveTab('logs')"
						/>
					</TabPanel>

					<TabPanel class="flex flex-col gap-6 pb-6" value="tests" tabindex="-1">
						<ProbeTestsCard :probe-id="probeDetails.id"/>
						<ProbeRecentTests :probe-id="probeDetails.id"/>
					</TabPanel>

					<TabPanel class="flex min-h-0 flex-1 flex-col" value="logs" tabindex="-1">
						<ProbeTabLogs :probe-id="probeDetails.id"/>
					</TabPanel>

					<TabPanel class="flex min-h-0 flex-1 flex-col" value="settings" tabindex="-1">
						<ProbeTabSettings
							v-model:probe-details-updating="probeDetailsUpdating"
							v-model:probe="probeDetails"
						/>
					</TabPanel>
				</TabPanels>
			</Tabs>
		</div>

		<GPDialog
			v-model:visible="updateProbeDialog"
			header="Update a probe"
			size="large"
		>
			<GpDialogContentUpdateProbe :account-id="probeAccountId ?? undefined"/>
		</GPDialog>
	</div>
</template>

<script setup lang="ts">
	import { readItem, aggregate } from '@directus/sdk';
	import type { ComponentPublicInstance } from 'vue';
	import { useErrorToast } from '~/composables/useErrorToast';
	import { PROBE_ACCOUNT_KEY, useProbeEditing } from '~/composables/useProbeEditing';
	import { useQueryTabs } from '~/composables/useQueryTabs';
	import { useAccount } from '~/store/account';
	import { useAuth } from '~/store/auth';
	import { formatNumber } from '~/utils/format-number';
	import { getOfflineDurationText, getProbeStatusColor, getProbeStatusText } from '~/utils/probe-status';
	import { sendErrorToast } from '~/utils/send-toast';

	const { $directus } = useNuxtApp();
	const route = useRoute();
	const router = useRouter();
	const auth = useAuth();
	const account = useAccount();
	const probeId = computed(() => route.params.id as string);
	const probeDetailsUpdating = ref(false);
	const updateProbeDialog = ref(false);
	const showMoreIps = ref(false);
	const windowSize = useWindowSize();
	const tabListRef = useTemplateRef<ComponentPublicInstance>('tabListRef');
	const probePageLink = ref('/probes');
	const probeTabs = [
		{ value: 'details', label: 'Details', svgIcon: 'radio' },
		{ value: 'tests', label: 'Tests', icon: 'pi pi-chart-bar' },
		{ value: 'logs', label: 'Logs', icon: 'pi pi-file' },
		{ value: 'settings', label: 'Settings', icon: 'pi pi-cog' },
	];
	const { activeTab, setActiveTab, selectTab, selectTabWithKeyboard } = useQueryTabs(probeTabs.map(({ value }) => value), 'details');

	const { data: probeDetails, error: probeDetailsError } = await useAsyncData(
		probeId,
		() => $directus.request<Probe>(readItem('gp_probes', probeId.value)),
	);

	const probeAccountId = computed(() => probeDetails.value?.account_id);
	provide(PROBE_ACCOUNT_KEY, probeAccountId);
	const probeOrg = computed(() => account.findAccount(probeAccountId.value));
	const probeOwnerGithubId = computed(() => probeOrg.value?.github_id ?? '');
	const probeOrgNotSelected = computed(() => {
		const orgId = probeOrg.value?.org_id;
		return !!orgId && !auth.adminMode && !auth.user.selected_orgs.includes(orgId);
	});
	const { disabled: editingDisabled } = useProbeEditing(probeAccountId);
	const switching = ref(false);

	// A link to a probe of another account opens it in that account.
	watch(probeOrg, (probeOrg) => {
		if (probeOrg && !auth.adminMode && probeOrg.id !== account.current.id && !probeOrgNotSelected.value) {
			account.switchTo(probeOrg.id).catch(sendErrorToast);
		}
	}, { immediate: true });

	const addAndSwitch = async () => {
		switching.value = true;

		try {
			const { id, org_id: orgId } = probeOrg.value!;
			await account.setSelected([ ...auth.user.selected_orgs, orgId! ]);
			await account.switchTo(id);
		} catch (e) {
			sendErrorToast(e);
			switching.value = false;
		}
	};

	watch(probeDetailsError, (newError) => {
		if (!newError) {
			return;
		}

		const fetchError = newError.cause as DashboardError;

		if (fetchError?.response?.status === 403) {
			return navigateTo('/probes');
		}

		sendErrorToast(fetchError);
	}, { deep: true, immediate: true });

	useHead(() => {
		return {
			title: probeDetails.value ? `Probe '${probeDetails.value.name || probeDetails.value.city}' -` : 'Probe -',
		};
	});

	watch(windowSize.width, () => {
		// @ts-expect-error small hack to fix the tab underline on resize: https://github.com/primefaces/primevue/issues/6310
		tabListRef.value?.updateInkBar();
	}, { flush: 'post' });

	// On a phone the tabs scroll sideways, so the active tab, e.g. one opened from a link, is scrolled into view.
	const scrollActiveTabIntoView = () => {
		tabListRef.value?.$el.querySelector('[data-p-active="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	};

	watch(activeTab, scrollActiveTabIntoView, { flush: 'post' });
	onMounted(scrollActiveTabIntoView);

	// HANDLE PRIMARY, ALT IPS
	const limitIpsToShow = () => {
		if (showMoreIps.value) {
			return probeDetails?.value?.altIps;
		}

		return probeDetails?.value?.altIps?.slice(0, 1) ?? [];
	};

	const probeCreditsKey = computed(() => `credits-${probeId.value}`);

	// HANDLE CREDITS
	const { data: probeCreditsPerMonth, error: creditsError } = await useAsyncData(
		probeCreditsKey,
		async () => {
			const id = probeDetails.value?.id;
			const githubId = probeOwnerGithubId.value;

			if (!id || (!auth.adminMode && !githubId)) {
				return [];
			}

			return $directus.request<{ sum: { amount: number }; adopted_probe: string }[]>(aggregate('gp_credits_additions', {
				query: {
					filter: {
						...!auth.adminMode && { github_id: { _eq: githubId } },
						adopted_probe: { _eq: id },
						date_created: { _gte: '$NOW(-30 day)' },
					},
				},
				groupBy: [ 'adopted_probe' ],
				aggregate: { sum: 'amount' },
			}));
		},
		{ watch: [ probeDetails, probeOwnerGithubId ], transform: data => data[0]?.sum.amount ?? 0 },
	);

	useErrorToast(creditsError);

	onMounted(() => {
		const prevPage = router.options.history.state.back;

		if (typeof prevPage === 'string' && prevPage?.startsWith('/probes?')) {
			probePageLink.value = prevPage;
		}
	});
</script>
