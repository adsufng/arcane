import assert from 'node:assert/strict';
import test from 'node:test';

import { checkedImageUpdateResult, hasSemverVersionChanged } from './image-update-result.ts';

test('compares valid SemVer versions without v prefixes or build metadata', () => {
	assert.equal(hasSemverVersionChanged('v1.2.3+build.5', '1.2.3'), false);
	assert.equal(hasSemverVersionChanged('1.2.3-rc.1', '1.2.3'), true);
	assert.equal(hasSemverVersionChanged('1.9.9', '1.10.0'), true);
	assert.equal(hasSemverVersionChanged('v1.02.3', '1.2.3'), true);
});

function update(overrides = {}) {
	return {
		checkTime: '2026-12-14T00:00:00Z',
		updateType: 'digest',
		currentVersion: '1.9.2',
		latestVersion: '1.9.2',
		currentDigest: 'sha256:current',
		latestDigest: 'sha256:current',
		responseTimeMs: 1,
		hasUpdate: false,
		...overrides
	};
}

test('surfaces a unique scoped tag update instead of the digest-only image result', () => {
	const digest = update();
	const tag = update({
		updateType: 'tag',
		currentVersion: '9.19.0',
		latestVersion: '9.20.0',
		latestDigest: 'sha256:next',
		hasUpdate: true
	});
	const result = checkedImageUpdateResult({
		...digest,
		activityId: 'check-1',
		imageUpdate: digest,
		containerUpdates: { calibre: tag }
	});

	assert.equal(result.updateType, 'tag');
	assert.equal(result.latestVersion, '9.20.0');
	assert.equal(result.activityId, 'check-1');
});

test('deduplicates equivalent SemVer aliases across replicas', () => {
	const result = checkedImageUpdateResult({
		...update(),
		imageUpdate: update(),
		containerUpdates: {
			first: update({
				updateType: 'tag',
				currentVersion: 'v1.9.2',
				latestVersion: 'v1.9.3+linux',
				latestDigest: 'sha256:next',
				hasUpdate: true
			}),
			second: update({
				updateType: 'tag',
				currentVersion: '1.9.2',
				latestVersion: '1.9.3',
				latestDigest: 'sha256:next',
				hasUpdate: true
			})
		}
	});

	assert.equal(result.updateType, 'tag');
	assert.equal(result.latestDigest, 'sha256:next');
});

test('summarizes conflicting scoped tag targets without choosing one arbitrarily', () => {
	const result = checkedImageUpdateResult({
		...update(),
		imageUpdate: update(),
		containerUpdates: {
			first: update({ updateType: 'tag', latestVersion: '1.9.3', latestDigest: 'sha256:first', hasUpdate: true }),
			second: update({ updateType: 'tag', latestVersion: '1.10.0', latestDigest: 'sha256:second', hasUpdate: true })
		}
	});

	assert.equal(result.hasUpdate, true);
	assert.equal(result.updateType, 'tag');
	assert.equal(result.latestVersion, '');
	assert.equal(result.latestDigest, '');
});

test('keeps the digest result when no scoped tag update is available', () => {
	const digest = update();
	const result = checkedImageUpdateResult({
		...digest,
		imageUpdate: digest,
		containerUpdates: { current: update({ updateType: 'tag', hasUpdate: false }) }
	});

	assert.equal(result, digest);
});
