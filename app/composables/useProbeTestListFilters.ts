import debounce from 'lodash/debounce';
import { PROBE_TEST_OUTCOMES, PROBE_TEST_TYPES, type ProbeTestOutcome, type ProbeTestType } from '~/utils/probe-test-stats';
import { keepSoleSelected, parseQueryList, serializeQueryList } from '~/utils/query-list';

export const SEARCH_MAX_LENGTH = 32;

const OUTCOME_QUERY_KEY = 'recentTestsOutcome';
const TYPE_QUERY_KEY = 'recentTestsType';
const SEARCH_QUERY_KEY = 'recentTestsSearch';

export type ProbeTestListQuery = {
	outcomes: string | undefined;
	types: string | undefined;
	search: string | undefined;
};

const parseSearch = (value: unknown) => typeof value === 'string' ? value.slice(0, SEARCH_MAX_LENGTH) : '';

export const useProbeTestListFilters = () => {
	const route = useRoute();

	const appliedOutcomes = computed(() => parseQueryList(route.query[OUTCOME_QUERY_KEY], PROBE_TEST_OUTCOMES));
	const appliedTypes = computed(() => parseQueryList(route.query[TYPE_QUERY_KEY], PROBE_TEST_TYPES));
	const appliedSearch = computed(() => parseSearch(route.query[SEARCH_QUERY_KEY]));

	// The inputs show a change at once; the URL, and with it the request, follows 450 ms after the last change.
	const outcomes = ref(appliedOutcomes.value);
	const types = ref(appliedTypes.value);
	const search = ref(appliedSearch.value);
	const filterUpdatePending = ref(false);

	// A URL change from elsewhere, e.g. a jump back through the history, updates the inputs too,
	// unless they hold a change that is still waiting for its URL update.
	watch([ () => route.query[OUTCOME_QUERY_KEY], () => route.query[TYPE_QUERY_KEY], () => route.query[SEARCH_QUERY_KEY] ], () => {
		if (!filterUpdatePending.value) {
			outcomes.value = appliedOutcomes.value;
			types.value = appliedTypes.value;
			search.value = appliedSearch.value;
		}
	});

	const filterQuery = computed<ProbeTestListQuery>(() => ({
		outcomes: serializeQueryList(appliedOutcomes.value, PROBE_TEST_OUTCOMES),
		types: serializeQueryList(appliedTypes.value, PROBE_TEST_TYPES),
		search: appliedSearch.value || undefined,
	}));

	const filtersActive = computed(() => Object.values(filterQuery.value).some(value => value !== undefined));

	const updateQuery = () => {
		filterUpdatePending.value = false;

		return navigateTo({
			query: {
				...route.query,
				[OUTCOME_QUERY_KEY]: serializeQueryList(outcomes.value, PROBE_TEST_OUTCOMES),
				[TYPE_QUERY_KEY]: serializeQueryList(types.value, PROBE_TEST_TYPES),
				[SEARCH_QUERY_KEY]: search.value || undefined,
			},
		}, { replace: true });
	};

	const updateQueryDebounced = debounce(updateQuery, 450);

	const scheduleQueryUpdate = () => {
		filterUpdatePending.value = true;
		updateQueryDebounced();
	};

	const setOutcomes = (values: ProbeTestOutcome[]) => {
		outcomes.value = keepSoleSelected(values, outcomes.value, PROBE_TEST_OUTCOMES);
		scheduleQueryUpdate();
	};

	const setTypes = (values: ProbeTestType[]) => {
		types.value = keepSoleSelected(values, types.value, PROBE_TEST_TYPES);
		scheduleQueryUpdate();
	};

	const setSearch = (value: string) => {
		search.value = value;
		scheduleQueryUpdate();
	};

	const clearFilters = () => {
		updateQueryDebounced.cancel();
		outcomes.value = [ ...PROBE_TEST_OUTCOMES ];
		types.value = [ ...PROBE_TEST_TYPES ];
		search.value = '';
		updateQuery();
	};

	onUnmounted(() => {
		updateQueryDebounced.cancel();
	});

	return { outcomes, types, search, filterUpdatePending, filtersActive, filterQuery, setOutcomes, setTypes, setSearch, clearFilters };
};
