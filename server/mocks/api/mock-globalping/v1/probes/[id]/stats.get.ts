import { crc32 } from 'node:zlib';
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
		// Seed each day separately so overlapping periods show the same traffic and outages.
		const seed = crc32(`${probeId}:${day}`);

		if (seed % 23 === 0) {
			continue;
		}

		const traffic = 0.6 + (seed % 80) / 100;
		const counts = (average: number) => {
			const variation = crc32(`${seed}:${average}`);
			const assigned = Math.round(average * traffic * (0.8 + (variation % 40) / 100));
			const failedTarget = Math.round(assigned * (variation % 9) / 100);
			const failedResolver = variation % 7;
			const failedInternal = variation % 11;
			const timedOut = Math.floor(failedInternal / 2);
			const finished = assigned - failedTarget - failedResolver - failedInternal;

			return { assigned, finished, failedTarget, failedResolver, failedInternal, timedOut };
		};

		stats.push({
			timestamp: new Date(day).toISOString(),
			tests: { ping: counts(2400), traceroute: counts(850), dns: counts(1200), mtr: counts(350), http: counts(650) },
		});
	}

	return { stats };
});
