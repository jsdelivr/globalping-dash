<template>
	<section ref="card" class="flex flex-col overflow-hidden rounded-xl border border-surface-300 bg-white dark:border-dark-600 dark:bg-dark-800">
		<div class="flex flex-wrap items-center gap-x-3 gap-y-2.5 border-b border-surface-300 p-3 sm:py-2 sm:pl-6 dark:border-dark-600">
			<h3 class="mr-auto pl-3 font-bold text-dark-800 sm:pl-0 dark:text-bluegray-0">
				Recent tests
			</h3>

			<div class="flex w-full flex-col gap-2 px-3 sm:w-auto sm:flex-row sm:gap-4 sm:px-0">
				<div v-for="filter in filters" :key="filter.id" class="flex items-center gap-2 text-sm">
					<label :for="filter.id" class="w-16 shrink-0 sm:w-auto">{{ filter.label }}:</label>
					<MultiSelect
						:model-value="filter.values"
						:input-id="filter.id"
						:options="filter.options"
						option-label="label"
						option-value="value"
						:option-disabled="filter.isOptionDisabled"
						:show-toggle-all="false"
						class="w-32 xl:w-40"
						:pt="{
							root: { class: 'h-9 text-sm' },
							label: { class: '!flex min-w-0 flex-1 items-center !py-0 !pl-3 !pr-0 !text-sm !leading-5' },
							dropdown: { class: 'h-full !w-9' },
						}"
						:pt-options="{ mergeProps: true }"
						@update:model-value="filter.set"
					>
						<template #value>
							<span class="truncate">{{ filter.selectedLabel }}</span>
						</template>
					</MultiSelect>
				</div>
			</div>
		</div>

		<span class="sr-only" role="status">{{ loading ? 'Loading tests' : '' }}</span>

		<div v-if="status === 'error'" class="flex flex-col items-center gap-3 p-6" role="alert">
			<AsyncBlockError class="w-full"/>
			<Button label="Try again" icon="pi pi-refresh" severity="secondary" outlined @click="refresh()"/>
		</div>

		<template v-else>
			<DataTable
				class="!rounded-none !border-0 max-md:hidden"
				table-class="table-fixed"
				:value="loading && !rows.length ? LOADING_ROWS : rows"
				data-key="key"
			>
				<Column header="Time" class="md:w-[26%]">
					<template #body="{ data }">
						<AsyncCell :loading="loading" preserve-height>
							<span class="whitespace-nowrap text-sm text-bluegray-900 dark:text-bluegray-0">{{ data.time }}</span>
						</AsyncCell>
					</template>
				</Column>

				<Column header="Type" class="md:w-[16%]">
					<template #body="{ data }">
						<AsyncCell :loading="loading" size="small" preserve-height>
							<span class="flex items-center gap-2 whitespace-nowrap">
								<span class="size-2.5 shrink-0 rounded-sm" :style="{ backgroundColor: typeColor(data.testType) }" aria-hidden="true"/>
								{{ PROBE_TEST_TYPE_SERIES[data.testType as ProbeTestType].label }}
							</span>
						</AsyncCell>
					</template>
				</Column>

				<Column header="Outcome" class="md:w-[22%]">
					<template #body="{ data }">
						<AsyncCell :loading="loading" preserve-height>
							<span class="flex items-center gap-2 whitespace-nowrap">
								<span class="size-2.5 shrink-0 rounded-full" :style="{ backgroundColor: outcomeColor(data.outcome) }" aria-hidden="true"/>
								{{ PROBE_TEST_OUTCOME_SERIES[data.outcome as ProbeTestOutcome].label }}
							</span>
						</AsyncCell>
					</template>
				</Column>

				<Column header="Measurement">
					<template #body="{ data }">
						<AsyncCell :loading="loading" preserve-height>
							<span class="relative inline-flex max-w-full items-center pr-9">
								<a
									class="truncate py-1 font-mono text-xs text-bluegray-900 underline decoration-bluegray-400 underline-offset-4 hover:decoration-bluegray-900 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary xl:text-[13px] dark:text-bluegray-0 dark:hover:decoration-bluegray-0"
									:href="getMeasurementUrl(data.measurementId)"
									:data-row-key="data.key"
									target="_blank"
									rel="noopener"
								>{{ data.measurementId }}</a>
								<CopyButton
									:content="data.measurementId"
									:accessibility-label="`Copy measurement ID ${data.measurementId}`"
									class="!right-0 !top-1/2 size-7 -translate-y-1/2 [&>button:hover]:!bg-bluegray-50 dark:[&>button:hover]:!bg-dark-700 [&>button]:!size-full [&>button]:!border-none [&>button]:!bg-transparent [&>button]:!p-0"
								/>
							</span>
						</AsyncCell>
					</template>
				</Column>

				<template #empty>
					<div class="flex flex-col items-center gap-3 p-8 text-center">
						<p class="text-sm text-bluegray-500 dark:text-bluegray-300">{{ emptyText }}</p>
						<Button v-if="filtersActive" label="Clear filters" severity="secondary" outlined @click="clearFilters"/>
					</div>
				</template>
			</DataTable>

			<div class="md:hidden">
				<AsyncBlockLoading v-if="loading && !rows.length"/>

				<ul v-else-if="rows.length" class="divide-y divide-surface-200 dark:divide-dark-600">
					<li v-for="row in rows" :key="row.key" class="px-6 py-3">
						<AsyncRow :loading="loading">
							<div class="flex flex-col gap-1.5">
								<div class="flex items-center justify-between gap-3 text-sm">
									<span class="flex items-center gap-2">
										<span class="size-2.5 shrink-0 rounded-full" :style="{ backgroundColor: outcomeColor(row.outcome) }" aria-hidden="true"/>
										{{ PROBE_TEST_OUTCOME_SERIES[row.outcome].label }}
									</span>
									<span class="shrink-0 text-xs text-bluegray-500 dark:text-bluegray-300">{{ row.time }}</span>
								</div>

								<div class="relative flex min-w-0 items-center justify-between gap-3 pr-8 text-sm">
									<span class="shrink-0 text-bluegray-500 dark:text-bluegray-300">{{ PROBE_TEST_TYPE_SERIES[row.testType].label }}</span>
									<a
										class="-my-1.5 block h-8 min-w-0 max-w-28 truncate font-mono text-xs leading-8 text-bluegray-900 underline decoration-bluegray-400 underline-offset-4 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary dark:text-bluegray-0"
										:href="getMeasurementUrl(row.measurementId)"
										:data-row-key="row.key"
										target="_blank"
										rel="noopener"
									>{{ row.measurementId }}</a>
									<CopyButton
										:content="row.measurementId"
										:accessibility-label="`Copy measurement ID ${row.measurementId}`"
										class="!-right-2 !top-1/2 size-8 -translate-y-1/2 [&>button:hover]:!bg-bluegray-50 dark:[&>button:hover]:!bg-dark-700 [&>button]:!size-full [&>button]:!border-none [&>button]:!bg-transparent [&>button]:!p-0"
									/>
								</div>
							</div>
						</AsyncRow>
					</li>
				</ul>

				<div v-else class="flex flex-col items-center gap-3 p-6 text-center">
					<p class="text-sm text-bluegray-500 dark:text-bluegray-300">{{ emptyText }}</p>
					<Button v-if="filtersActive" label="Clear filters" severity="secondary" outlined @click="clearFilters"/>
				</div>
			</div>

			<div v-if="lastPage?.hasOlder" class="flex flex-col items-center gap-2 border-t border-surface-300 p-4 dark:border-dark-600">
				<p v-if="olderTestsStatus === 'error'" class="text-sm text-bluegray-500 dark:text-bluegray-300" role="alert">
					Unable to load older tests.
				</p>
				<Button
					:label="olderTestsStatus === 'error' ? 'Try again' : 'Load older tests'"
					:icon="loadOlderIcon"
					:aria-busy="olderTestsStatus === 'pending'"
					severity="secondary"
					outlined
					@click="loadOlderTests"
				/>
			</div>
		</template>
	</section>
