import { MONTH_NAMES } from '~/constants/months';
import { FIRST_STATS_MONTH, PROBE_TEST_TYPE_SERIES, PROBE_TEST_TYPES, type ProbeTestStatsPeriod, type ProbeTestType } from '~/utils/probe-test-stats';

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

	const types = computed(() => {
		const queryTypes = typeof route.query.type === 'string' ? route.query.type.split(',') : [];

		if (!queryTypes.length || !queryTypes.every(type => PROBE_TEST_TYPES.includes(type as ProbeTestType))) {
			return [ ...PROBE_TEST_TYPES ];
		}

		return PROBE_TEST_TYPES.filter(type => queryTypes.includes(type));
	});

	const updateQuery = (query: { period?: string; type?: string }) => navigateTo({
		query: {
			...route.query,
			...query,
		},
	});

	const setPeriod = (value: ProbeTestStatsPeriod) => updateQuery({ period: value === DEFAULT_PERIOD ? undefined : value });

	const setTypes = (values: ProbeTestType[]) => updateQuery({
		type: values.length === PROBE_TEST_TYPES.length ? undefined : PROBE_TEST_TYPES.filter(type => values.includes(type)).join(','),
	});

	return { period, periodOptions, setPeriod, types, typeOptions: TYPE_OPTIONS, setTypes };
};
