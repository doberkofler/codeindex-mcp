import {processTreeSnapshot} from './processTree.ts';

const RSS_SAMPLE_INTERVAL_MS = 25;
const TREE_RSS_SAMPLE_INTERVAL_MS = 250;

/**
 * Samples process-wide CPU and resident memory, including build-worker threads.
 *
 * @param includeCachedTree - Use best-effort cached tree RSS for in-process builds.
 * @returns A sampler that reports deltas when stopped.
 */
export const startProcessSample = (includeCachedTree: boolean): Readonly<{stop: () => Readonly<Record<string, number>>}> => {
	const cpuStart = process.cpuUsage();
	const rssStart = process.memoryUsage.rss();
	const treeStart = includeCachedTree ? processTreeSnapshot() : null;
	let rssPeak = rssStart;
	let treePeak = treeStart?.rssBytes ?? 0;
	let descendantPeak = treeStart?.descendantCount ?? 0;
	const timer = setInterval(() => {
		rssPeak = Math.max(rssPeak, process.memoryUsage.rss());
	}, RSS_SAMPLE_INTERVAL_MS).unref();
	const treeTimer = includeCachedTree
		? setInterval(() => {
				const tree = processTreeSnapshot();
				treePeak = Math.max(treePeak, tree.rssBytes);
				descendantPeak = Math.max(descendantPeak, tree.descendantCount);
			}, TREE_RSS_SAMPLE_INTERVAL_MS).unref()
		: undefined;

	const finish = (): Readonly<Record<string, number>> => {
		clearInterval(timer);
		clearInterval(treeTimer);
		const cpu = process.cpuUsage(cpuStart);
		const rssEnd = process.memoryUsage.rss();
		const treeEnd = includeCachedTree ? processTreeSnapshot() : null;

		return {
			cpuUserMs: Math.round(cpu.user / 1000),
			cpuSystemMs: Math.round(cpu.system / 1000),
			rssStartBytes: rssStart,
			rssPeakBytes: Math.max(rssPeak, rssEnd),
			rssEndBytes: rssEnd,
			...(treeStart === null || treeEnd === null
				? {}
				: {
						processTreeRssStartBytes: treeStart.rssBytes,
						processTreeRssPeakBytes: Math.max(treePeak, treeEnd.rssBytes),
						processTreeRssEndBytes: treeEnd.rssBytes,
						processTreeDescendantsStart: treeStart.descendantCount,
						processTreeDescendantsPeak: Math.max(descendantPeak, treeEnd.descendantCount),
						processTreeDescendantsEnd: treeEnd.descendantCount,
					}),
		};
	};
	let result: Readonly<Record<string, number>> | null = null;
	return {stop: () => (result ??= finish())};
};
