import {mkdtempDisposableSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {BUILD_LEASE_RENEW_MS, type BuildLeaseHeartbeatFailureType, startBuildLeaseHeartbeat} from '../src/core/generation/buildLeaseHeartbeat.ts';
import {runBuildLeaseHeartbeatWorker} from '../src/core/generation/buildLeaseHeartbeatWorker.ts';
import {cancelExecution, createCancellationBuffer} from '../src/core/generation/executionCancellation.ts';
import {BUILD_LEASE_TTL_MS, IndexDatabase} from '../src/core/storage/database.ts';

describe('build lease heartbeat', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('contains renewal exceptions inside the timer', () => {
		vi.useFakeTimers();
		const failures: BuildLeaseHeartbeatFailureType[] = [];
		const stop = startBuildLeaseHeartbeat({
			renew: () => {
				throw new Error('database is locked');
			},
			intervalMs: 10,
			onFailure: (failure) => {
				failures.push(failure);
			},
		});

		expect(() => {
			vi.advanceTimersByTime(10);
		}).not.toThrow();
		expect(failures).toStrictEqual(['error']);
		stop();
	});

	it('reports a missed renewal and stops on request', () => {
		vi.useFakeTimers();
		const failures: BuildLeaseHeartbeatFailureType[] = [];
		const stop = startBuildLeaseHeartbeat({
			renew: () => false,
			intervalMs: 10,
			onFailure: (failure) => {
				failures.push(failure);
			},
		});

		vi.advanceTimersByTime(25);
		expect(failures).toStrictEqual(['lost', 'lost']);
		stop();
		vi.advanceTimersByTime(25);
		expect(failures).toStrictEqual(['lost', 'lost']);
	});

	it('stops renewing when shared cancellation is set', async () => {
		using directory = mkdtempDisposableSync(path.join(tmpdir(), 'code-index-heartbeat-'));
		const databasePath = path.join(directory.path, 'index.sqlite');
		const projectId = 'cancelled-build';
		const ownerId = 'build-owner';
		const database = IndexDatabase.open(databasePath, {projectId});
		const cancellationBuffer = createCancellationBuffer();

		try {
			expect(database.tryAcquireBuildLease(ownerId, process.pid, BUILD_LEASE_TTL_MS)).toBe(true);
			const initialLease = database.getBuildLease();
			const heartbeat = runBuildLeaseHeartbeatWorker({
				kind: 'code-index-build-lease-heartbeat',
				databasePath,
				projectId,
				ownerId,
				cancellationBuffer,
			});
			await vi.waitFor(
				() => {
					expect(database.getBuildLease()?.heartbeatAt).not.toBe(initialLease?.heartbeatAt);
				},
				{timeout: BUILD_LEASE_RENEW_MS * 2},
			);
			const renewedLease = database.getBuildLease();

			cancelExecution(cancellationBuffer);
			await heartbeat;
			expect(database.getBuildLease()).toStrictEqual(renewedLease);
		} finally {
			cancelExecution(cancellationBuffer);
			database.close();
		}
	});
});
