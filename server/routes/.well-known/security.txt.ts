export default defineEventHandler((event) => {
	assertMethod(event, 'GET', true);

	const expires = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);
	const body = `Contact: mailto:d@globalping.io\nExpires: ${expires.toISOString()}\n`;

	setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8');
	setResponseHeader(event, 'Cache-Control', 'public, max-age=3600');

	return body;
});
