import {createHistogram, monitorEventLoopDelay} from 'node:perf_hooks';

const PROBE_INTERVAL_MS = 10;

const milliseconds = (nanoseconds: number): number => Math.round(nanoseconds / 10_000) / 100;

/**
 * Starts main-event-loop delay and scheduled-probe measurement.
 *
 * @returns Idempotent stop operation yielding bounded latency metrics.
 */
export const startEventLoopSample = (): Readonly<{stop: () => Readonly<Record<string, number>>}> => {
	const histogram = monitorEventLoopDelay({resolution: PROBE_INTERVAL_MS});
	const delays = createHistogram();
	let expectedAt = performance.now() + PROBE_INTERVAL_MS;
	histogram.enable();
	const timer = setInterval(() => {
		const now = performance.now();
		delays.record(Math.max(1, Math.round((now - expectedAt) * 1_000_000)));
		expectedAt = now + PROBE_INTERVAL_MS;
	}, PROBE_INTERVAL_MS);
	timer.unref();
	let result: Readonly<Record<string, number>> | null = null;

	return {
		stop: (): Readonly<Record<string, number>> => {
			if (result !== null) {
				return result;
			}

			clearInterval(timer);
			histogram.disable();
			result = {
				mainEventLoopP99Ms: milliseconds(histogram.percentile(99)),
				mainScheduledProbeP95Ms: milliseconds(delays.percentile(95)),
				mainScheduledProbeP99Ms: milliseconds(delays.percentile(99)),
				mainScheduledProbeCount: delays.count,
			};
			return result;
		},
	};
};