</template>

<script setup lang="ts">
	import { useErrorToast } from '~/composables/useErrorToast';
	import { useProbeDataUrl } from '~/composables/useProbeDataUrl';
	import { useProbeTestListFilters } from '~/composables/useProbeTestListFilters';
	import { useAppearance } from '~/store/appearance';
	import { formatRecentDateTime } from '~/utils/date-formatters';
	import { minDelay } from '~/utils/min-delay';
	import {
		PROBE_TEST_OUTCOME_SERIES,
		PROBE_TEST_OUTCOMES,
		PROBE_TEST_TYPE_SERIES,
		PROBE_TEST_TYPES,
		type ProbeTestOutcome,
		type ProbeTestType,
	} from '~/utils/probe-test-stats';
	import { isSoleSelected } from '~/utils/query-list';
	import { sendErrorToast } from '~/utils/send-toast';

	type ProbeTest = {
		timestamp: string;
		measurementId: string;
		testId: number;
		testType: ProbeTestType;
		outcome: ProbeTestOutcome;
	};

	type ProbeTestsPage = {
		tests: ProbeTest[];
		cursor: string | null;
		hasOlder: boolean;
	};

	type ProbeTestRow = Pick<ProbeTest, 'measurementId' | 'testType' | 'outcome'> & {
		key: string;
		time: string;
	};

	const LOADING_ROWS: ProbeTestRow[] = Array.from({ length: 10 }, (_, index) => ({
		key: `loading-${index}`,
		time: 'Today, 12:00:00 PM',
		measurementId: '0'.repeat(25),
		testType: 'ping',
		outcome: 'finished',
	}));

	const getTestKey = (test: ProbeTest) => `${test.measurementId}_${test.testId}`;

	const OUTCOME_OPTIONS = PROBE_TEST_OUTCOMES.map(value => ({ value, label: PROBE_TEST_OUTCOME_SERIES[value].label }));
	const TYPE_OPTIONS = PROBE_TEST_TYPES.map(value => ({ value, label: PROBE_TEST_TYPE_SERIES[value].label }));

	const getSelectedLabel = <T extends string>(values: T[], options: { value: T; label: string }[]) => {
		return values.length < options.length ? options.filter(option => values.includes(option.value)).map(option => option.label).join(', ') : 'All';
	};

	const props = defineProps<{
		probeId: string;
	}>();

	const config = useRuntimeConfig();
	const probeDataUrl = useProbeDataUrl();
	const appearance = useAppearance();

	const { outcomes, types, filtersActive, filterQuery, setOutcomes, setTypes, clearFilters } = useProbeTestListFilters();

	const olderPages = ref<ProbeTestsPage[]>([]);
	const olderTestsStatus = ref<'idle' | 'pending' | 'error'>('idle');
	let olderTestsController: AbortController | undefined;

	const card = useTemplateRef('card');

	const outcomeColor = (outcome: ProbeTestOutcome) => PROBE_TEST_OUTCOME_SERIES[outcome].color[appearance.theme];
	const typeColor = (type: ProbeTestType) => PROBE_TEST_TYPE_SERIES[type].color[appearance.theme];
	const getMeasurementUrl = (measurementId: string) => `${config.public.gpSiteUrl}/?measurement=${measurementId}`;

	const filters = computed(() => [
		{
			id: 'probe-test-outcomes',
			label: 'Outcome',
			values: outcomes.value,
			options: OUTCOME_OPTIONS,
			selectedLabel: getSelectedLabel(outcomes.value, OUTCOME_OPTIONS),
			isOptionDisabled: isSoleSelected(outcomes.value),
			set: setOutcomes,
		},
		{
			id: 'probe-test-types',
			label: 'Type',
			values: types.value,
			options: TYPE_OPTIONS,
			selectedLabel: getSelectedLabel(types.value, TYPE_OPTIONS),
			isOptionDisabled: isSoleSelected(types.value),
			set: setTypes,
		},
	]);

	const fetchTests = (before: string | undefined, signal: AbortSignal) => minDelay($fetch<ProbeTestsPage>(`${probeDataUrl}/${props.probeId}/tests`, {
		query: { ...filterQuery.value, before },
		credentials: 'include',
		signal,
	}));

	const { data: firstPage, error, status, refresh } = await useLazyAsyncData(`probe-tests-${props.probeId}`, (_nuxtApp, { signal }) => fetchTests(undefined, signal));

	// every first page reload (a filter change or a global data refresh) restarts paging from the newest page;
	// until it finishes, the loaded rows stay in place behind skeletons
	watch(status, (value, oldValue) => {
		if (value === 'pending') {
			olderTestsController?.abort();
			olderTestsStatus.value = 'idle';
		} else if (oldValue === 'pending') {
			olderPages.value = [];
		}
	});

	watch([ () => filterQuery.value.outcomes, () => filterQuery.value.types ], () => refresh());

	onUnmounted(() => olderTestsController?.abort());

	const loading = computed(() => status.value === 'pending' || status.value === 'idle');
	const lastPage = computed(() => olderPages.value.at(-1) ?? firstPage.value);

	const rows = computed<ProbeTestRow[]>(() => {
		const now = new Date();
		const tests = [ firstPage.value?.tests ?? [], ...olderPages.value.map(page => page.tests) ].flat();

		return tests.map(test => ({
			key: getTestKey(test),
			time: formatRecentDateTime(test.timestamp, now),
			measurementId: test.measurementId,
			testType: test.testType,
			outcome: test.outcome,
		}));
	});

	const emptyText = computed(() => {
		if (filtersActive.value) {
			return 'No tests match the active filters.';
		}

		return 'No tests in the last 3 days. Tests appear here as soon as this probe runs a measurement.';
	});

	const loadOlderIcon = computed(() => {
		if (olderTestsStatus.value === 'pending') {
			return 'pi pi-spin pi-spinner';
		}

		return olderTestsStatus.value === 'error' ? 'pi pi-refresh' : undefined;
	});

	// After keyboard paging, focus moves to the first new test, which takes the button's place below the earlier ones,
	// unless it has moved on meanwhile; when the button went away with the last page, the body has it.
	const focusFirstTest = (page: ProbeTestsPage, button: HTMLElement) => {
		const [ test ] = page.tests;

		if (!test || document.activeElement !== (button.isConnected ? button : document.body)) {
			return;
		}

		const links = card.value?.querySelectorAll<HTMLElement>(`[data-row-key="${getTestKey(test)}"]`) ?? [];
		[ ...links ].find(link => link.offsetParent)?.focus();
	};

	// the button stays enabled while pending or reloading, so it keeps keyboard focus
	const loadOlderTests = async (event: MouseEvent) => {
		if (olderTestsStatus.value === 'pending' || loading.value) {
			return;
		}

		// a click from the keyboard has no pointer clicks to count
		const keyboardButton = event.detail === 0 ? event.currentTarget as HTMLElement : undefined;
		const controller = new AbortController();
		olderTestsController = controller;
		olderTestsStatus.value = 'pending';

		try {
			const page = await fetchTests(lastPage.value!.cursor!, controller.signal);

			if (!controller.signal.aborted) {
				olderPages.value.push(page);
				olderTestsStatus.value = 'idle';

				if (keyboardButton) {
					await nextTick();
					focusFirstTest(page, keyboardButton);
				}
			}
		} catch (e) {
			if (!controller.signal.aborted) {
				olderTestsStatus.value = 'error';
				sendErrorToast(e);
			}
		}
	};

	useErrorToast(error);
</script>
