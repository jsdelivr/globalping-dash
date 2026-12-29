import { useCursorStream, type CursorPageRequest } from '~/composables/useCursorStream';
import { useProbeDataUrl } from '~/composables/useProbeDataUrl';
import type { ProbeTestListQuery } from '~/composables/useProbeTestListFilters';
import type { ProbeTestOutcome, ProbeTestType } from '~/utils/probe-test-stats';

const REFRESH_INTERVAL = 2000; // ms
const MAX_STORED_TESTS = 1000;

export type ProbeTest = {
	timestamp: string;
	measurementId: string;
	testId: number;
	testType: ProbeTestType;
	outcome: ProbeTestOutcome;
};

type ProbeTestsResponse = {
	tests: ProbeTest[];
	oldestCursor: string | null;
	liveCursor: string;
	hasOlder: boolean;
};

export type StoredProbeTest = ProbeTest & { _key: string };

interface ProbeTestStreamOptions {
	probeId: MaybeRefOrGetter<string>;
	filterQuery: MaybeRefOrGetter<ProbeTestListQuery>;
	filterUpdatePending: MaybeRefOrGetter<boolean>;
	followingLiveEdge: Ref<boolean>;
}

// A cursor is <epochMs>_<measurementId>, or <epochMs> for the start of that millisecond.
// The API orders measurement ids by their characters, as JavaScript compares them.
const compareTestCursors = (a: string, b: string) => {
	const [ aTime, aId = '' ] = a.split('_');
	const [ bTime, bId = '' ] = b.split('_');

	return Number(aTime) - Number(bTime) || (aId < bId ? -1 : aId > bId ? 1 : 0);
};

export const useProbeTestStream = ({
	probeId,
	filterQuery,
	filterUpdatePending,
	followingLiveEdge,
}: ProbeTestStreamOptions) => {
	const probeDataUrl = useProbeDataUrl();

	const fetchPage = async (request: CursorPageRequest, signal: AbortSignal) => {
		const response = await $fetch<ProbeTestsResponse>(`${probeDataUrl}/${toValue(probeId)}/tests`, {
			query: { ...toValue(filterQuery), ...request },
			credentials: 'include',
			signal,
		});

		return {
			// The API lists the newest tests first; the stream keeps them oldest first.
			items: response.tests.map((test): StoredProbeTest => ({ ...test, _key: `${test.measurementId}_${test.testId}` })).reverse(),
			firstCursor: response.oldestCursor,
			liveCursor: response.liveCursor,
			hasOlder: response.hasOlder,
		};
	};

	return useCursorStream({
		sourceId: probeId,
		fetchPage,
		compareCursors: compareTestCursors,
		maxStoredItems: MAX_STORED_TESTS,
		refreshInterval: REFRESH_INTERVAL,
		errorToasts: {
			live: [ 'Unable to load new tests', 'Live updates will retry automatically.' ],
			history: [ 'Unable to load older tests', 'Scroll to the bottom to retry.' ],
		},
		filterUpdatePending,
		followingLiveEdge,
	});
};
