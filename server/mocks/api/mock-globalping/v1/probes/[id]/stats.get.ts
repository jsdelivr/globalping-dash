import { dailyTestCounts } from '#server/mocks/probe-tests';
import { FIRST_STATS_MONTH, getProbeTestStatsRange, type ProbeTestStatsBucket, type ProbeTestStatsPeriod } from '~/utils/probe-test-stats';

const DAY = 24 * 60 * 60 * 1000;

export default defineEventHandler((event) => {
	const probeId = getRouterParam(event, 'id');
	const { period } = getQuery(event);

	if (typeof period !== 'string' || !/^(month|year|\d{4}-(0[1-9]|1[0-2]))$/.test(period)) {
		throw createError({ statusCode: 400, message: 'Invalid stats period.' });
	}

	const now = Date.now();
	const chartPeriod = period === 'month' || period === 'year' ? `past-${period}` : period;
	const { from, to } = getProbeTestStatsRange(chartPeriod as ProbeTestStatsPeriod, now);
	const stats: ProbeTestStatsBucket[] = [];

	for (let day = Math.max(from, FIRST_STATS_MONTH); day < Math.min(to, Math.floor(now / DAY) * DAY); day += DAY) {
		const tests = dailyTestCounts(probeId, day);

		if (tests) {
			stats.push({ timestamp: new Date(day).toISOString(), tests });
		}
	}

	return { stats };
});
