import { MONTH_NAMES } from '~/constants/months';
import { FIRST_STATS_MONTH, PROBE_TEST_TYPE_SERIES, PROBE_TEST_TYPES, type ProbeTestStatsPeriod, type ProbeTestType } from '~/utils/probe-test-stats';
import { keepSoleSelected, parseQueryList, serializeQueryList } from '~/utils/query-list';

type PeriodOption = {
	label: string;
	value: ProbeTestStatsPeriod;
	withSeparator?: boolean;
	hint?: string;
};

const DEFAULT_PERIOD = 'past-month';
const CALENDAR_MONTHS = 12;

const TYPE_OPTIONS = PROBE_TEST_TYPES.map(type => ({ label: PROBE_TEST_TYPE_SERIES[type].label, value: type }));

export const useProbeTestStatsFilters = () => {
	const route = useRoute();
	const now = new Date();
	const firstStatsMonth = new Date(FIRST_STATS_MONTH);
	const yearAgo = Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), now.getUTCDate());
	const pastYearHint = yearAgo < FIRST_STATS_MONTH ? `Test data are available since ${MONTH_NAMES[firstStatsMonth.getUTCMonth()]} ${firstStatsMonth.getUTCFullYear()}.` : undefined;

	const periodOptions: PeriodOption[] = [
		{ label: 'Past month', value: 'past-month' },
		{ label: 'Past year', value: 'past-year', withSeparator: true, hint: pastYearHint },
	];

	for (let i = 1; i <= CALENDAR_MONTHS; i++) {
		const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
		const month = date.getUTCMonth();

		if (date.getTime() < FIRST_STATS_MONTH) {
			break;
		}

		periodOptions.push({
			label: `${MONTH_NAMES[month]} ${date.getUTCFullYear()}`,
			value: `${date.getUTCFullYear()}-${String(month + 1).padStart(2, '0')}` as ProbeTestStatsPeriod,
			withSeparator: month === 0,
		});
	}

	const period = computed(() => periodOptions.find(option => option.value === route.query.period)?.value ?? DEFAULT_PERIOD);

	const types = computed(() => parseQueryList(route.query.statisticsType, PROBE_TEST_TYPES));

	const updateQuery = (query: { period?: string; statisticsType?: string }) => navigateTo({
		query: {
			...route.query,
			...query,
		},
	}, { replace: true });

	const setPeriod = (value: ProbeTestStatsPeriod) => updateQuery({ period: value === DEFAULT_PERIOD ? undefined : value });

	const setTypes = (values: ProbeTestType[]) => updateQuery({ statisticsType: serializeQueryList(keepSoleSelected(values, types.value, PROBE_TEST_TYPES), PROBE_TEST_TYPES) });

	return { period, periodOptions, setPeriod, types, typeOptions: TYPE_OPTIONS, setTypes };
};
