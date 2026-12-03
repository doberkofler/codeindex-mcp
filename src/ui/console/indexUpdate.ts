import {type IndexStatusType} from '../../core/model.ts';

type IndexUpdateType = Readonly<{label: string; running: boolean}>;

const PHASE_VERBS = {scanning: 'Scanning', building: 'Indexing'} as const;

const adapterNameOf = (status: IndexStatusType, adapterId: string): string =>
	status.scope.adapters.find((adapter) => adapter.id === adapterId)?.displayName ?? adapterId;

const queuedUpdate = (status: IndexStatusType, adapterIds: readonly string[] | null): IndexUpdateType => {
	if (adapterIds === null) {
		return {label: 'Update queued · workspace', running: false};
	}

	const adapterId = adapterIds.at(0);
	if (adapterId === undefined) {
		return {label: 'Update queued', running: false};
	}

	const target = adapterIds.length === 1 ? adapterNameOf(status, adapterId) : `${adapterIds.length} adapters`;
	return {label: `Update queued · ${target}`, running: false};
};

export const indexUpdateOf = (status: IndexStatusType): IndexUpdateType | null => {
	const {activity} = status;
	if (activity !== null) {
		if (activity.phase === 'waiting') {
			return queuedUpdate(status, activity.adapterIds);
		}
		if (activity.phase === 'publishing') {
			return {label: 'Publishing workspace index', running: true};
		}

		const target = activity.adapterId === null ? 'workspace' : adapterNameOf(status, activity.adapterId);
		return {label: `${PHASE_VERBS[activity.phase]} ${target}`, running: true};
	}

	if (status.building) {
		return {label: 'Update in progress', running: true};
	}

	if (status.freshness.state === 'updating') {
		const dirtyAdapterIds = status.scope.adapters.filter((adapter) => adapter.freshness.state === 'updating').map((adapter) => adapter.id);
		return queuedUpdate(status, dirtyAdapterIds);
	}

	return null;
};
