import type { IncomingMessage } from 'node:http';
import { isIP, isIPv6, SocketAddress } from 'node:net';
import proxyaddr from 'proxy-addr';

const cloudflareSharedSecret = process.env.SERVER_CLOUDFLARE_SHARED_SECRET;
const trustedProxies: unknown = JSON.parse(process.env.SERVER_TRUSTED_PROXIES || '[]');

if (!Array.isArray(trustedProxies) || !trustedProxies.every(proxy => typeof proxy === 'string')) {
	throw new TypeError('SERVER_TRUSTED_PROXIES must be a JSON array of proxy address strings.');
}

const trustProxy = proxyaddr.compile([ ...trustedProxies, 'loopback', 'linklocal' ]);

const getSingleHeader = (values: string[] | undefined) => values?.length === 1 ? values[0] : undefined;
const stripIpv6Zone = (ip: string) => ip.replace(/%.*/, '');

const getClientIp = (req: IncomingMessage) => {
	if (cloudflareSharedSecret && getSingleHeader(req.headersDistinct['cloudflare-shared-secret']) === cloudflareSharedSecret) {
		const ip = getSingleHeader(req.headersDistinct['cf-connecting-ip']);

		if (ip && isIP(ip)) {
			return ip;
		}
	}

	// proxy-addr lists the socket first, then forwarded hops from nearest to farthest.
	for (const [ index, address ] of proxyaddr.all(req).entries()) {
		// The Nuxt development proxy can reach Nitro over IPC without a TCP peer address.
		if (import.meta.dev && index === 0 && address === undefined) {
			continue;
		}

		const ip = address?.replace(/^[ \t]+|[ \t]+$/g, '');

		if (!ip || !isIP(ip)) {
			break;
		}

		if (!trustProxy(stripIpv6Zone(ip), index)) {
			return ip;
		}
	}

	return req.socket.remoteAddress;
};

const normalizeIp = (ip: string | undefined) => {
	if (!ip || !isIPv6(ip)) {
		return ip;
	}

	// Parse hexadecimal IPv4-mapped addresses too, without changing native IPv6.
	const { address } = new SocketAddress({ address: stripIpv6Zone(ip), family: 'ipv6' });
	return /^::ffff:(\d+(?:\.\d+){3})$/.exec(address)?.[1] ?? ip;
};

export default defineEventHandler((event) => {
	const ip = normalizeIp(getClientIp(event.node.req));

	if (import.meta.dev && (ip === '::1' || ip === '127.0.0.1')) {
		return null;
	}

	return ip;
});
