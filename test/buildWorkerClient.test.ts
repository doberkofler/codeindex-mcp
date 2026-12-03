import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {buildWorkerRunResultFromMessage, runBuildWorkerThread} from '../src/core/generation/buildWorkerClient.ts';
import {createFixtureConfig} from './helpers/fixture.ts';

const runWorkerScript = async (script: string): Promise<unknown> => {
	const directory = mkdtempSync(path.join(tmpdir(), 'code-index-worker-'));
	const workerEntry = path.join(directory, 'worker.mjs');
	const {config, cleanup} = createFixtureConfig('simple-project');

	try {
		writeFileSync(workerEntry, `${script}\n`, {encoding: 'utf8'});
		return await runBuildWorkerThread({
			workerEntry,
			config,
			adapterIds: null,
			descriptors: [],
			force: false,
			ownerId: 'test-owner',
			startedAtEpoch: Date.now(),
			debug: false,
		});
	} finally {
		rmSync(directory, {recursive: true, force: true});
		cleanup();
	}
};

const report = {
	generationId: 'generation',
	revision: 1,
	state: 'published',
	outcome: 'published',
	reused: false,
	durationMs: 12,
	fileCount: 1,
	symbolCount: 2,
	occurrenceCount: 3,
	dependencyEdgeCount: 4,
	dependencyBindingCount: 5,
	diagnosticCount: 6,
	stages: {scanMs: 1, compilerMs: 2, extractionMs: 3, insertionMs: 4, verificationMs: 5, publicationMs: 6},
	persistence: {
		queueWaitMs: 0,
		changedPathCount: 1,
		digestChangedPathCount: 1,
		cascadeAddedPathCount: 0,
		selectedRowCount: 2,
		deletedRowCount: 0,
		writtenRowCount: 2,
		insertionMs: 1,
		rewriteSelectionMs: 0,
		factDeletionMs: 0,
		factInsertionMs: 1,
		countValidationMs: 1,
		semanticValidationMs: 1,
		publicationMetadataMs: 1,
		contentGcMs: 0,
		plannerStatisticsMs: 1,
		commitMs: 1,
		publicationCheckpoint: {
			durationMs: 0,
			mode: 'none',
			busy: false,
			logFrames: 0,
			checkpointedFrames: 0,
			truncated: false,
			failed: false,
		},
		artifactFlushMs: 0,
		artifactFlushFailures: 0,
		postArtifactCheckpoint: {
			durationMs: 0,
			mode: 'none',
			busy: false,
			logFrames: 0,
			checkpointedFrames: 0,
			truncated: false,
			failed: false,
		},
		totalWallMs: 6,
	},
};

const successMessage = (value: unknown): string => JSON.stringify({ok: true, result: {report: value, watchPlans: [], compilerDrifts: [], resources: {}}});

describe('build worker client', () => {
	it('preserves a validated relative-path watch plan across the worker message seam', () => {
		const plan = {
			adapterId: 'fixture',
			adapterVersion: '1.0.0',
			planVersion: 1,
			planId: 'fixture-plan',
			knownSourceFiles: ['src/main.fixture'],
			inputFiles: ['fixture.json'],
			scopes: [
				{
					candidateRoots: ['src'],
					includeRules: [{kind: 'glob', pattern: 'src/**/*'}],
					excludeRules: [],
					sourceRules: [{kind: 'suffix', suffix: '.fixture'}],
				},
			],
		};
		const raw = {result: {report, watchPlans: [plan], compilerDrifts: [], resources: {}}};

		expect(buildWorkerRunResultFromMessage(raw)?.watchPlans).toStrictEqual([plan]);
		expect(buildWorkerRunResultFromMessage({...raw, result: {...raw.result, watchPlans: [{...plan, inputFiles: ['/private/input.json']}]}})).toBeNull();
	});

	it('returns a validated build report', async () => {
		const actual = await runWorkerScript(`import {parentPort} from 'node:worker_threads'; parentPort?.postMessage(${successMessage(report)});`);

		expect(actual).toStrictEqual(report);
	});

	it('accepts a report without stages', async () => {
		const withoutStages = {...report, stages: null};
		const actual = await runWorkerScript(`import {parentPort} from 'node:worker_threads'; parentPort?.postMessage(${successMessage(withoutStages)});`);

		expect(actual).toStrictEqual(withoutStages);
	});

	it('rejects malformed reports and preserves structured worker failures', async () => {
		await expect(
			runWorkerScript(
				`import {parentPort} from 'node:worker_threads'; parentPort?.postMessage(${successMessage({
					generationId: 'generation',
					state: 'unknown',
					outcome: 'published',
				})});`,
			),
		).rejects.toThrow('Index build failed (worker at worker');

		await expect(
			runWorkerScript(
				"import {parentPort} from 'node:worker_threads'; parentPort?.postMessage({ok: false, failure: {outcome: 'failed', cause: 'source-read', stage: 'scan', errno: 'EACCES', project: {name: 'root', file: 'tsconfig.json'}}});",
			),
		).rejects.toThrow('Index build failed (source-read at scan, EACCES, root (tsconfig.json))');
	});
});

