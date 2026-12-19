import { sendToast } from '~/utils/send-toast';

const REQUEST_TIMEOUT = 15_000; // ms

// The key stays stable while the item stays loaded; rows use it for Vue and scroll anchoring.
export type CursorStreamItem = { _key: string | number };

// One API page: the cursor of its oldest item continues history, and the live cursor is where the next live read starts.
export interface CursorPage<T extends CursorStreamItem> {
	items: T[];
	firstCursor: string | null;
	liveCursor: string | null;
	hasOlder: boolean;
}

export interface CursorPageRequest {
	after?: string;
	before?: string;
}

// A response-time snapshot protects visible rows and restores their position after an update.
export interface CursorStreamHistorySnapshot {
	visibleKeys: CursorStreamItem['_key'][];
	restore: (addedCount: number) => void;
}

export type CaptureCursorStreamHistoryViewport = () => CursorStreamHistorySnapshot;

// A bootstrap replaces the cache, live adds newer items, and history adds older items.
type RequestKind = 'bootstrap' | 'live' | 'history';

interface Chunk<T> {
	// Keep each API page together so we can trim complete pages and retain their history cursor.
	items: T[];
	firstCursor: string | null;
}

interface ActiveRequest {
	controller: AbortController;
	kind: RequestKind;
}

interface CursorStreamOptions<T extends CursorStreamItem> {
	sourceId: MaybeRefOrGetter<string>;
	fetchPage: (request: CursorPageRequest, signal: AbortSignal) => Promise<CursorPage<T>>;
	compareCursors: (a: string, b: string) => number;
	maxStoredItems: number;
	refreshInterval: number;
	errorToasts: Record<'live' | 'history', [ summary: string, detail: string ]>;
	filterUpdatePending: MaybeRefOrGetter<boolean>;
	followingLiveEdge: Ref<boolean>;
}

