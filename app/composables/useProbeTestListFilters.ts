import debounce from 'lodash/debounce';
import { PROBE_TEST_OUTCOMES, PROBE_TEST_TYPES, type ProbeTestOutcome, type ProbeTestType } from '~/utils/probe-test-stats';
import { keepSoleSelected, parseQueryList, serializeQueryList } from '~/utils/query-list';

const OUTCOME_QUERY_KEY = 'outcome';
const TYPE_QUERY_KEY = 'recentTestsType';

export const useProbeTestListFilters = () => {
	const route = useRoute();

	const appliedOutcomes = computed(() => parseQueryList(route.query[OUTCOME_QUERY_KEY], PROBE_TEST_OUTCOMES));
	const appliedTypes = computed(() => parseQueryList(route.query[TYPE_QUERY_KEY], PROBE_TEST_TYPES));

	// The dropdowns show a change at once; the URL, and with it the request, follows 450 ms after the last change.
	const outcomes = ref(appliedOutcomes.value);
	const types = ref(appliedTypes.value);
	let changeWaiting = false;

	// A URL change from elsewhere, e.g. a jump back through the history, updates the dropdowns too,
	// unless they hold a change that is still waiting for its URL update.
	watch([ () => route.query[OUTCOME_QUERY_KEY], () => route.query[TYPE_QUERY_KEY] ], () => {
		if (!changeWaiting) {
			outcomes.value = appliedOutcomes.value;
			types.value = appliedTypes.value;
		}
	});

	const filterQuery = computed(() => ({
		outcomes: serializeQueryList(appliedOutcomes.value, PROBE_TEST_OUTCOMES),
		types: serializeQueryList(appliedTypes.value, PROBE_TEST_TYPES),
	}));

	const filtersActive = computed(() => filterQuery.value.outcomes !== undefined || filterQuery.value.types !== undefined);

	const updateQuery = () => {
		changeWaiting = false;

		return navigateTo({
			query: {
				...route.query,
				[OUTCOME_QUERY_KEY]: serializeQueryList(outcomes.value, PROBE_TEST_OUTCOMES),
				[TYPE_QUERY_KEY]: serializeQueryList(types.value, PROBE_TEST_TYPES),
			},
		}, { replace: true });
	};

	const updateQueryDebounced = debounce(updateQuery, 450);

	const setOutcomes = (values: ProbeTestOutcome[]) => {
		outcomes.value = keepSoleSelected(values, outcomes.value, PROBE_TEST_OUTCOMES);
		changeWaiting = true;
		updateQueryDebounced();
	};

	const setTypes = (values: ProbeTestType[]) => {
		types.value = keepSoleSelected(values, types.value, PROBE_TEST_TYPES);
		changeWaiting = true;
		updateQueryDebounced();
	};

	const clearFilters = () => {
		updateQueryDebounced.cancel();
		outcomes.value = [ ...PROBE_TEST_OUTCOMES ];
		types.value = [ ...PROBE_TEST_TYPES ];
		updateQuery();
	};

	onUnmounted(() => {
		updateQueryDebounced.cancel();
	});

	return { outcomes, types, filtersActive, filterQuery, setOutcomes, setTypes, clearFilters };
};
