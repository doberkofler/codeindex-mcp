import {afterEach, describe, expect, it, vi} from 'vitest';
import * as processTree from '../src/core/resources/processTree.ts';
import {startProcessTreeSample} from '../src/core/resources/processTreeSample.ts';

describe('process-tree RSS sampling', () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it('cannot observe a child that lives entirely between snapshots', async () => {
		vi.useFakeTimers();
		const baseline = {rssBytes: 100, descendantCount: 0};
		const snapshot = vi.spyOn(processTree, 'readProcessTreeSnapshot').mockResolvedValue(baseline);
		const sampler = startProcessTreeSample();

		await vi.advanceTimersByTimeAsync(50);
		snapshot.mockResolvedValue({rssBytes: 500, descendantCount: 1});
		await vi.advanceTimersByTimeAsync(50);
		snapshot.mockResolvedValue(baseline);
		await vi.advanceTimersByTimeAsync(150);

		await expect(sampler.stop()).resolves.toMatchObject({
			processTreeRssSampleCount: 3,
			processTreeRssPeakBytes: 100,
			processTreeDescendantsPeak: 0,
		});
	});

	it('omits tree measurements when snapshots are unavailable', async () => {
		vi.spyOn(processTree, 'readProcessTreeSnapshot').mockResolvedValue(null);
		const metrics = await startProcessTreeSample().stop();

		expect(metrics['processTreeRssSampleCount']).toBe(0);
		expect(metrics).not.toHaveProperty('processTreeRssPeakBytes');
		expect(metrics).not.toHaveProperty('processTreeDescendantsPeak');
	});
});