export const useCursorStream = <T extends CursorStreamItem>({
	sourceId,
	fetchPage,
	compareCursors,
	maxStoredItems,
	refreshInterval,
	errorToasts,
	filterUpdatePending,
	followingLiveEdge,
}: CursorStreamOptions<T>) => {
	const refreshTimeout = ref<ReturnType<typeof setTimeout>>();
	// Immutable pages are ordered oldest to newest; replace the array to update the cache.
	const chunks = shallowRef<Chunk<T>[]>([]);
	const liveCursor = ref<string | null>(null);
	const initialLoadPending = ref(true);
	const pending = ref(false);
	const loadFailed = ref(false);
	const filterReplacementPending = ref(false);
	const historyLoadPending = ref(false);
	const historyLoadFailed = ref(false);
	const hasOlderItems = ref(false);
	// A detached cache no longer contains the real newest items and needs a fresh bootstrap.
	const detachedFromLiveEdge = ref(false);
	// The viewport watches this counter to know when it should move to the live edge.
	const liveRevision = ref(0);

	// Only one API request may run at a time. The flags below remember what should run next.
	let activeRequest: ActiveRequest | undefined;
	let queuedHistoryCapture: CaptureCursorStreamHistoryViewport | undefined;
	// A bootstrap does not use the live cursor and replaces the current cache.
	let needsBootstrap = true;
	// Queue a return to the live edge when another request is active.
	let returnToLiveRequested = false;

	const items = computed(() => chunks.value.flatMap(chunk => chunk.items));
	const itemCount = computed(() => items.value.length);

	// Do not mix a history request with filters that are about to change.
	const canLoadOlder = computed(() => hasOlderItems.value
		&& !filterReplacementPending.value
		&& !toValue(filterUpdatePending)
		&& oldestStoredCursor() !== null);

	const getItemCount = (list: Chunk<T>[]) => list.reduce((count, chunk) => count + chunk.items.length, 0);

	const createChunk = (page: CursorPage<T>): Chunk<T> | null => {
		if (!page.items.length) {
			return null;
		}

		return {
			items: page.items,
			firstCursor: page.firstCursor,
		};
	};

	// Live reads may return items again; drop the loaded copies so each item appears once, in its new place.
	const withoutItems = (list: Chunk<T>[], keys: Set<T['_key']>) => {
		if (!list.some(chunk => chunk.items.some(item => keys.has(item._key)))) {
			return list;
		}

		return list
			.map(chunk => ({ ...chunk, items: chunk.items.filter(item => !keys.has(item._key)) }))
			.filter(chunk => chunk.items.length);
	};

	// Live updates keep the newest pages, so discard old pages when the cache is full.
	const trimOldestChunks = (list: Chunk<T>[]) => {
		const retained = [ ...list ];
		let count = getItemCount(retained);
		let evicted = false;

		while (count > maxStoredItems && retained.length) {
			count -= retained.shift()!.items.length;
			evicted = true;
		}

		return { chunks: retained, evicted };
	};

	// History keeps the oldest pages, so discard new pages when the cache is full.
	const trimNewestChunks = (list: Chunk<T>[]) => {
		const retained = [ ...list ];
		const evictedChunks: Chunk<T>[] = [];
		let count = getItemCount(retained);

		while (count > maxStoredItems && retained.length) {
			const chunk = retained.pop()!;
			count -= chunk.items.length;
			evictedChunks.push(chunk);
		}

		return { chunks: retained, evictedChunks };
	};

	const abortActiveRequest = () => {
		if (!activeRequest) {
			return;
		}

		const request = activeRequest;
		activeRequest = undefined;
		request.controller.abort();
		pending.value = false;

		if (request.kind === 'history') {
			historyLoadPending.value = false;
		}
	};

	function scheduleRefresh () {
		clearTimeout(refreshTimeout.value);

		// Poll only while following the live edge and connected to the newest data.
		// A filter replacement discards the loaded items, so it retries wherever the view is.
		if (((!followingLiveEdge.value || detachedFromLiveEdge.value) && !returnToLiveRequested && !filterReplacementPending.value)
			|| activeRequest) {
			return;
		}

		refreshTimeout.value = setTimeout(() => {
			// avoid polling with stale filters; reschedule in case the debounced update applies no change.
			if (toValue(filterUpdatePending)) {
				scheduleRefresh();
				return;
			}

			void refresh();
		}, refreshInterval);
	}

	// All request types share one slot so their responses cannot race each other.
	const beginRequest = (kind: RequestKind) => {
		if (activeRequest) {
			return null;
		}

		const request: ActiveRequest = {
			controller: new AbortController(),
			kind,
		};

		activeRequest = request;
		pending.value = true;

		if (kind === 'history') {
			historyLoadPending.value = true;
		}

		return request;
	};

	const isRequestCurrent = (request: ActiveRequest) => {
		return activeRequest === request && !request.controller.signal.aborted;
	};

	function finishRequest (request: ActiveRequest) {
		if (activeRequest !== request) {
			return;
		}

		activeRequest = undefined;
		pending.value = false;

		if (request.kind === 'history') {
			historyLoadPending.value = false;
		} else {
			initialLoadPending.value = false;
		}

		arbitrateNextRequest(request.kind);
	}

	// Pick the next queued action after the current request finishes.
	function arbitrateNextRequest (completedRequestKind?: RequestKind) {
		if (activeRequest) {
			return;
		}

		if (returnToLiveRequested) {
			// A queued return starts immediately, while a failed return bootstrap retries on the normal interval.
			if (completedRequestKind === 'bootstrap') {
				scheduleRefresh();
			} else {
				void refresh();
			}

			return;
		}

		if (queuedHistoryCapture && canLoadOlder.value) {
			const captureViewport = queuedHistoryCapture;
			queuedHistoryCapture = undefined;

			void loadOlder(captureViewport);
			return;
		}

		queuedHistoryCapture = undefined;
		scheduleRefresh();
	}

	const requestPage = async (request: ActiveRequest, pageRequest: CursorPageRequest) => {
		const requestTimeout = setTimeout(() => request.controller.abort(), REQUEST_TIMEOUT);

		try {
			return await fetchPage(pageRequest, request.controller.signal);
		} finally {
			clearTimeout(requestTimeout);
		}
	};

	const isExclusiveRange = (after: string, before: string) => compareCursors(before, after) > 0;

	const isCursorWithinExclusiveRange = (cursor: string, after: string, before: string) => {
		return compareCursors(cursor, after) > 0 && compareCursors(cursor, before) < 0;
	};

	// A busy source can produce more than one API page between polls. Fetch the missing pages now.
	const collectLiveChunks = async (request: ActiveRequest, page: CursorPage<T>, after: string) => {
		const tailChunk = createChunk(page);
		const collected = tailChunk ? [ tailChunk ] : [];
		let collectedCount = tailChunk?.items.length ?? 0;
		let recoveryCapped = false;
		let currentPage = page;

		while (currentPage.hasOlder) {
			const before = currentPage.firstCursor;

			if (!before || !isExclusiveRange(after, before)) {
				throw new Error('Invalid live overflow range.');
			}

			if (collectedCount >= maxStoredItems) {
				// Stop recovery at the cache limit instead of starting an unbounded request chain.
				recoveryCapped = true;
				break;
			}

			const boundedPage = await requestPage(request, { after, before });

			if (!isRequestCurrent(request)) {
				throw new DOMException('Request aborted.', 'AbortError');
			}

			const recoveredChunk = createChunk(boundedPage);

			if (recoveredChunk) {
				collected.unshift(recoveredChunk);
				collectedCount += recoveredChunk.items.length;
			}

			if (boundedPage.hasOlder
				&& (!boundedPage.firstCursor || !isCursorWithinExclusiveRange(boundedPage.firstCursor, after, before))) {
				throw new Error('Live overflow recovery made no progress.');
			}

			currentPage = boundedPage;
		}

		return { chunks: collected, recoveryCapped };
	};

	// A bootstrap is a fresh latest snapshot, so it replaces every cached page.
	const commitBootstrap = (page: CursorPage<T>) => {
		const chunk = createChunk(page);

		chunks.value = chunk ? [ chunk ] : [];
		liveCursor.value = page.liveCursor;
		hasOlderItems.value = Boolean(chunk) && page.hasOlder;
		detachedFromLiveEdge.value = false;
		followingLiveEdge.value = true;
		needsBootstrap = false;
		returnToLiveRequested = false;
		filterReplacementPending.value = false;
		historyLoadFailed.value = false;
		liveRevision.value++;
	};

	// Keep the current view still, but remember that its newest item is no longer the real live edge.
	const detachFromLiveEdge = (page: CursorPage<T>) => {
		if (page.liveCursor !== null) {
			liveCursor.value = page.liveCursor;
		}

		detachedFromLiveEdge.value = true;
		followingLiveEdge.value = false;
		needsBootstrap = true;
		clearTimeout(refreshTimeout.value);
	};

	// Merge polled pages without losing the user's place or growing the cache forever.
	const commitLive = (page: CursorPage<T>, collected: { chunks: Chunk<T>[]; recoveryCapped: boolean }) => {
		const wasFollowingLiveEdge = followingLiveEdge.value && !detachedFromLiveEdge.value;
		const incomingCount = getItemCount(collected.chunks);

		if (page.liveCursor !== null) {
			liveCursor.value = page.liveCursor;
		}

		if (!incomingCount) {
			return;
		}

		const retainedChunks = withoutItems(chunks.value, new Set(collected.chunks.flatMap(chunk => chunk.items.map(item => item._key))));

		if (!wasFollowingLiveEdge && (collected.recoveryCapped || getItemCount(retainedChunks) + incomingCount > maxStoredItems)) {
			// Do not evict the history the user is reading just to add newer items.
			detachFromLiveEdge(page);
			return;
		}

		if (collected.recoveryCapped) {
			const retained = trimOldestChunks(collected.chunks);

			chunks.value = retained.chunks;
			hasOlderItems.value = true;
		} else {
			const combined = [ ...retainedChunks, ...collected.chunks ];

			if (wasFollowingLiveEdge) {
				const retained = trimOldestChunks(combined);

				chunks.value = retained.chunks;

				if (retained.evicted) {
					hasOlderItems.value = true;
				}
			} else {
				chunks.value = combined;
			}
		}

		if (wasFollowingLiveEdge) {
			followingLiveEdge.value = true;
			liveRevision.value++;
		}
	};

	// Load a fresh snapshot when needed; otherwise continue from the live cursor.
	async function refresh () {
		if (toValue(filterUpdatePending)
			|| activeRequest
			|| (!followingLiveEdge.value && !returnToLiveRequested && !filterReplacementPending.value)) {
			return;
		}

		if (detachedFromLiveEdge.value && !returnToLiveRequested) {
			return;
		}

		const bootstrap = needsBootstrap || detachedFromLiveEdge.value || liveCursor.value === null;
		const request = beginRequest(bootstrap ? 'bootstrap' : 'live');

		if (!request) {
			return;
		}

		const after = bootstrap ? null : liveCursor.value;

		try {
			const page = await requestPage(request, after === null ? {} : { after });

			if (!isRequestCurrent(request)) {
				return;
			}

			if (after === null) {
				loadFailed.value = false;
				commitBootstrap(page);
			} else {
				const collected = await collectLiveChunks(request, page, after);

				if (!isRequestCurrent(request)) {
					return;
				}

				loadFailed.value = false;
				commitLive(page, collected);
			}
		} catch {
			if (activeRequest === request) {
				if (itemCount.value && !filterReplacementPending.value && !loadFailed.value) {
					sendToast('error', ...errorToasts.live);
				}

				loadFailed.value = true;
			}
		} finally {
			finishRequest(request);
		}
	}

	function oldestStoredCursor () {
		return chunks.value[0]?.firstCursor ?? null;
	}

	function requestOlder (captureViewport: CaptureCursorStreamHistoryViewport) {
		if (!canLoadOlder.value) {
			return;
		}

		if (activeRequest) {
			// Remember one history request and start it when the current request releases the slot.
			if (activeRequest.kind !== 'history' && !queuedHistoryCapture) {
				queuedHistoryCapture = captureViewport;
			}

			return;
		}

		void loadOlder(captureViewport);
	}

	async function loadOlder (captureViewport: CaptureCursorStreamHistoryViewport) {
		if (!canLoadOlder.value || activeRequest) {
			return;
		}

		clearTimeout(refreshTimeout.value);
		queuedHistoryCapture = undefined;
		const before = oldestStoredCursor();

		if (!before) {
			return;
		}

		const request = beginRequest('history');

		if (!request) {
			return;
		}

		try {
			const page = await requestPage(request, { before });

			if (!isRequestCurrent(request)) {
				return;
			}

			historyLoadFailed.value = false;
			const chunk = createChunk(page);

			if (chunk) {
				const retained = trimNewestChunks([ chunk, ...chunks.value ]);
				const snapshot = captureViewport();

				if (retained.evictedChunks.length) {
					const visibleKeys = new Set(snapshot.visibleKeys);

					// The user may have scrolled into newer pages while this request was in flight.
					// Keep the cache and cursor intact so history can be retried when they return to the oldest items.
					if (retained.evictedChunks.some(evicted => evicted.items.some(item => visibleKeys.has(item._key)))) {
						// Queue the loader removal before restoring the unchanged viewport.
						finishRequest(request);
						snapshot.restore(0);
						return;
					}
				}

				chunks.value = retained.chunks;

				if (retained.evictedChunks.length) {
					// We removed newer pages to keep history, so this cache is no longer at the live edge.
					detachedFromLiveEdge.value = true;
					needsBootstrap = true;
					clearTimeout(refreshTimeout.value);
				}

				snapshot.restore(chunk.items.length);
			}

			hasOlderItems.value = Boolean(chunk) && page.hasOlder;
		} catch {
			if (activeRequest === request) {
				if (!historyLoadFailed.value) {
					sendToast('error', ...errorToasts.history);
				}

				historyLoadFailed.value = true;
			}
		} finally {
			finishRequest(request);
		}
	}

	// Clear every request and queued action before changing the stream's meaning.
	const invalidateRequests = () => {
		abortActiveRequest();
		clearTimeout(refreshTimeout.value);
		pending.value = false;
		historyLoadPending.value = false;
		queuedHistoryCapture = undefined;
		returnToLiveRequested = false;
	};

	// Keep the old items visible while the new filtered snapshot loads.
	const resetForFilterReplacement = () => {
		invalidateRequests();
		loadFailed.value = false;
		historyLoadFailed.value = false;
		liveCursor.value = null;
		filterReplacementPending.value = true;
		hasOlderItems.value = false;
		detachedFromLiveEdge.value = false;
		followingLiveEdge.value = true;
		needsBootstrap = true;
		initialLoadPending.value = itemCount.value === 0;
	};

	// Items from another source must never remain visible during the next load.
	const resetForSource = () => {
		invalidateRequests();
		chunks.value = [];
		liveCursor.value = null;
		initialLoadPending.value = true;
		loadFailed.value = false;
		filterReplacementPending.value = false;
		historyLoadFailed.value = false;
		hasOlderItems.value = false;
		detachedFromLiveEdge.value = false;
		followingLiveEdge.value = true;
		needsBootstrap = true;

		if (!toValue(filterUpdatePending)) {
			void refresh();
		}
	};

	// The viewport calls this after reaching the live edge of a detached cache.
	const requestLatestBootstrap = () => {
		needsBootstrap = true;
		returnToLiveRequested = true;

		if (!activeRequest) {
			void refresh();
		}
	};

	// A real filter change needs a replacement snapshot; an unchanged one may only resume pending work.
	const onFiltersApplied = (changed: boolean) => {
		if (changed) {
			resetForFilterReplacement();
		}

		if (changed || needsBootstrap) {
			void refresh();
		}
	};

	// Load immediately and restart polling when scrolling back near the live edge.
	watch(followingLiveEdge, (isFollowing) => {
		clearTimeout(refreshTimeout.value);

		if (isFollowing && !toValue(filterUpdatePending)) {
			void refresh();
		}
	}, { flush: 'sync', immediate: true });

	// A filter update that settles without a change starts no request, so restart polling it held back.
	watch(() => toValue(filterUpdatePending), (updatePending) => {
		if (!updatePending) {
			scheduleRefresh();
		}
	});

	// Reuse this composable safely when the route changes to another source.
	watch(() => toValue(sourceId), (currentSourceId, previousSourceId) => {
		if (currentSourceId !== previousSourceId) {
			resetForSource();
		}
	});

	onUnmounted(() => {
		invalidateRequests();
	});

	return {
		items,
		itemCount,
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
	};
};
