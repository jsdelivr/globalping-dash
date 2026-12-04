import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPreviewIds, requestPreviewDeploy } from './refresh-directus-previews.mjs';

const PR = (number, ref, base = 'master', repo = 'jsdelivr/globalping-dash-directus') => ({
	number,
	head: { ref, repo: { full_name: repo } },
	base: { ref: base },
});

test('selects every Directus PR matching the updated branch and skips forks', () => {
	const prs = [ PR(12, 'topic/change'), PR(13, 'topic/change'), PR(14, 'unrelated'), PR(15, 'topic/change', 'master', 'fork/directus') ];
	assert.deepEqual(getPreviewIds(prs, 'topic/change', new Set([ 'master', 'topic/change' ])), [ 12, 13 ]);
});

test('a base branch update refreshes previews without a matching head branch', () => {
	const prs = [ PR(12, 'matching', 'release-next'), PR(13, 'missing', 'release-next'), PR(14, 'unrelated') ];
	const frontendRefs = new Set([ 'master', 'matching', 'release-next' ]);

	assert.deepEqual(getPreviewIds(prs, 'release-next', frontendRefs), [ 13 ]);
});

test('previews switch from their base branch to a newly created matching branch', () => {
	const prs = [ PR(12, 'topic/change', 'release-next') ];
	const frontendRefs = new Set([ 'master', 'release-next' ]);

	assert.deepEqual(getPreviewIds(prs, 'release-next', frontendRefs), [ 12 ]);
	assert.deepEqual(getPreviewIds(prs, 'topic/change', frontendRefs.add('topic/change')), [ 12 ]);
	assert.deepEqual(getPreviewIds(prs, 'release-next', frontendRefs), []);
});

test('frontend master updates refresh only previews that use master', () => {
	const prs = [ PR(12, 'matching'), PR(13, 'no-frontend-branch', 'missing-base'), PR(14, 'master'), PR(15, 'missing', 'release-next') ];
	assert.deepEqual(getPreviewIds(prs, 'master', new Set([ 'master', 'matching', 'release-next' ])), [ 13, 14 ]);
});

test('deleting a branch refreshes previews that selected it as head or base', () => {
	const prs = [
		PR(12, 'release-next', 'release-stable'),
		PR(13, 'missing', 'release-next'),
		PR(14, 'matching', 'release-next'),
	];
	const frontendRefs = new Set([ 'master', 'release-stable', 'matching' ]);

	assert.deepEqual(getPreviewIds(prs, 'release-next', frontendRefs, true), [ 12, 13 ]);
	assert.deepEqual(getPreviewIds(prs, 'release-next', frontendRefs), []);
	assert.deepEqual(getPreviewIds(prs, 'release-stable', frontendRefs), [ 12 ]);
	assert.deepEqual(getPreviewIds(prs, 'master', frontendRefs), [ 13 ]);
});

test('missing native preview is a no-op, while other non-queued responses fail', async () => {
	const deploy = (response) => requestPreviewDeploy('https://coolify.example.test', 'app-uuid', 'token', 12, async () => Response.json({
		deployments: [{ resource_uuid: 'app-uuid', ...response }],
	}));

	assert.equal(await deploy({ message: 'Pull request 12 not found for this resource.' }), false);
	assert.equal(await deploy({ deployment_uuid: 'deployment-uuid' }), true);
	await assert.rejects(deploy({ message: 'Permission denied.' }), /not queued/);
});

test('a frontend refresh deploys only the specified PR', async () => {
	await requestPreviewDeploy('https://coolify.example.test', 'app-uuid', 'token', 12, async (url, options) => {
		assert.equal(url.href, 'https://coolify.example.test/api/v1/deploy');
		assert.equal(options.method, 'POST');
		assert.deepEqual(JSON.parse(options.body), { uuid: 'app-uuid', pull_request_id: 12, force: true });

		return Response.json({ deployments: [{ resource_uuid: 'app-uuid', deployment_uuid: 'deployment-uuid' }] });
	});
});

test('a deploy requires a positive Directus PR number', async () => {
	await assert.rejects(requestPreviewDeploy('https://coolify.example.test', 'app-uuid', 'token', 0, () => assert.fail('deploy called')), /PR number/);
});
