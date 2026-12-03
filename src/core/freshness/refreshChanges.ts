import {z} from 'zod';

export const RefreshChangesSchema = z.array(
	z.object({
		adapterId: z.string(),
		counter: z.instanceof(SharedArrayBuffer).refine((buffer) => buffer.byteLength === Int32Array.BYTES_PER_ELEMENT),
	}),
);

/** Attempt-local watcher counters shared with the build worker, one per selected adapter. */
export type RefreshChangesType = readonly Readonly<z.infer<typeof RefreshChangesSchema>[number]>[];
