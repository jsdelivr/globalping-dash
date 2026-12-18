<template>
	<section class="flex flex-col overflow-hidden rounded-xl border border-surface-300 bg-white dark:border-dark-600 dark:bg-dark-800">
		<div class="flex flex-wrap items-center gap-x-3 gap-y-2.5 border-b border-surface-300 p-3 sm:py-2 sm:pl-6 dark:border-dark-600">
			<h3 class="mr-auto flex items-center gap-3 pl-3 font-bold text-dark-800 sm:pl-0 dark:text-bluegray-0">
				Recent tests
				<span v-if="loadedTests.length" class="flex items-center gap-1.5 text-xs font-normal text-bluegray-500 dark:text-bluegray-300">
					<span class="size-1.5 rounded-full" :class="live ? 'animate-pulse bg-green-500' : 'bg-bluegray-400'" aria-hidden="true"/>
					{{ live ? 'Live' : 'Paused' }}
				</span>
			</h3>

			<div class="flex w-full flex-col gap-2 px-3 sm:w-auto sm:flex-row sm:flex-wrap sm:gap-4 sm:px-0">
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
						class="w-full sm:w-32 xl:w-40"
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

				<div class="w-full sm:w-56">
					<label for="probe-test-search" class="sr-only">Search measurement IDs</label>
					<IconField class="h-9 w-full">
						<InputIcon class="pi pi-search !mt-0 -translate-y-1/2 text-sm"/>
						<InputText
							id="probe-test-search"
							:model-value="search"
							autocomplete="off"
							class="size-full !pb-[8.5px] text-sm"
							placeholder="Search measurement ID"
							:maxlength="SEARCH_MAX_LENGTH"
							@update:model-value="setSearch($event ?? '')"
						/>
					</IconField>
				</div>
			</div>
		</div>

		<span class="sr-only" role="status">{{ pending && (initialLoadPending || filterReplacementPending) ? 'Loading tests' : '' }}</span>

		<div v-if="loadFailed && (!loadedTests.length || filterReplacementPending)" class="mx-4 my-3 rounded-xl bg-surface-50 p-6 text-center dark:bg-dark-600">
			<p class="font-semibold">No data to show</p>
			<p class="mt-4">Unable to load recent tests. Retrying…</p>
		</div>

		<div
			v-else
			ref="testContainer"
			class="dark-scrollbar max-h-[30rem] overflow-y-auto"
			@scroll="onScrollThrottled"
		>
			<div role="table" aria-label="Recent tests" :aria-busy="pending" class="text-sm">
				<div role="rowgroup" class="sticky top-0 z-10 bg-white max-md:sr-only dark:bg-dark-800">
					<div role="row" :class="ROW_GRID_CLASS" class="border-b border-surface-300 font-semibold text-bluegray-900 dark:border-dark-600 dark:text-bluegray-0">
						<span role="columnheader" class="px-2 pb-2 pt-3 first:pl-6">Time</span>
						<span role="columnheader" class="px-2 pb-2 pt-3">Type</span>
						<span role="columnheader" class="px-2 pb-2 pt-3">Outcome</span>
						<span role="columnheader" class="px-2 pb-2 pt-3">Measurement</span>
					</div>
				</div>

				<div v-if="showLoadingRows" role="rowgroup">
					<div v-for="index in LOADING_ROW_COUNT" :key="index" role="row" :class="ROW_GRID_CLASS" class="border-b border-surface-200 last:border-b-0 dark:border-dark-600">
						<span v-for="cell in 4" :key="cell" role="cell" class="px-2 py-2.5 first:pl-6 max-md:px-6">
							<Skeleton class="max-w-32" height="1rem"/>
						</span>
					</div>
				</div>

				<div v-else role="rowgroup" :class="{ 'opacity-50 transition-opacity': filterReplacementPending }">
					<div
						v-for="test in rows"
						:key="test._key"
						role="row"
						:data-test-key="test._key"
						:class="ROW_GRID_CLASS"
						class="border-b border-surface-200 last:border-b-0 max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:px-6 max-md:py-2.5 dark:border-dark-600"
					>
						<span role="cell" class="whitespace-nowrap text-bluegray-900 max-md:order-2 max-md:text-xs max-md:text-bluegray-500 md:p-2 md:pl-6 dark:text-bluegray-0 max-md:dark:text-bluegray-300">
							{{ test.time }}
						</span>
						<span role="cell" class="flex items-center gap-2 whitespace-nowrap max-md:order-3 max-md:text-bluegray-500 md:p-2 max-md:dark:text-bluegray-300">
							<span class="size-2.5 shrink-0 rounded-sm" :style="{ backgroundColor: typeColor(test.testType) }" aria-hidden="true"/>
							{{ PROBE_TEST_TYPE_SERIES[test.testType].label }}
						</span>
						<span role="cell" class="flex items-center gap-2 whitespace-nowrap max-md:order-1 md:p-2">
							<span class="size-2.5 shrink-0 rounded-full" :style="{ backgroundColor: outcomeColor(test.outcome) }" aria-hidden="true"/>
							{{ PROBE_TEST_OUTCOME_SERIES[test.outcome].label }}
						</span>
						<span role="cell" class="min-w-0 max-md:order-4 max-md:justify-self-end md:px-2 md:py-1">
							<a
								class="group inline-flex max-w-full items-center gap-1.5 rounded-sm font-mono text-xs text-bluegray-900 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary max-md:max-w-36 xl:text-[13px] dark:text-bluegray-0"
								:href="getMeasurementUrl(test.measurementId)"
								target="_blank"
								rel="noopener"
							>
								<span class="truncate py-1 underline decoration-bluegray-400 underline-offset-4 group-hover:decoration-bluegray-900 dark:group-hover:decoration-bluegray-0">{{ test.measurementId }}</span>
								<i class="pi pi-external-link shrink-0 text-[10px] text-bluegray-500 dark:text-bluegray-300" aria-hidden="true"/>
							</a>
						</span>
					</div>
				</div>

				<div v-if="!showLoadingRows && !rows.length" class="flex flex-col items-center gap-3 p-8 text-center">
					<p class="text-sm text-bluegray-500 dark:text-bluegray-300">{{ emptyText }}</p>
					<Button v-if="filtersActive" label="Clear filters" severity="secondary" outlined @click="clearFilters"/>
				</div>

				<div v-if="historyLoadPending" class="flex justify-center border-t border-surface-200 py-3 dark:border-dark-600">
					<ProbeDotLoader/>
					<span class="sr-only">Loading older tests</span>
				</div>
			</div>
		</div>
	</section>
