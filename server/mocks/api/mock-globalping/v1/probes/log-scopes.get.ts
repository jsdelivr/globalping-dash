import { probeEvents } from '#server/mocks/probe-logs';

export default defineEventHandler(() => [ ...new Set([ ...probeEvents.values() ].map(log => log.scope)) ].sort());
