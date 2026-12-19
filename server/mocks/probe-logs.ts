// Slots in a repeating 10-minute window with a log message. All other slots have none.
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