</template>

<script setup lang="ts">
	import { useProbeTestListFilters, SEARCH_MAX_LENGTH } from '~/composables/useProbeTestListFilters';
	import { useProbeTestStream } from '~/composables/useProbeTestStream';
	import { useProbeTestViewport } from '~/composables/useProbeTestViewport';
	import { useAppearance } from '~/store/appearance';
	import { formatRecentDateTime } from '~/utils/date-formatters';
	import {
		PROBE_TEST_OUTCOME_SERIES,
		PROBE_TEST_OUTCOMES,
		PROBE_TEST_TYPE_SERIES,
		PROBE_TEST_TYPES,
		type ProbeTestOutcome,
		type ProbeTestType,
	} from '~/utils/probe-test-stats';
	import { isSoleSelected } from '~/utils/query-list';

	const ROW_GRID_CLASS = 'grid md:grid-cols-[26%_16%_22%_minmax(0,1fr)] md:items-center';
	const LOADING_ROW_COUNT = 12;

	const OUTCOME_OPTIONS = PROBE_TEST_OUTCOMES.map(value => ({ value, label: PROBE_TEST_OUTCOME_SERIES[value].label }));
	const TYPE_OPTIONS = PROBE_TEST_TYPES.map(value => ({ value, label: PROBE_TEST_TYPE_SERIES[value].label }));

	const getSelectedLabel = <T extends string>(values: T[], options: { value: T; label: string }[]) => {
		return values.length < options.length ? options.filter(option => values.includes(option.value)).map(option => option.label).join(', ') : 'All';
	};

	const props = defineProps<{
		probeId: string;
	}>();

	const config = useRuntimeConfig();
	const appearance = useAppearance();

	const followingLiveEdge = ref(true);

	const { outcomes, types, search, filterUpdatePending, filtersActive, filterQuery, setOutcomes, setTypes, setSearch, clearFilters } = useProbeTestListFilters();

	const {
		items: loadedTests,
		pending,
		initialLoadPending,
		loadFailed,
		filterReplacementPending,
		historyLoadPending,
		detachedFromLiveEdge,
		canLoadOlder,
		liveRevision,
		onFiltersApplied,
		requestOlder,
		requestLatestBootstrap,
	} = useProbeTestStream({
		probeId: () => props.probeId,
		filterQuery,
		filterUpdatePending,
		followingLiveEdge,
	});

	const { testContainer, onScrollThrottled } = useProbeTestViewport({
		detachedFromLiveEdge,
		followingLiveEdge,
		canLoadOlder,
		requestOlder,
		requestLatestBootstrap,
		liveRevision,
	});

	// A filter only changes the URL once its input settles, so each URL change replaces the loaded tests.
	watch([ () => filterQuery.value.outcomes, () => filterQuery.value.types, () => filterQuery.value.search ], () => onFiltersApplied(true));

	const live = computed(() => followingLiveEdge.value && !detachedFromLiveEdge.value);
	const showLoadingRows = computed(() => initialLoadPending.value && !loadedTests.value.length);

	// The newest tests are listed first.
	const rows = computed(() => {
		const now = new Date();

		return loadedTests.value.slice().reverse().map(test => ({ ...test, time: formatRecentDateTime(test.timestamp, now) }));
	});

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

	const emptyText = computed(() => {
		if (filtersActive.value) {
			return 'No tests match the active filters.';
		}

		return 'No tests in the last 3 days. Tests appear here as soon as this probe runs a measurement.';
	});
</script>
