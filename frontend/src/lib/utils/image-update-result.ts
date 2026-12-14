import type { ImageUpdateResponse } from '#lib/types/imageupdate.js';

const semverVersionPattern = new RegExp(
	'^(v?)(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)' +
		'(?:-([0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?' +
		'(?:\\+[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?$'
);

function normalizeSemver(value: string | undefined): string {
	const version = value?.trim() ?? '';
	const match = semverVersionPattern.exec(version);
	if (!match) return version;
	const prerelease = match[5] ?? '';
	if (prerelease.split('.').some((part) => /^\d+$/.test(part) && part.length > 1 && part.startsWith('0'))) return version;
	return `${match[2]}.${match[3]}.${match[4]}${prerelease ? `-${prerelease}` : ''}`;
}

export function hasSemverVersionChanged(current: string, latest: string): boolean {
	return normalizeSemver(current) !== normalizeSemver(latest);
}

export function checkedImageUpdateResult(result: ImageUpdateResponse): ImageUpdateResponse {
	const tagUpdates = new Map<string, ImageUpdateResponse>();
	for (const update of Object.values(result.containerUpdates ?? {})) {
		if (!update.hasUpdate || update.updateType !== 'tag') continue;
		const target = JSON.stringify([
			normalizeSemver(update.currentVersion),
			normalizeSemver(update.latestVersion),
			update.latestDigest?.trim() ?? '',
			update.blocked ?? false,
			update.blockedReason?.trim() ?? ''
		]);
		tagUpdates.set(target, update);
	}

	if (tagUpdates.size > 1) {
		const updates = [...tagUpdates.values()];
		return {
			...result,
			updateType: 'tag',
			hasUpdate: true,
			latestVersion: '',
			latestDigest: '',
			blocked: updates.every((update) => update.blocked),
			blockedReason: ''
		};
	}
	if (tagUpdates.size === 0) return result.imageUpdate ?? result;
	const [tagUpdate] = tagUpdates.values();
	return tagUpdate ? { ...tagUpdate, activityId: tagUpdate.activityId ?? result.activityId } : (result.imageUpdate ?? result);
}
