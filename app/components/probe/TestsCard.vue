<template>
	<div class="flex flex-col rounded-xl border border-surface-300 bg-white dark:border-dark-600 dark:bg-dark-800">
		<div class="flex items-center justify-between gap-2 border-b border-surface-300 py-1.5 pl-6 pr-3 dark:border-dark-600">
			<h3 class="font-bold text-dark-800 dark:text-bluegray-0">
				Tests
			</h3>

			<PeriodPicker
				v-model="selectedPeriodOption"
				:options="periodOptions"
				:trigger-label="period === 'past-year' ? 'Year' : 'Month'"
				accessibility-label="Tests period"
				subtle
			/>
		</div>

		<AsyncBlock class="flex min-h-[61.5rem] flex-col p-6 sm:min-h-[48.25rem]" :status="blockStatus">
			<div v-if="!totalTests" class="flex flex-1 items-center justify-center text-sm text-bluegray-500 dark:text-bluegray-300">
				No tests in this period
			</div>

			<div v-else class="flex flex-col gap-10">
				<ProbeTestsChart
					title="By type"
					:summary="formatTests(totalTests)"
					:labels="labels"
					:series="typeSeries"
					@axis-fit="axisWidth = $event"
				/>

				<ProbeTestsChart
					title="By outcome"
					:summary="outcomeSummary"
					:labels="labels"
					:series="outcomeSeries"
					:axis-width="axisWidth"
					empty-text="No tests of the selected types in this period"
					show-share
				>
					<template #actions>
						<div class="flex items-center gap-3 text-sm">
							Type:
							<MultiSelect
								:model-value="types"
								:options="typeOptions"
								option-label="label"
								option-value="value"
								:option-disabled="isTypeOptionDisabled"
								:show-toggle-all="false"
								class="w-32 md:w-56"
								:pt="{
									root: { class: 'h-9 text-sm' },
									label: { class: '!flex min-w-0 flex-1 items-center !py-0 !pl-3 !pr-0 !text-sm !leading-5' },
									dropdown: { class: 'h-full !w-9' },
									overlay: { class: '!rounded-md !shadow-md' },
									list: { class: '!p-1' },
									option: ({ context }) => ({
										class: [
											'!gap-3 !rounded-md !px-2',
											context.focused && !context.disabled ? '!bg-surface-100 dark:!bg-dark-600' : '!bg-transparent',
											{ '!text-surface-600 dark:!text-white/70': !context.selected },
										],
									}),
									optionLabel: { class: '!leading-normal' },
								}"
								:pt-options="{ mergeProps: true }"
								aria-label="Test types"
								@update:model-value="setTypes"
							>
								<template #value>
									<span class="truncate">{{ typesFiltered ? selectedTypesLabel : 'All' }}</span>
								</template>
							</MultiSelect>
						</div>
					</template>
				</ProbeTestsChart>
			</div>
		</AsyncBlock>
	</div>
</template>

<script setup lang="ts">
	import { useErrorToast } from '~/composables/useErrorToast';
	import { useProbeTestStatsFilters } from '~/composables/useProbeTestStatsFilters';
	import { useAppearance } from '~/store/appearance';
	import { formatNumber } from '~/utils/format-number';
	import { formatShare } from '~/utils/format-share';
	import { pluralize } from '~/utils/pluralize';
	import {
		getProbeTestStatsRange,
		groupProbeTestStats,
		PROBE_TEST_OUTCOME_SERIES,
		PROBE_TEST_OUTCOMES,
		PROBE_TEST_TYPE_SERIES,
		PROBE_TEST_TYPES,
		toProbeTestStatsApiPeriod,
		type ProbeTestStatsBucket,
		type ProbeTestType,
	} from '~/utils/probe-test-stats';

	const props = defineProps<{
		probeId: string;
	}>();

	const config = useRuntimeConfig();
	const appearance = useAppearance();

	const { period, periodOptions, setPeriod, types, typeOptions, setTypes } = useProbeTestStatsFilters();

	const axisWidth = ref<number>();

	const selectedPeriodOption = computed({
		get: () => periodOptions.find(option => option.value === period.value)!,
		set: option => setPeriod(option.value),
	});

	const { data: points, error, status, refresh } = await useLazyAsyncData(`probe-test-stats-${props.probeId}`, async (_nuxtApp, { signal }) => {
		const range = getProbeTestStatsRange(period.value, Date.now());

		const { stats } = await $fetch<{ stats: ProbeTestStatsBucket[] }>(`${config.public.gpApiUrl}/v1/probes/${props.probeId}/stats`, {
			query: { period: toProbeTestStatsApiPeriod(period.value) },
			credentials: 'include',
			signal,
		});

		return groupProbeTestStats(stats, range);
	}, {
		default: () => [],
	});

	// the `watch` option would wait for a pending request and then show its stale result; a refresh cancels it
	watch(period, () => refresh());

	const labels = computed(() => points.value.map(point => point.label));
	const typesFiltered = computed(() => types.value.length < PROBE_TEST_TYPES.length);
	const selectedTypesLabel = computed(() => types.value.map(type => PROBE_TEST_TYPE_SERIES[type].label).join(', '));

	const isTypeOptionDisabled = (option: { value: ProbeTestType }) => types.value.length === 1 && types.value[0] === option.value;

	const typeSeries = computed(() => PROBE_TEST_TYPES.map(testType => ({
		label: PROBE_TEST_TYPE_SERIES[testType].label,
		color: PROBE_TEST_TYPE_SERIES[testType].color[appearance.theme],
		data: points.value.map(point => PROBE_TEST_OUTCOMES.reduce((sum, outcome) => sum + point.tests[testType][outcome], 0)),
	})));

	const outcomeSeries = computed(() => PROBE_TEST_OUTCOMES.map(outcome => ({
		outcome,
		label: PROBE_TEST_OUTCOME_SERIES[outcome].label,
		color: PROBE_TEST_OUTCOME_SERIES[outcome].color[appearance.theme],
		data: points.value.map(point => types.value.reduce((sum, testType) => sum + point.tests[testType][outcome], 0)),
	})));

	const formatTests = (count: number) => `${formatNumber(count)} ${pluralize('test', count)}`;
	const sumSeries = (series: { data: number[] }[]) => series.reduce((sum, { data }) => sum + data.reduce((seriesSum, value) => seriesSum + value, 0), 0);

	const totalTests = computed(() => sumSeries(typeSeries.value));

	const blockStatus = computed(() => {
		if (status.value === 'error') {
			return 'error';
		}

		return status.value === 'pending' || status.value === 'idle' ? 'pending' : '';
	});

	const outcomeSummary = computed(() => {
		const selectedTests = sumSeries(outcomeSeries.value);

		if (!selectedTests) {
			return formatTests(selectedTests);
		}

		const finishedTests = sumSeries(outcomeSeries.value.filter(({ outcome }) => outcome === 'finished'));
		const finishedShare = `${formatShare(finishedTests, selectedTests)} finished`;

		return typesFiltered.value ? `${formatTests(selectedTests)} · ${finishedShare}` : finishedShare;
	});

	useErrorToast(error);
</script>