describe('SQLite worker failures', () => {
	it('preserves an extended SQLite code and bounded operation through a wrapped worker failure', async () => {
		const failureModule = new URL('../src/core/generation/buildFailure.ts', import.meta.url).href;
		const sqliteModule = new URL('../src/core/storage/sqliteFailure.ts', import.meta.url).href;
		const result = runWorkerScript(`
			import {DatabaseSync} from 'node:sqlite';
			import {parentPort} from 'node:worker_threads';
			import {buildFailureOf} from ${JSON.stringify(failureModule)};
			import {runSqliteOperation} from ${JSON.stringify(sqliteModule)};
			const db = new DatabaseSync(':memory:');
			db.exec('create table confidential (value text unique); insert into confidential values (\\'duplicate\\')');
			try {
				runSqliteOperation('insert-facts', () => {
					try {
						db.exec('insert into confidential values (\\'duplicate\\')');
					} catch (cause) {
						throw new Error('inserting /private/source.ts failed', {cause});
					}
				});
			} catch (error) {
				parentPort?.postMessage({ok: false, failure: buildFailureOf(error, 'persistence')});
			} finally {
				db.close();
			}
		`);

		await expect(result).rejects.toMatchObject({
			message: 'Index build failed (persistence at persistence, ERR_SQLITE_ERROR, SQLite 2067, insert-facts)',
			failure: {sqliteCode: 2067, sqliteOperation: 'insert-facts'},
		});
	});
});

describe('worker report validation', () => {
	it('rejects every report field with a non-numeric or non-boolean value', async () => {
		const fields = [
			'generationId',
			'reused',
			'durationMs',
			'fileCount',
			'symbolCount',
			'occurrenceCount',
			'dependencyEdgeCount',
			'dependencyBindingCount',
			'diagnosticCount',
		] as const;

		await Promise.all(
			fields.map(async (field) => {
				const malformed = JSON.stringify({...report, [field]: field === 'generationId' || field === 'reused' ? 42 : 'invalid'});

				await expect(
					runWorkerScript(`import {parentPort} from 'node:worker_threads'; parentPort?.postMessage(${successMessage(JSON.parse(malformed))});`),
				).rejects.toThrow('Index build failed (worker at worker');
			}),
		);
	});

	it('discards incomplete or non-object stages', async () => {
		const stages = [null, [], {scanMs: 'invalid'}, {scanMs: 1}];
		const actualReports = await Promise.all(
			stages.map(async (value) => {
				const withoutStages = {...report, stages: value};
				const actual = await runWorkerScript(`import {parentPort} from 'node:worker_threads'; parentPort?.postMessage(${successMessage(withoutStages)});`);

				return actual;
			}),
		);

		for (const actual of actualReports) {
			expect(actual).toMatchObject({stages: null});
		}
	});

	it('bounds an unexpected worker error without leaking its message', async () => {
		await expect(runWorkerScript("throw new Error('worker exploded')")).rejects.toThrow('Index build failed (worker at worker');
	});

	it('reports a structured worker failure', async () => {
		await expect(
			runWorkerScript("import {parentPort} from 'node:worker_threads'; parentPort?.postMessage({ok: false, message: 'worker said no'});"),
		).rejects.toThrow('Index build failed (worker at worker');
	});

	it('reports an unexplained non-zero worker exit', async () => {
		await expect(runWorkerScript('process.exit(1);')).rejects.toThrow('Index build failed (worker at worker');
	});
});
