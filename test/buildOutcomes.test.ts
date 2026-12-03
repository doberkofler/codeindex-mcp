import {once} from 'node:events';
import {appendFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {defineAdapterWatchPlan} from '@codeindex/adapter-sdk';
import {watch} from 'chokidar';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {buildTypeScriptFacts, scanTypeScriptProject, typeScriptExtractor} from '@codeindex/adapter-typescript/index';
import {type ExtractorType} from '../src/adapters/types.ts';
import {type AnalyticsRecorderType} from '../src/core/analytics/recorder.ts';
import {buildGeneration} from '../src/core/generation/buildGeneration.ts';
import {createCodeIndex, type CodeIndex} from '../src/core/generation/codeIndex.ts';
import {IndexDatabase} from '../src/core/storage/database.ts';
import {adapterSetOf} from './helpers/adapters.ts';
import {createFixtureConfig, silentLogger} from './helpers/fixture.ts';
import {createRefreshClock, flushRefresh} from './helpers/refreshCoordinator.ts';

const {join} = path;

vi.mock(import('chokidar'), async (importOriginal) => {
	const {FSWatcher} = await importOriginal();
	return {watch: vi.fn<typeof watch>(() => new FSWatcher())};
});

const openDatabase = (config: ReturnType<typeof createFixtureConfig>['config']): IndexDatabase =>
	IndexDatabase.open(config.databasePath, {
		rootDir: config.rootDir,
		projectFilePath: config.projectFilePath,
		projectId: config.projectId,
		extractorId: config.extractorId,
	});

const driftingExtractor = (shouldDrift: () => boolean): ExtractorType => ({
	...typeScriptExtractor,
	build: (config, scan, _cache): ReturnType<typeof buildTypeScriptFacts> => {
		const facts = buildTypeScriptFacts(config, scan);

		return shouldDrift()
			? {
					...facts,
					validate: (): void => {
						throw new Error('TypeScript input changed during build: src/models.ts');
					},
				}
			: facts;
	},
});

const recordingAnalytics = (events: {event: string; fields: Readonly<Record<string, unknown>> | undefined}[]): AnalyticsRecorderType => ({
	enabled: true,
	path: '',
	record: (event, fields): null => {
		events.push({event, fields});
		return null;
	},
	close: (): void => {
		// The test owns no analytics files.
	},
});

const waitForRefresh = async (index: CodeIndex, expected: string): Promise<void> => {
	await vi.waitFor(
		() => {
			expect(index.getStatus().refresh).toBe(expected);
		},
		{timeout: 10_000, interval: 10},
	);
};

describe('closed build outcomes', () => {
	let cleanup: (() => void) | undefined;

	afterEach(() => {
		cleanup?.();
		cleanup = undefined;
	});

	it('distinguishes reuse, publication, and supersession', async () => {
		const fixture = createFixtureConfig('simple-project');
		({cleanup} = fixture);
		const database = openDatabase(fixture.config);
		let drift = false;

		try {
			const first = await buildGeneration({adapters: adapterSetOf(typeScriptExtractor), config: fixture.config, database, logger: silentLogger, force: true});
			const reused = await buildGeneration({adapters: adapterSetOf(typeScriptExtractor), config: fixture.config, database, logger: silentLogger});

			expect(first.outcome).toBe('published');
			expect(reused.outcome).toBe('reused');
			expect(first.stages).not.toBeNull();

			if (first.stages === null) {
				throw new Error('Expected measured stages');
			}

			expect(Object.values(first.stages).reduce((total, value) => total + value, 0)).toBeLessThanOrEqual(first.durationMs);
			expect(database.extractionArtifactCount()).toBe(0);
			const firstStartedAt = database.getPublishedGeneration()?.startedAt;

			const staleScan = scanTypeScriptProject(fixture.config, []);
			drift = true;
			const superseded = await buildGeneration({
				adapters: adapterSetOf(typeScriptExtractor),
				config: fixture.config,
				database,
				logger: silentLogger,
				force: true,
				scan: staleScan,
				extractor: driftingExtractor(() => drift),
			});

			expect(superseded.outcome).toBe('superseded');
			expect(superseded.generationId).toBe(first.generationId);
			expect(superseded.revision).toBe(first.revision);
			expect(database.getPublishedGeneration()).toMatchObject({id: first.generationId, revision: first.revision, state: 'published'});

			appendFileSync(join(fixture.config.rootDir, 'src', 'models.ts'), '\nexport const afterDrift = 1;\n');
			const published = await buildGeneration({adapters: adapterSetOf(typeScriptExtractor), config: fixture.config, database, logger: silentLogger});

			expect(published.outcome).toBe('published');
			expect(published.revision).toBe(first.revision + 1);
			const secondStartedAt = database.getPublishedGeneration()?.startedAt;

			expect(firstStartedAt).toBeDefined();
			expect(secondStartedAt).toBeDefined();
			expect(Date.parse(secondStartedAt ?? '')).toBeGreaterThanOrEqual(Date.parse(firstStartedAt ?? ''));
			expect(database.getGeneration(first.generationId)).toMatchObject({startedAt: secondStartedAt, completedAt: expect.any(String)});
		} finally {
			database.close();
		}
	});

	it('discards a first superseded candidate instead of persisting a building row', async () => {
		const fixture = createFixtureConfig('simple-project');
		({cleanup} = fixture);
		const database = openDatabase(fixture.config);

		try {
			const scan = scanTypeScriptProject(fixture.config, []);
			const superseded = await buildGeneration({
				adapters: adapterSetOf(typeScriptExtractor),
				config: fixture.config,
				database,
				logger: silentLogger,
				scan,
				extractor: driftingExtractor(() => true),
			});

			expect(superseded.outcome).toBe('superseded');
			expect(superseded.revision).toBe(0);
			expect(database.getPublishedGeneration()).toBeNull();
			expect(database.getGeneration(superseded.generationId)).toBeNull();
		} finally {
			database.close();
		}
	});
});

describe('publication guard', () => {
	it('rolls back when a source addition is reported at publication', async () => {
		const {config, cleanup} = createFixtureConfig('simple-project');
		const database = openDatabase(config);
		const adapters = adapterSetOf(typeScriptExtractor);
		const counter = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT);

		try {
			const baseline = await buildGeneration({config, database, adapters, logger: silentLogger});
			const report = await buildGeneration({
				config,
				database,
				adapters,
				logger: silentLogger,
				force: true,
				changes: [{adapterId: typeScriptExtractor.id, counter}],
				onProgress: ({phase}): void => {
					if (phase === 'publishing') {
						writeFileSync(join(config.rootDir, 'src', 'late.ts'), 'export const late = 1;\n');
						Atomics.add(new Int32Array(counter), 0, 1);
					}
				},
			});

			expect(report).toMatchObject({outcome: 'superseded', revision: baseline.revision});
			expect(database.getPublishedGeneration()).toMatchObject({revision: baseline.revision, fileCount: baseline.fileCount});

			const retried = await buildGeneration({config, database, adapters, logger: silentLogger});
			expect(retried).toMatchObject({outcome: 'published', revision: baseline.revision + 1, fileCount: baseline.fileCount + 1});
		} finally {
			database.close();
			cleanup();
		}
	});
});

