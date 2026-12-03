import {DatabaseSync} from 'node:sqlite';
import {setInterval as ticks} from 'node:timers/promises';
import {Worker} from 'node:worker_threads';
import {z} from 'zod';
import {debugFor} from '../logging/debug.ts';
import {BUILD_LEASE_TTL_MS, renewLease} from '../storage/databaseLease.ts';
import {BUILD_LEASE_RENEW_MS} from './buildLeaseHeartbeat.ts';
import {executionContextOf} from './executionCancellation.ts';

const debug = debugFor('worker');

const HeartbeatWorkerDataSchema = z.object({
	kind: z.literal('code-index-build-lease-heartbeat'),
	databasePath: z.string(),
	projectId: z.string().optional(),
	ownerId: z.string(),
	cancellationBuffer: z.instanceof(SharedArrayBuffer),
});

type HeartbeatWorkerDataType = Readonly<z.infer<typeof HeartbeatWorkerDataSchema>>;

export const isBuildLeaseHeartbeatWorkerData = (value: unknown): value is HeartbeatWorkerDataType => HeartbeatWorkerDataSchema.safeParse(value).success;

/**
 * Renews a claimed lease while the build worker is busy in synchronous adapter code.
 *
 * A child worker cannot outlive its build worker. It uses its own SQLite connection
 * so a heartbeat never runs inside the build's transaction or on the MCP event loop.
 *
 * @param workerEntry - Entrypoint that dispatches the heartbeat payload.
 * @param data - Identity of the lease and the shared build cancellation state.
 * @returns Cleanup to stop renewal before releasing the lease.
 */
export const startBuildLeaseHeartbeatWorker = (workerEntry: string, data: Omit<HeartbeatWorkerDataType, 'kind'>): (() => Promise<void>) | undefined => {
	if (data.databasePath === ':memory:') {
		return undefined;
	}

	const workerData: HeartbeatWorkerDataType = {kind: 'code-index-build-lease-heartbeat', ...data};
	const worker = new Worker(workerEntry, {workerData});
	worker.on('error', (error) => {
		debug('build lease heartbeat worker failed', {message: error instanceof Error ? error.message : String(error)});
	});

	return async () => {
		try {
			await worker.terminate();
		} catch (error) {
			debug('build lease heartbeat worker shutdown failed', {message: error instanceof Error ? error.message : String(error)});
		}
	};
};

export const runBuildLeaseHeartbeatWorker = async (data: HeartbeatWorkerDataType): Promise<void> => {
	const {isCancellationRequested} = executionContextOf(data.cancellationBuffer);
	using writer = new DatabaseSync(data.databasePath);
	const {projectId = 'default', ownerId} = data;
	const renewLeaseForOwner = (): boolean => renewLease(writer, {projectId, ownerId, ttlMs: BUILD_LEASE_TTL_MS});

	for await (const renew of ticks(BUILD_LEASE_RENEW_MS, renewLeaseForOwner)) {
		if (isCancellationRequested()) {
			return;
		}

		try {
			if (!renew()) {
				debug('build lease renewal skipped');
			}
		} catch (error) {
			debug('build lease renewal skipped', {message: error instanceof Error ? error.message : null});
		}
	}
};
