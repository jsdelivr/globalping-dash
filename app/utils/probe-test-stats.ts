import { formatUtcDate } from '~/utils/date-formatters';

const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;

// the API collects probe test stats since November 2026, so earlier periods would always be empty
export const FIRST_STATS_MONTH = Date.UTC(2026, 10, 1);

export const PROBE_TEST_TYPES = [ 'ping', 'traceroute', 'dns', 'mtr', 'http' ] as const;
export const PROBE_TEST_OUTCOMES = [ 'finished', 'failedTarget', 'failedResolver', 'failedInternal', 'timedOut' ] as const;

export type ProbeTestType = typeof PROBE_TEST_TYPES[number];
export type ProbeTestOutcome = typeof PROBE_TEST_OUTCOMES[number];
export type ProbeTestStatsPeriod = 'past-month' | 'past-year' | `${number}-${number}`;

type ProbeTestCounts = Record<ProbeTestType, Record<ProbeTestOutcome, number>>;

export type ProbeTestStatsBucket = {
	timestamp: string;
	tests: Record<ProbeTestType, Record<ProbeTestOutcome | 'assigned', number>>;
};

export type ProbeTestStatsPoint = {
	label: string;
	tests: ProbeTestCounts;
};

type ProbeTestStatsRange = {
	from: number;
	to: number;
	groupBy: 'day' | 'week';
};

type ProbeTestSeriesStyle = {
	label: string;
	color: Record<'light' | 'dark', string>;
};

export const PROBE_TEST_TYPE_SERIES: Record<ProbeTestType, ProbeTestSeriesStyle> = {
	ping: { label: 'Ping', color: { light: '#3b82f6', dark: '#60a5fa' } },
	traceroute: { label: 'Traceroute', color: { light: '#8b5cf6', dark: '#a78bfa' } },
	dns: { label: 'DNS', color: { light: '#06b6d4', dark: '#22d3ee' } },
	mtr: { label: 'MTR', color: { light: '#84cc16', dark: '#a3e635' } },
	http: { label: 'HTTP', color: { light: '#ec4899', dark: '#f472b6' } },
};

export const PROBE_TEST_OUTCOME_SERIES: Record<ProbeTestOutcome, ProbeTestSeriesStyle> = {
	finished: { label: 'Finished', color: { light: '#6ee7b7', dark: '#10b981' } },
	failedTarget: { label: 'Failed (target)', color: { light: '#fbbf24', dark: '#fcd34d' } },
	failedResolver: { label: 'Failed (resolver)', color: { light: '#ea580c', dark: '#fb923c' } },
	failedInternal: { label: 'Failed (internal)', color: { light: '#7f1d1d', dark: '#ef4444' } },
	timedOut: { label: 'Timed out', color: { light: '#94a3b8', dark: '#94a3b8' } },
};

const ROLLING_API_PERIODS: Partial<Record<ProbeTestStatsPeriod, string>> = {
	'past-month': 'month',
	'past-year': 'year',
};

export const toProbeTestStatsApiPeriod = (period: ProbeTestStatsPeriod) => ROLLING_API_PERIODS[period] ?? period;

// Mirrors the day-aligned ranges the API resolves for the same periods; the current day is not included.
// Past year starts no earlier than the stats collection and keeps only whole weeks, so no week looks like a drop.
export const getProbeTestStatsRange = (period: ProbeTestStatsPeriod, now: number): ProbeTestStatsRange => {
	const today = Math.floor(now / DAY) * DAY;

	if (period === 'past-month') {
		return { from: today - 30 * DAY, to: today, groupBy: 'day' };
	}

	if (period === 'past-year') {
		const from = Math.max(today - 365 * DAY, FIRST_STATS_MONTH);

		return { from: today - Math.floor((today - from) / WEEK) * WEEK, to: today, groupBy: 'week' };
	}

	const [ year, month ] = period.split('-').map(Number) as [ number, number ];

	return { from: Date.UTC(year, month - 1, 1), to: Date.UTC(year, month, 1), groupBy: 'day' };
};

const createEmptyCounts = () => Object.fromEntries(PROBE_TEST_TYPES.map(type => [
	type,
	Object.fromEntries(PROBE_TEST_OUTCOMES.map(outcome => [ outcome, 0 ])),
])) as ProbeTestCounts;

const toDayKey = (time: number) => new Date(time).toISOString().slice(0, 'YYYY-MM-DD'.length);

// "Dec 7 – 13", or "Nov 30 – Dec 6" when the week spans two months
const formatWeek = (start: number) => {
	const first = new Date(start);
	const last = new Date(start + WEEK - DAY);
	const end = first.getUTCMonth() === last.getUTCMonth() ? String(last.getUTCDate()) : formatUtcDate(last, 'short');

	return `${formatUtcDate(first, 'short')} – ${end}`;
};

export const groupProbeTestStats = (buckets: ProbeTestStatsBucket[], { from, to, groupBy }: ProbeTestStatsRange): ProbeTestStatsPoint[] => {
	const step = groupBy === 'day' ? DAY : WEEK;
	const points: ProbeTestStatsPoint[] = [];
	const pointsByDay = new Map<string, ProbeTestStatsPoint>();

	for (let start = from; start < to; start += step) {
		const point = {
			label: groupBy === 'day' ? formatUtcDate(new Date(start), 'short') : formatWeek(start),
			tests: createEmptyCounts(),
		};

		points.push(point);

		for (let time = start; time < start + step; time += DAY) {
			pointsByDay.set(toDayKey(time), point);
		}
	}

	for (const bucket of buckets) {
		const point = pointsByDay.get(bucket.timestamp.slice(0, 'YYYY-MM-DD'.length));

		if (!point) {
			continue;
		}

		for (const type of PROBE_TEST_TYPES) {
			for (const outcome of PROBE_TEST_OUTCOMES) {
				point.tests[type][outcome] += bucket.tests[type][outcome];
			}

			// the API counts a timed-out test in failedInternal too
			point.tests[type].failedInternal -= bucket.tests[type].timedOut;
		}
	}

	return points;
};