describe('mid-build supersession', () => {
	let cleanup: (() => void) | undefined;

	afterEach(() => {
		cleanup?.();
		cleanup = undefined;
	});

	it('retries one mid-build edit and never reports it as a build failure', async () => {
		const fixture = createFixtureConfig('simple-project');
		({cleanup} = fixture);
		const database = openDatabase(fixture.config);
		const events: {event: string; fields: Readonly<Record<string, unknown>> | undefined}[] = [];
		let buildCalls = 0;
		let editOnNextBuild = false;
		const extractor: ExtractorType = {
			...typeScriptExtractor,
			build: (config, scan, _cache) => {
				buildCalls += 1;

				if (editOnNextBuild) {
					editOnNextBuild = false;
					appendFileSync(join(config.rootDir, 'src', 'models.ts'), '\nexport const midBuildEdit = 1;\n');
				}

				return buildTypeScriptFacts(config, scan);
			},
		};
		const index = createCodeIndex(fixture.config, database, silentLogger, {
			watch: false,
			extractor,
			adapters: [extractor],
			analytics: recordingAnalytics(events),
			debounceMs: 100,
		});

		try {
			const baseline = await index.ensureReady();
			const baselineCalls = buildCalls;

			appendFileSync(join(fixture.config.rootDir, 'src', 'models.ts'), '\nexport const triggerRebuild = 1;\n');
			editOnNextBuild = true;
			const superseded = await index.ensureReady();

			expect(baseline.outcome).toBe('published');
			expect(superseded.outcome).toBe('superseded');
			expect(superseded.revision).toBe(baseline.revision);
			expect(index.getStatus().refresh).not.toBe('current');
			expect(index.findSymbols({query: 'formatUser', limit: 1}).items).toHaveLength(1);

			await waitForRefresh(index, 'current');

			expect(buildCalls - baselineCalls).toBe(2);
			expect(index.getStatus().revision).toBeGreaterThan(baseline.revision);
			expect(index.findSymbols({query: 'midBuildEdit', limit: 1}).items).toHaveLength(1);
			expect(events.filter((entry) => entry.event === 'build_superseded')).toHaveLength(1);
			expect(events.filter((entry) => entry.event === 'build_failed')).toHaveLength(0);
			expect(events.filter((entry) => entry.event === 'build_complete')).toHaveLength(2);
		} finally {
			await index.close();
		}
	});
});

type BurstIndexType = Readonly<{
	index: CodeIndex;
	startWatcher: () => (symbol: string, write: boolean) => void;
	holdNextExtraction: () => void;
	releaseExtraction: () => void;
	buildCalls: () => number;
	eventCount: (event: string) => number;
	clearEvents: () => void;
	cleanup: () => void;
}> &
	Pick<ReturnType<typeof createRefreshClock>, 'now' | 'advance'>;

