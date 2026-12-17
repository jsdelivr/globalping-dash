import { crc32 } from 'node:zlib';
import type { ProbeTestStatsBucket } from '~/utils/probe-test-stats';

// Seed each day separately so overlapping periods, and the recent tests list, show the same traffic and outages.
export const dailyTestCounts = (probeId: string | undefined, day: number): ProbeTestStatsBucket['tests'] | null => {
	const seed = crc32(`${probeId}:${day}`);

	if (seed % 23 === 0) {
		return null;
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

	return { ping: counts(2400), traceroute: counts(850), dns: counts(1200), mtr: counts(350), http: counts(650) };
};
