import { useCursorStream, type CursorPageRequest } from '~/composables/useCursorStream';
import { useProbeDataUrl } from '~/composables/useProbeDataUrl';
import type { ProbeLogFilter } from '~/composables/useProbeLogFilters';

const REFRESH_INTERVAL = 2000; // ms
const MAX_STORED_LOGS = 20_000;

// Log rows have no ID, so each one gets a local key that stays stable when API pages are added or removed.
export type StoredProbeLog = ProbeLog & { _key: number };

interface ProbeLogStreamOptions {
	probeId: MaybeRefOrGetter<string>;
	filter: MaybeRefOrGetter<ProbeLogFilter>;
	filterUpdatePending: MaybeRefOrGetter<boolean>;
	followingLiveTail: Ref<boolean>;
}

// Cursor values can be larger than JavaScript's safe integer range.
const compareLogIds = (a: string, b: string) => {
	const difference = BigInt(a) - BigInt(b);

	return difference > 0n ? 1 : difference < 0n ? -1 : 0;
};

export const useProbeLogStream = ({
	probeId,
	filter,
	filterUpdatePending,
	followingLiveTail,
}: ProbeLogStreamOptions) => {
	const probeDataUrl = useProbeDataUrl();
	let nextLogKey = 0;

	const buildFilterParams = () => {
		const params: Record<string, string> = {};
		const currentFilter = toValue(filter);

		if (currentFilter.scopes.length) {
			params.scopes = currentFilter.scopes.join(',');
		}

		if (currentFilter.search) {
			params.search = currentFilter.search;
		}

		return params;
	};

	const fetchPage = async (request: CursorPageRequest, signal: AbortSignal) => {
		const response = await $fetch<ProbeLogsResponse>(`${probeDataUrl}/${toValue(probeId)}/logs`, {
			params: { ...buildFilterParams(), ...request },
			credentials: 'include',
			signal,
		});

		return {
			items: response.logs.map((log): StoredProbeLog => ({ ...log, _key: nextLogKey++ })),
			firstCursor: response.firstId,
			liveCursor: response.lastId,
			hasOlder: response.hasOlder,
		};
	};

	return useCursorStream({
		sourceId: probeId,
		fetchPage,
		compareCursors: compareLogIds,
		maxStoredItems: MAX_STORED_LOGS,
		refreshInterval: REFRESH_INTERVAL,
		errorToasts: {
			live: [ 'Unable to load new logs', 'Live tail will retry automatically.' ],
			history: [ 'Unable to load older logs', 'Scroll to the top to retry.' ],
		},
		filterUpdatePending,
		followingLiveEdge: followingLiveTail,
	});
};