const createBurstIndex = (): BurstIndexType => {
	const {config, cleanup} = createFixtureConfig('simple-project');
	const database = openDatabase(config);
	const {clock, now, advance} = createRefreshClock();
	const extraction = new EventTarget();
	const events: {event: string; fields: Readonly<Record<string, unknown>> | undefined}[] = [];
	let buildCalls = 0;
	let holdExtraction = false;
	const extractor: ExtractorType = {
		...typeScriptExtractor,
		createWatchPlan: () =>
			defineAdapterWatchPlan({
				adapterId: typeScriptExtractor.id,
				adapterVersion: typeScriptExtractor.version,
				knownSourceFiles: ['src/models.ts'],
				inputFiles: [],
				scopes: [{candidateRoots: [''], includeRules: [{kind: 'glob', pattern: '**/*'}], excludeRules: [], sourceRules: [{kind: 'suffix', suffix: '.ts'}]}],
			}),
		build: async (scoped, scan, cache) => {
			buildCalls += 1;
			const facts = buildTypeScriptFacts(scoped, scan, cache);

			if (holdExtraction) {
				holdExtraction = false;
				await once(extraction, 'release');
			}

			// Exercise the scanner safeguard independently of the extractor's validator.
			return {...facts, validate: vi.fn<() => void>()};
		},
	};
	const index = createCodeIndex(config, database, silentLogger, {
		extractor,
		adapters: [extractor],
		analytics: recordingAnalytics(events),
		clock,
		debounceMs: 100,
	});
	const sourcePath = join(config.rootDir, 'src', 'models.ts');
	const startWatcher = (): ((symbol: string, write: boolean) => void) => {
		vi.mocked(watch).mockClear();
		index.start();
		const result = vi.mocked(watch).mock.results.at(0);

		if (result?.type !== 'return') {
			throw new Error('Expected one watcher');
		}

		const watcher = result.value;
		watcher.emit('ready');
		return (symbol, write): void => {
			if (write) {
				appendFileSync(sourcePath, `\nexport const ${symbol} = 1;\n`);
			}

			watcher.emit('all', 'change', sourcePath);
		};
	};

	return {
		index,
		now,
		advance,
		startWatcher,
		holdNextExtraction: (): void => {
			holdExtraction = true;
		},
		releaseExtraction: (): void => {
			extraction.dispatchEvent(new Event('release'));
		},
		buildCalls: (): number => buildCalls,
		eventCount: (event: string): number => events.filter((entry) => entry.event === event).length,
		clearEvents: (): void => {
			events.length = 0;
		},
		cleanup,
	};
};

describe('watcher bursts during extraction', () => {
	it.each([
		{editsSource: false, outcome: 'published', extractions: 1, superseded: 0},
		{editsSource: true, outcome: 'superseded', extractions: 2, superseded: 1},
	])('settles as $outcome and catches up after the final hint', async ({editsSource, outcome, extractions, superseded}) => {
		const {index, now, advance, startWatcher, holdNextExtraction, releaseExtraction, buildCalls, eventCount, clearEvents, cleanup} = createBurstIndex();

		try {
			const baseline = await index.ensureReady();
			const edit = startWatcher();
			await flushRefresh();
			await advance(100);
			clearEvents();
			const baselineCalls = buildCalls();

			holdNextExtraction();
			edit('burstStart', true);
			await advance(100);
			expect(buildCalls() - baselineCalls).toBe(1);

			edit('burstMiddle', editsSource);
			// A burst longer than the debounce still produces one follow-up.
			await advance(200);
			edit('burstFinal', editsSource);
			const finalEditAt = now();
			expect(eventCount('refresh_started')).toBe(1);
			releaseExtraction();
			await flushRefresh();

			expect(index.getStatus().revision).toBe(baseline.revision + (outcome === 'published' ? 1 : 0));
			expect(index.getFreshness()).toMatchObject({state: 'updating', dirtyFileCount: 1});
			expect(() => index.readSymbol({query: 'formatUser', contextLines: 0})).toThrow(expect.objectContaining({code: 'stale_file'}));
			await advance(99);
			expect(index.getFreshness().state).toBe('updating');
			await advance(1);
			expect(index.getFreshness().state).toBe('current');
			expect(now() - finalEditAt).toBe(100);
			expect(index.getStatus().revision).toBe(baseline.revision + 1);
			expect(index.readSymbol({query: editsSource ? 'burstFinal' : 'burstStart', contextLines: 0}).kind).toBe('text');
			expect(buildCalls() - baselineCalls).toBe(extractions);
			expect(eventCount('refresh_superseded')).toBe(superseded);
			expect(eventCount('refresh_started')).toBe(2);
			expect(vi.mocked(watch).mock.calls.map(([target]) => target)).toStrictEqual([index.getStatus().scope.root]);
		} finally {
			releaseExtraction();
			await index.close();
			cleanup();
		}
	});
});
