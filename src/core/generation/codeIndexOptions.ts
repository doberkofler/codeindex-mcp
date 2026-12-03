import {type AnalyticsRecorderType} from '../analytics/recorder.ts';
import {type ExtractorType} from '../../adapters/types.ts';
import {type AdapterSetType, type ResolvedAdapterDescriptorType} from '../../adapters/loader.ts';
import {type ClockType} from '../freshness/refreshCoordinator.ts';
import {type DatabaseOpenContextType} from '../storage/database.ts';
import {type PersistentBuildWorker} from './persistentBuildWorker.ts';

export type CodeIndexOptionsType = Readonly<{
	readonly workerEntry?: string;
	/** Pre-initialized execution worker injected by a production composition root. */
	readonly buildWorker?: PersistentBuildWorker;
	/** Working-copy provenance to record once the worker owns the build lease. */
	readonly databaseContext?: DatabaseOpenContextType;
	/** Milliseconds an idle build worker is retained between refreshes. */
	readonly buildWorkerIdleMs?: number;
	/** Whole process-tree RSS ceiling; an oversized worker is restarted. */
	readonly buildWorkerMaxRssBytes?: number;
	readonly clock?: ClockType;
	readonly watch?: boolean;
	readonly debounceMs?: number;
	readonly reconcileIntervalMs?: number;
	readonly analytics?: AnalyticsRecorderType;
	/** Loaded adapters selected by the composition root. */
	readonly adapters?: readonly ExtractorType[];
	/** Worker descriptors matching `adapters`. */
	readonly adapterDescriptors?: readonly ResolvedAdapterDescriptorType[];
	/** Adapter override for qualification; forces in-process builds. */
	readonly extractor?: ExtractorType;
}>;

export type ManualRefreshOptionsType = Readonly<{force?: boolean; adapterIds?: readonly string[]}>;

export const manualAdapterScope = (
	options: ManualRefreshOptionsType,
	adapters: AdapterSetType,
	rejectUnknown: (adapterId: string) => never,
): readonly string[] | null => {
	const adapterIds = options.adapterIds ?? null;
	const unknown = adapterIds?.find((adapterId) => !adapters.byId.has(adapterId));

	if (unknown !== undefined) {
		return rejectUnknown(unknown);
	}

	return adapterIds;
};

/**
 * Builds the loader-shaped adapter set injected into `CodeIndex`.
 *
 * @param options - Code index runtime options.
 * @returns Adapters, worker descriptors, and the id lookup.
 */
export const adapterSetOf = (options: CodeIndexOptionsType): AdapterSetType => {
	const adapters = options.adapters ?? [];

	return {
		adapters,
		descriptors: options.adapterDescriptors ?? [],
		byId: new Map(adapters.map((adapter) => [adapter.id, adapter])),
	};
};
