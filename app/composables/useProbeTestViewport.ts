import throttle from 'lodash/throttle';
import type { CaptureCursorStreamHistoryViewport } from '~/composables/useCursorStream';
import { findVisibleRows } from '~/utils/visible-rows';

const LOAD_OLDER_THRESHOLD = 200;
const LIVE_EDGE_RESUME_THRESHOLD = 20;
const LIVE_EDGE_PAUSE_THRESHOLD = 60;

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
		void nextTick(() => {
			if (testContainer.value) {
				testContainer.value.scrollTop = 0;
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
