import {readProcessTreeSnapshot, type ProcessTreeSnapshotType} from './processTree.ts';

const TREE_RSS_SAMPLE_INTERVAL_MS = 250;

/**
 * Takes fresh process-tree RSS snapshots with at most one in flight.
 * The sampled peak can miss children or allocations between snapshots.
 *
 * @returns A stop operation yielding the available samples as aggregate metrics.
 */
export const startProcessTreeSample = (): Readonly<{stop: () => Promise<Readonly<Record<string, number>>>}> => {
	let first: ProcessTreeSnapshotType | null = null;
	let last: ProcessTreeSnapshotType | null = null;
	let rssPeak = 0;
	let descendantPeak = 0;
	let count = 0;
	let pending: Promise<void> | null = null;
	const sample = async (): Promise<void> => {
		try {
			const tree = await readProcessTreeSnapshot();
			if (tree !== null) {
				first ??= tree;
				last = tree;
				rssPeak = Math.max(rssPeak, tree.rssBytes);
				descendantPeak = Math.max(descendantPeak, tree.descendantCount);
				count += 1;
			}
		} finally {
			pending = null;
		}
	};
	pending = sample();
	const timer = setInterval(() => {
		pending ??= sample();
	}, TREE_RSS_SAMPLE_INTERVAL_MS).unref();

	return {
		stop: async (): Promise<Readonly<Record<string, number>>> => {
			clearInterval(timer);
			await pending;
			await sample();
			return {
				processTreeRssSampleCount: count,
				processTreeRssSampleIntervalMs: TREE_RSS_SAMPLE_INTERVAL_MS,
				...(first === null || last === null
					? {}
					: {
							processTreeRssStartBytes: first.rssBytes,
							processTreeRssPeakBytes: rssPeak,
							processTreeRssEndBytes: last.rssBytes,
							processTreeDescendantsStart: first.descendantCount,
							processTreeDescendantsPeak: descendantPeak,
							processTreeDescendantsEnd: last.descendantCount,
						}),
			};
		},
	};
};
