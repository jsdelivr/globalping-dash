import throttle from 'lodash/throttle';
import type { CaptureCursorStreamHistoryViewport } from '~/composables/useCursorStream';
import { findVisibleRows } from '~/utils/visible-rows';

const LOAD_OLDER_THRESHOLD = 200;
const LIVE_EDGE_RESUME_THRESHOLD = 20;
const LIVE_EDGE_PAUSE_THRESHOLD = 60;
const ARRIVAL_DURATION = 450;
const ROW_OFFSET_TOLERANCE = 1;

interface ProbeTestViewportOptions {
	detachedFromLiveEdge: MaybeRefOrGetter<boolean>;
	followingLiveEdge: Ref<boolean>;
	canLoadOlder: MaybeRefOrGetter<boolean>;
	requestOlder: (captureViewport: CaptureCursorStreamHistoryViewport) => void;
	requestLatestBootstrap: () => void;
	liveRevision: MaybeRefOrGetter<number>;
}

// The newest tests are at the top, where live updates add rows; older tests load below the rows in view.
export const useProbeTestViewport = ({
	detachedFromLiveEdge,
	followingLiveEdge,
	canLoadOlder,
	requestOlder,
	requestLatestBootstrap,
	liveRevision,
}: ProbeTestViewportOptions) => {
	const testContainer = ref<HTMLDivElement | null>(null);

	const getVisibleRows = () => {
		const container = testContainer.value;

		if (!container) {
			return [];
		}

		const rows = container.querySelectorAll<HTMLElement>('[data-test-key]');
		const { firstVisible, visibleEnd } = findVisibleRows(container, rows);

		return Array.from({ length: visibleEnd - firstVisible }, (_, index) => rows[firstVisible + index]!);
	};

	const getRowOffset = (row: HTMLElement) => row.offsetTop - row.parentElement!.offsetTop;

	// New tests push the rows that were in view down together; anything else, such as a filter change, just renders.
	const pushDownVisibleRows = (container: HTMLElement, previousRows: { key: string; offset: number }[]) => {
		const rows = previousRows.map(({ key }) => container.querySelector<HTMLElement>(`[data-test-key="${key}"]`));
		const shift = rows[0] ? getRowOffset(rows[0]) - previousRows[0]!.offset : 0;

		if (shift <= 0 || shift > container.clientHeight || rows.some((row, index) => !row || Math.abs(getRowOffset(row) - previousRows[index]!.offset - shift) > ROW_OFFSET_TOLERANCE)) {
			return;
		}

		const slide = { transform: `translateY(-${shift}px)` };
		let arriving = true;

		for (let row = rows[0]!.parentElement!.firstElementChild; row; row = row.nextElementSibling) {
			arriving &&= row !== rows[0];

			// The new rows also fade in as they come out from under the header.
			row.animate(arriving
				? [{ ...slide, opacity: 0 }, { opacity: 0, offset: 0.3 }, { transform: 'none', opacity: 1 }]
				: [ slide, { transform: 'none' }], { duration: ARRIVAL_DURATION, easing: 'ease-in-out' });

			if (row === rows.at(-1)) {
				break;
			}
		}
	};

	// A scroll event can fire many times per frame, so keep this handler cheap and throttled.
	const onScrollThrottled = throttle(() => {
		const container = testContainer.value;

		if (!container) {
			return;
		}

		const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;

		if (distanceFromBottom < LOAD_OLDER_THRESHOLD && toValue(canLoadOlder)) {
			requestOlder(captureHistoryViewport);
		}

		// The two limits stop live updates from turning on and off around the same point.
		const liveEdgeThreshold = followingLiveEdge.value
			? LIVE_EDGE_PAUSE_THRESHOLD
			: LIVE_EDGE_RESUME_THRESHOLD;

		if (container.scrollTop < liveEdgeThreshold) {
			if (toValue(detachedFromLiveEdge)) {
				// Our newest cached test is no longer current, so replace it with a fresh latest page.
				followingLiveEdge.value = false;
				requestLatestBootstrap();
				return;
			}

			followingLiveEdge.value = true;
			return;
		}

		followingLiveEdge.value = false;
	}, 10);

	// Older tests are added below the rows in view, so the view stays where it is.
	const captureHistoryViewport: CaptureCursorStreamHistoryViewport = () => ({
		visibleKeys: getVisibleRows().map(row => row.dataset.testKey!),
		restore: () => void nextTick(onScrollThrottled),
	});

	// Live updates and fresh snapshots arrive only near the top, so show the newest tests.
	watch(() => toValue(liveRevision), () => {
		const previousRows = getVisibleRows().map(row => ({ key: row.dataset.testKey!, offset: getRowOffset(row) }));

		void nextTick(() => {
			const container = testContainer.value;

			if (!container) {
				return;
			}

			container.scrollTop = 0;

			if (previousRows.length && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
				pushDownVisibleRows(container, previousRows);
			}
		});
	});

	onUnmounted(() => {
		onScrollThrottled.cancel();
	});

	return {
		testContainer,
		onScrollThrottled,
	};
};
