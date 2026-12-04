import { execFileSync } from 'node:child_process';
import { appendFile, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const BACKEND_REPO = 'jsdelivr/globalping-dash-directus';
const FRONTEND_REPO = 'https://github.com/jsdelivr/globalping-dash.git';

export const getPreviewIds = (pulls, branch, frontendRefs, isDeletion = false) => {
	// Match the branch each preview selected before the deletion.
	const availableRefs = isDeletion ? new Set([ ...frontendRefs, branch ]) : frontendRefs;

	return pulls
		.filter(pr => pr.head.repo?.full_name === BACKEND_REPO)
		.filter((pr) => {
			const selectedRef = [ pr.head.ref, pr.base.ref ].find(ref => availableRefs.has(ref)) ?? 'master';
			return selectedRef === branch;
		})
		.map(pr => pr.number);
};

const githubApi = async (path, token) => {
	const response = await fetch(`https://api.github.com/repos/${BACKEND_REPO}/${path}`, {
		headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}` },
		signal: AbortSignal.timeout(30000),
	});

	if (!response.ok) {
		throw new Error(`GitHub PR lookup failed (HTTP ${response.status}).`);
	}

	return response.json();
};

const listOpenPulls = async (token) => {
	const pulls = [];

	for (let page = 1; ; page++) {
		const results = await githubApi(`pulls?state=open&per_page=100&page=${page}`, token);
		pulls.push(...results);

		if (results.length < 100) {
			return pulls;
		}
	}
};

export const requestPreviewDeploy = async (baseUrl, uuid, token, number, request = fetch) => {
	if (!Number.isInteger(number) || number < 1 || number > 2147483647) {
		throw new Error('A positive Directus PR number is required.');
	}

	const url = new URL('/api/v1/deploy', baseUrl);

	if (url.protocol !== 'https:' || url.username || url.password) {
		throw new Error('Use an HTTPS Coolify URL without credentials.');
	}

	const response = await request(url, {
		method: 'POST',
		headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
		// Frontend updates can share the backend SHA of an in-flight build.
		body: JSON.stringify({ uuid, pull_request_id: number, force: true }),
		signal: AbortSignal.timeout(30000),
		redirect: 'error',
	});

	if (!response.ok) {
		throw new Error(`Coolify request for Directus PR #${number} failed (HTTP ${response.status}).`);
	}

	const { deployments } = await response.json();
	const result = deployments?.find(item => item.resource_uuid === uuid);

	if (result?.message === `Pull request ${number} not found for this resource.`) {
		return false;
	}

	if (!result?.deployment_uuid) {
		throw new Error(`Coolify deployment for Directus PR #${number} was not queued.`);
	}

	return true;
};

const main = async () => {
	const { COOLIFY_URL, COOLIFY_DIRECTUS_PREVIEW_UUID, COOLIFY_DEPLOY_TOKEN, GITHUB_TOKEN } = process.env;

	if (!COOLIFY_URL || !COOLIFY_DIRECTUS_PREVIEW_UUID || !COOLIFY_DEPLOY_TOKEN || !GITHUB_TOKEN) {
		throw new Error('The deploy-only Coolify preview configuration is incomplete.');
	}

	const event = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8'));
	const isDeletion = process.env.GITHUB_EVENT_NAME === 'delete';
	const branch = isDeletion ? event.ref : event.ref?.replace(/^refs\/heads\//, '');

	if (!branch || (isDeletion ? event.ref_type !== 'branch' : event.deleted || !event.ref.startsWith('refs/heads/'))) {
		return;
	}

	const refs = execFileSync('git', [ 'ls-remote', '--heads', FRONTEND_REPO ], { encoding: 'utf8', timeout: 30000 });
	const frontendRefs = new Set();

	for (const match of refs.matchAll(/^[a-f0-9]+\trefs\/heads\/([^\r\n]+)$/gm)) {
		frontendRefs.add(match[1]);
	}

	const previews = getPreviewIds(await listOpenPulls(GITHUB_TOKEN), branch, frontendRefs, isDeletion);
	const links = [];
	const failures = [];
	const dashboardDomain = process.env.COOLIFY_SEEDED_DASHBOARD_DOMAIN;

	for (const number of previews) {
		try {
			const pr = await githubApi(`pulls/${number}`, GITHUB_TOKEN);

			if (pr.state !== 'open' || !getPreviewIds([ pr ], branch, frontendRefs, isDeletion).length) {
				continue;
			}

			if (await requestPreviewDeploy(COOLIFY_URL, COOLIFY_DIRECTUS_PREVIEW_UUID, COOLIFY_DEPLOY_TOKEN, number)) {
				console.log(`Queued seeded dashboard refresh for Directus PR #${number}.`);

				if (dashboardDomain) {
					const url = new URL(`https://pr-${number}.${dashboardDomain}/login?sign-in=directus`);
					links.push(`- [Seeded dashboard for Directus PR #${number}](${url.href})`);
				}
			} else {
				console.log(`No native preview for Directus PR #${number}.`);
			}
		} catch (error) {
			failures.push(new Error(`Directus PR #${number} refresh failed.`, { cause: error }));
		}
	}

	if (links.length && process.env.GITHUB_STEP_SUMMARY) {
		await appendFile(process.env.GITHUB_STEP_SUMMARY, `${links.join('\n')}\n`);
	}

	if (failures.length) {
		throw new AggregateError(failures, 'One or more seeded preview refreshes failed.');
	}
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	await main();
}
