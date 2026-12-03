const PROBE_INTERVAL_MS = 25;

/**
 * Measures host-to-worker round trips with at most one outstanding message.
 * The age of an unanswered probe is a lower bound, including when a blocked
 * build returns its result before it can reply to the probe.
 *
 * @param send - Posts one probe to the build worker.
 * @returns Operations to acknowledge probes and stop with aggregate timings.
 */
export const startBuildWorkerProbe = (send: () => void): Readonly<{acknowledge: () => void; stop: () => Readonly<Record<string, number>>}> => {
	let sentAt: number | null = null;
	let count = 0;
	let maxRoundTrip = 0;
	const timer = setInterval(() => {
		if (sentAt === null) {
			sentAt = performance.now();
			send();
		}
	}, PROBE_INTERVAL_MS);
	timer.unref();

	return {
		acknowledge: (): void => {
			if (sentAt !== null) {
				maxRoundTrip = Math.max(maxRoundTrip, performance.now() - sentAt);
				count += 1;
				sentAt = null;
			}
		},
		stop: (): Readonly<Record<string, number>> => {
			clearInterval(timer);
			return {
				buildWorkerProbeIntervalMs: PROBE_INTERVAL_MS,
				buildWorkerProbeCount: count,
				buildWorkerProbeMaxRoundTripMs: Math.round(maxRoundTrip),
				buildWorkerProbePendingMs: sentAt === null ? 0 : Math.round(performance.now() - sentAt),
			};
		},
	};
};
