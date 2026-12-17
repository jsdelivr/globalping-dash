import { crc32 } from 'node:zlib';
import { measurementId } from '#server/mocks/probe-logs';
import { dailyTestCounts } from '#server/mocks/probe-tests';
import { PROBE_TEST_OUTCOMES, PROBE_TEST_TYPES, type ProbeTestOutcome, type ProbeTestType } from '~/utils/probe-test-stats';

const DAY = 24 * 60 * 60 * 1000;
const RETENTION = 3 * DAY;
const PAGE_SIZE = 100;
const QUERY_KEYS = [ 'before', 'outcomes', 'types' ];
// <epochMs>_<measurementId>, as the API accepts it
const CURSOR_PATTERN = /^[1-9]\d{12}_[0-9A-Za-z]{1,32}$/;

const parseList = <T extends string>(value: unknown, knownValues: readonly T[]): readonly T[] => {
	if (value === undefined) {
		return knownValues;
	}

	const values = typeof value === 'string' ? value.split(',') : [];

	if (!values.length || new Set(values).size !== values.length || !values.every(item => knownValues.includes(item as T))) {
		throw createError({ statusCode: 400, message: `Invalid list, expected unique values from ${knownValues.join(', ')}.` });
	}

	return values as T[];
};

// The day's chart counts as single tests, in a stable shuffled order, one at a random point of each equal slot of the day.
const getDayTests = (probeId: string | undefined, day: number) => {
	const counts = dailyTestCounts(probeId, day);

	if (!counts) {
		return [];
	}

	const tests = PROBE_TEST_TYPES.flatMap((testType) => {
		// the stats count a timed-out test in failedInternal too
		const outcomes = { ...counts[testType], failedInternal: counts[testType].failedInternal - counts[testType].timedOut };

		return PROBE_TEST_OUTCOMES.flatMap(outcome => Array.from({ length: outcomes[outcome] }, (_, index) => ({
			testType,
			outcome,
			order: crc32(`${probeId}:${day}:${testType}:${outcome}:${index}`),
		})));
	}).sort((a, b) => a.order - b.order);

	return tests.map(({ testType, outcome, order }, index) => ({
		timestamp: day + Math.floor((index + order % 1000 / 1000) * DAY / tests.length),
		testType,
		outcome,
	}));
};

export default defineEventHandler((event) => {
	const probeId = getRouterParam(event, 'id');
	const query = getQuery(event);

	if (!Object.keys(query).every(key => QUERY_KEYS.includes(key))) {
		throw createError({ statusCode: 400, message: `Unknown query parameter, expected ${QUERY_KEYS.join(', ')}.` });
	}

	const outcomes = parseList<ProbeTestOutcome>(query.outcomes, PROBE_TEST_OUTCOMES);
	const types = parseList<ProbeTestType>(query.types, PROBE_TEST_TYPES);

	if (query.before !== undefined && (typeof query.before !== 'string' || !CURSOR_PATTERN.test(query.before))) {
		throw createError({ statusCode: 400, message: 'Invalid cursor.' });
	}

	const cursor = typeof query.before === 'string' ? query.before.split('_') : undefined;
	const beforeTimestamp = cursor ? Number(cursor[0]) : Infinity;
	const now = Date.now();
	const from = now - RETENTION;
	const tests = [];
	let hasOlder = false;

	// Newest first: days from today back, and each day's tests from its end.
	for (let day = Math.floor(now / DAY) * DAY; day + DAY > from && !hasOlder; day -= DAY) {
		for (const test of getDayTests(probeId, day).reverse()) {
			if (test.timestamp > now || test.timestamp > beforeTimestamp || test.timestamp < from || !outcomes.includes(test.outcome) || !types.includes(test.testType)) {
				continue;
			}

			const id = measurementId(`${probeId}:${test.timestamp}`, test.timestamp);

			// the API pages by timestamp, then by measurement id
			if (test.timestamp === beforeTimestamp && id >= cursor![1]!) {
				continue;
			}

			if (tests.length === PAGE_SIZE) {
				hasOlder = true;
				break;
			}

			tests.push({ ...test, measurementId: id, testId: 0 });
		}
	}

	const oldest = tests.at(-1);

	return {
		tests: tests.map(test => ({ ...test, timestamp: new Date(test.timestamp).toISOString() })),
		cursor: oldest ? `${oldest.timestamp}_${oldest.measurementId}` : null,
		hasOlder,
	};
});
