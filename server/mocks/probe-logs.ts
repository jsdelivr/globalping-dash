import { hash } from 'node:crypto';

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

// Match Globalping's v2 measurement IDs, with a repeatable token in place of random characters.
export const measurementId = (key: string, timestamp: number) => {
	const bytes = hash('sha256', key, 'buffer');
	const token = Array.from(bytes.subarray(0, 16), byte => BASE62[byte % 62]).join('');
	let time = '';

	for (let minutes = Math.floor(timestamp / 60_000); minutes > 0; minutes = Math.floor(minutes / 62)) {
		time = BASE62[minutes % 62] + time;
	}

	// Combined storage, postgresV1, anonymous user.
	return `2${token}000${time}`;
};

// Slots in a repeating 10-minute window. All other slots receive measurement requests.
export const probeEvents = new Map([
	[ 0, { scope: 'api-connection', level: 'debug', message: 'Disconnected from API: (transport error).' }],
	[ 1, { scope: 'api-connection', level: 'debug', message: 'Connection to API established.' }],
	[ 65, { scope: 'status:ping', level: 'warn', message: 'IPv6 ping test unsuccessful for api.globalping.io: 100% packet loss. IPv6 tests pass.' }],
	[ 137, { scope: 'probe-settings', level: 'info', message: 'Probe settings updated.\n{ settings: { meteredConnection: false } }' }],
	[ 215, {
		scope: 'general',
		level: 'error',
		message: 'Failed to run the measurement: Private IP ranges are not allowed.\nError: Private IP ranges are not allowed.',
	}],
	[ 260, { scope: 'probe-settings', level: 'info', message: 'Probe settings updated.\n{ settings: { meteredConnection: true } }' }],
]);
