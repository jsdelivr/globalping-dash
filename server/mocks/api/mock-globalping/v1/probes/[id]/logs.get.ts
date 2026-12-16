import { crc32 } from 'node:zlib';
import { measurementId, probeEvents } from '#server/mocks/probe-logs';
import { PROBE_TEST_TYPES } from '~/utils/probe-test-stats';

const INTERVAL = 2000;
const SLOTS_PER_CYCLE = 10 * 60 * 1000 / INTERVAL;
const HISTORY_SIZE = 25_000;
const PAGE_SIZE = 1000;

export default defineEventHandler((event) => {
	const probeId = getRouterParam(event, 'id');
	const { after, before, scopes, search } = getQuery(event);
	const selectedScopes = typeof scopes === 'string' && scopes ? scopes.split(',') : [];
	const query = typeof search === 'string' ? search.toLowerCase() : '';

	// One stable ID per time slot, including when a filter hides the newest entries.
	const latest = Math.floor(Date.now() / INTERVAL);
	const start = Math.min(latest, Number(before ?? latest + 1) - 1);
	const end = Math.max(latest - HISTORY_SIZE, Number(after ?? 0));
	const logs = [];
	let firstId = null;
	let hasOlder = false;

	for (let id = start; id > end; id--) {
		const key = `${probeId}:${id}`;
		const sample = probeEvents.get(id % SLOTS_PER_CYCLE);
		const scope = sample?.scope ?? 'general';

		if (selectedScopes.length && !selectedScopes.includes(scope)) {
			continue;
		}

		const type = PROBE_TEST_TYPES[crc32(key) % PROBE_TEST_TYPES.length];
		const message = sample?.message ?? `${type} request ${measurementId(key, id * INTERVAL)} received.`;

		if (query && !message.toLowerCase().includes(query)) {
			continue;
		}

		if (logs.length === PAGE_SIZE) {
			hasOlder = true;
			break;
		}

		firstId = String(id);
		logs.push({ scope, level: sample?.level ?? 'debug', message, timestamp: new Date(id * INTERVAL).toISOString() });
	}

	return { logs: logs.reverse(), firstId, lastId: String(latest), hasOlder };
});
