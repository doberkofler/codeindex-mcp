import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {createSourceFileRecord} from '../src/core/generation/sourceFiles.ts';
import {type AdapterCommitType, IndexDatabase} from '../src/core/storage/database.ts';
import {scopedFactIdOf} from '../src/core/storage/factIdentity.ts';
import {verifyPublishedIndex} from '../src/core/generation/verifyIndex.ts';
import {createGenerationFactSeed, type GenerationFactSeedType} from './helpers/generationFacts.ts';

const checkpointControl = vi.hoisted(() => ({fail: false}));

vi.mock(import('../src/core/storage/databaseWal.ts'), async (importOriginal) => {
	const actual = await importOriginal();

	return {
		...actual,
		checkpointWal: (writer: DatabaseSync): ReturnType<typeof actual.checkpointWal> => {
			if (checkpointControl.fail) {
				throw new Error('checkpoint failure');
			}

			return actual.checkpointWal(writer);
		},
	};
});

const PROVENANCE = {
	protocolVersion: 2,
	adapterVersion: '1.0.0',
	packageName: null,
	packageVersion: null,
	compilerVersion: 'test',
	declaredCompilerVersion: null,
	compilerDrift: false,
} as const;

let directory: string | undefined;

const seedOf = (adapterId: string, relativePath: string, symbolCount = 1): GenerationFactSeedType => {
	if (directory === undefined) {
		throw new Error('Test directory is not initialized');
	}

	const absolutePath = path.join(directory, 'workspace', relativePath);
	mkdirSync(path.dirname(absolutePath), {recursive: true});
	writeFileSync(absolutePath, '');
	const seed = createGenerationFactSeed({path: relativePath, symbolCount});

	return {
		...seed,
		adapterId,
		language: adapterId,
		files: [createSourceFileRecord(absolutePath, path.join(directory, 'workspace'))],
	};
};

const adapterOf = (seed: GenerationFactSeedType): AdapterCommitType => ({
	adapterId: seed.adapterId,
	...PROVENANCE,
	coverage: 'present',
	absenceReason: null,
	sourceHash: `${seed.adapterId}-source`,
	configHash: `${seed.adapterId}-config`,
	inputHash: `${seed.adapterId}-input`,
	counts: {
		files: seed.files.length,
		symbols: seed.facts.symbols.length,
		occurrences: seed.facts.occurrences.length,
		dependencyEdges: seed.dependencies.edges.length,
		dependencyBindings: seed.dependencies.bindings.length,
		diagnostics: seed.diagnostics.length,
	},
	stages: {scanMs: 0, compilerMs: 0, extractionMs: 0},
	files: seed.files,
	projects: seed.projects,
	facts: seed.facts,
	dependencies: seed.dependencies,
	diagnostics: seed.diagnostics,
});

const openDatabase = (): IndexDatabase => {
	directory = mkdtempSync(path.join(tmpdir(), 'code-index-publication-hot-path-'));
	return IndexDatabase.open(path.join(directory, 'index.sqlite'), {projectId: 'publication-hot-path'});
};

const publish = (database: IndexDatabase, adapters: readonly AdapterCommitType[]): ReturnType<IndexDatabase['commitAdapters']> => {
	const generationId = 'generation';
	database.createGeneration({id: generationId, sourceHash: 'source', configHash: 'config', inputHash: 'input'});
	return database.commitAdapters({
		generationId,
		adapters,
		mode: 'insert',
		sourceHash: 'source',
		configHash: 'config',
		inputHash: 'input',
	});
};

const revise = (database: IndexDatabase, adapters: readonly AdapterCommitType[]): ReturnType<IndexDatabase['commitAdapters']> =>
	database.commitAdapters({
		generationId: 'generation',
		adapters,
		mode: 'revise',
		sourceHash: 'revised-source',
		configHash: 'revised-config',
		inputHash: 'revised-input',
	});

const cleanupTest = (): void => {
	checkpointControl.fail = false;
	vi.restoreAllMocks();
	if (directory !== undefined) {
		rmSync(directory, {recursive: true, force: true});
	}
	directory = undefined;
};

const factsOf = (adapter: AdapterCommitType): NonNullable<AdapterCommitType['facts']> => {
	if (adapter.facts === undefined) {
		throw new Error('Expected seeded facts');
	}

	return adapter.facts;
};

const firstOf = <ItemType>(items: readonly ItemType[]): ItemType => {
	const [first] = items;

	if (first === undefined) {
		throw new Error('Expected a seeded item');
	}

	return first;
};

const withoutFactsOf = (adapter: AdapterCommitType): Omit<AdapterCommitType, 'facts' | 'dependencies' | 'diagnostics'> => {
	const {
		adapterId,
		protocolVersion,
		adapterVersion,
		packageName,
		packageVersion,
		compilerVersion,
		declaredCompilerVersion,
		compilerDrift,
		coverage,
		absenceReason,
		sourceHash,
		configHash,
		inputHash,
		counts,
		stages,
		files,
		projects,
	} = adapter;
	return {
		adapterId,
		protocolVersion,
		adapterVersion,
		packageName,
		packageVersion,
		compilerVersion,
		declaredCompilerVersion,
		compilerDrift,
		coverage,
		absenceReason,
		sourceHash,
		configHash,
		inputHash,
		counts,
		stages,
		files,
		projects,
	};
};

describe('publication rollback isolation', () => {
	afterEach(cleanupTest);

	it('increments only successfully published adapter revisions', () => {
		const database = openDatabase();

		try {
			const typescript = adapterOf(seedOf('typescript', 'src/example.ts'));
			const oracle = adapterOf(seedOf('oracle', 'db/example.sql'));
			const baseline = publish(database, [typescript, oracle]);

			expect(database.getGenerationAdapters('generation').map(({adapterId, revision}) => [adapterId, revision])).toStrictEqual([
				['oracle', 1],
				['typescript', 1],
			]);

			revise(database, [typescript]);
			expect(database.getGenerationAdapters('generation').map(({adapterId, revision}) => [adapterId, revision])).toStrictEqual([
				['oracle', 1],
				['typescript', 2],
			]);

			const facts = factsOf(typescript);
			const firstSymbol = firstOf(facts.symbols);
			const malformed: AdapterCommitType = {
				...typescript,
				facts: {...facts, symbols: [{...firstSymbol, enclosingId: 'missing-parent'}, ...facts.symbols.slice(1)]},
			};

			expect(() => revise(database, [malformed])).toThrow(/FOREIGN KEY constraint failed/u);
			expect(database.getPublishedGeneration()?.revision).toBe(baseline.revision + 1);
			expect(database.getGenerationAdapters('generation').map(({adapterId, revision}) => [adapterId, revision])).toStrictEqual([
				['oracle', 1],
				['typescript', 2],
			]);

			const absent: AdapterCommitType = {
				...withoutFactsOf(typescript),
				coverage: 'absent',
				absenceReason: 'tool-missing',
				counts: {files: 0, symbols: 0, occurrences: 0, dependencyEdges: 0, dependencyBindings: 0, diagnostics: 0},
				files: [],
				projects: [],
			};
			revise(database, [absent]);

			expect(database.getGenerationAdapters('generation').map(({adapterId, revision, coverage}) => [adapterId, revision, coverage])).toStrictEqual([
				['oracle', 1, 'present'],
				['typescript', 3, 'absent'],
			]);
		} finally {
			database.close();
		}
	});
});

describe('publication rewrite scope', () => {
	afterEach(cleanupTest);

	it.each([false, true])('preserves cross-file occurrences when a symbol changes (cross-file surface origin: %s)', (withOrigin) => {
		const database = openDatabase();
		try {
			const seed = seedOf('typescript', 'src/definition.ts', 2);
			const consumer = seedOf('typescript', 'src/consumer.ts');
			const consumerPath = firstOf(consumer.files).path;
			const definition = firstOf(seed.facts.occurrences);
			const member = firstOf(seed.facts.symbols.slice(1));
			const rootBinding = firstOf(seed.facts.bindings.filter(({symbolId}) => symbolId === definition.symbolId));
			const localBinding = firstOf(seed.facts.bindings.filter(({symbolId}) => symbolId === member.id));
			const reference = {
				...definition,
				path: consumerPath,
				role: 'reference' as const,
			};
			const adapter = adapterOf({
				...seed,
				files: [...seed.files, ...consumer.files],
				facts: {
					...seed.facts,
					symbols: seed.facts.symbols.map((symbol) => (symbol.id === member.id ? {...symbol, path: consumerPath} : symbol)),
					occurrences: [
						...seed.facts.occurrences.map((occurrence) => (occurrence.symbolId === member.id ? {...occurrence, path: consumerPath} : occurrence)),
						reference,
					],
					bindingSites: seed.facts.bindingSites.map((site) => (site.bindingId === localBinding.bindingId ? {...site, path: consumerPath} : site)),
					surfaceOrigins: withOrigin
						? [
								{
									bindingId: localBinding.bindingId,
									rootBindingId: rootBinding.bindingId,
									rootKey: rootBinding.bindingKey,
									context: firstOf(seed.projects).name,
									relativeKey: 'member',
								},
							]
						: [],
				},
			});
			publish(database, [adapter]);
			if (directory === undefined) {
				throw new Error('Test directory is not initialized');
			}
			using reader = new DatabaseSync(path.join(directory, 'index.sqlite'), {readOnly: true});
			const readConsumer = reader.prepare(
				`select f.file_key, o.occurrence_key, o.symbol_key from file f
				 join occurrence o on o.file_key = f.file_key where f.path = 'src/consumer.ts' and o.role = 'reference'`,
			);
			const before = firstOf(readConsumer.all());
			const facts = factsOf(adapter);
			const symbols = facts.symbols.map((symbol) => (symbol.id === definition.symbolId ? {...symbol, qualifiedName: 'updated'} : symbol));
			const report = revise(database, [{...adapter, facts: {...facts, symbols}}]);
			expect(report.changedPaths).toStrictEqual(withOrigin ? [consumerPath, 'src/definition.ts'] : ['src/definition.ts']);
			expect(report.persistence).toMatchObject({digestChangedPathCount: 1, cascadeAddedPathCount: withOrigin ? 1 : 0});
			expect(readConsumer.get()).toStrictEqual(before);
			expect(database.countRows('generation', 'surface_binding_origin')).toBe(withOrigin ? 1 : 0);
			database.verifyIntegrity();
		} finally {
			database.close();
		}
	});
});

describe('publication checks and COMMIT enforcement', () => {
	afterEach(cleanupTest);

	it('rolls back a revision cancelled during insertion', () => {
		const database = openDatabase();

		try {
			const adapter = adapterOf(seedOf('typescript', 'src/example.ts'));
			const baseline = publish(database, [adapter]);
			let checks = 0;

			expect(() =>
				database.commitAdapters({
					generationId: baseline.generationId,
					adapters: [adapter],
					mode: 'revise',
					sourceHash: 'cancelled-source',
					configHash: 'cancelled-config',
					inputHash: 'cancelled-input',
					isCancelled: () => {
						checks += 1;
						return checks >= 8;
					},
				}),
			).toThrow(/cancel/u);
			expect(checks).toBeGreaterThanOrEqual(8);
			expect(database.getPublishedGeneration()).toMatchObject({
				id: baseline.generationId,
				revision: baseline.revision,
				sourceHash: 'source',
				configHash: 'config',
				inputHash: 'input',
			});
		} finally {
			database.close();
		}
	});

	it.each([
		['one', ['typescript']],
		['two', ['typescript', 'oracle']],
	] as const)('executes no database-wide checks for a %s-adapter revision', (_label, adapterIds) => {
		const database = openDatabase();

		try {
			const adapters = adapterIds.map((adapterId, index) => adapterOf(seedOf(adapterId, index === 0 ? 'src/example.ts' : 'db/example.sql')));
			publish(database, adapters);
			const prepare = vi.spyOn(DatabaseSync.prototype, 'prepare');

			const report = revise(database, adapters);
			const statements = prepare.mock.calls.map(([sql]) => sql.toLowerCase());

			expect(statements.some((sql) => sql.includes('foreign_key_check') || sql.includes('quick_check'))).toBe(false);
			expect(report).toMatchObject({
				persistence: {
					changedPathCount: expect.any(Number),
					selectedRowCount: expect.any(Number),
					deletedRowCount: expect.any(Number),
					writtenRowCount: expect.any(Number),
					countValidationMs: expect.any(Number),
					semanticValidationMs: expect.any(Number),
					publicationMetadataMs: expect.any(Number),
					contentGcMs: expect.any(Number),
					plannerStatisticsMs: expect.any(Number),
					commitMs: expect.any(Number),
					publicationCheckpoint: {
						durationMs: expect.any(Number),
						busy: expect.any(Boolean),
						logFrames: expect.any(Number),
						checkpointedFrames: expect.any(Number),
					},
					totalWallMs: expect.any(Number),
				},
			});
		} finally {
			database.close();
		}
	});
});

describe('publication failure isolation', () => {
	afterEach(cleanupTest);

	it('rejects a deferred FK violation at COMMIT and preserves the prior publication', () => {
		const database = openDatabase();

		try {
			const adapter = adapterOf(seedOf('typescript', 'src/example.ts'));
			const baseline = publish(database, [adapter]);
			const beforeGeneration = database.getPublishedGeneration();
			const beforeAdapters = database.getGenerationAdapters('generation');
			const facts = factsOf(adapter);
			const firstSymbol = firstOf(facts.symbols);
			const persistedSymbolId = scopedFactIdOf(adapter.adapterId, firstSymbol.id);
			const beforeSymbol = database.getSymbol('generation', persistedSymbolId);

			const malformed: AdapterCommitType = {
				...adapter,
				facts: {
					...facts,
					symbols: [{...firstSymbol, enclosingId: 'missing-parent'}, ...facts.symbols.slice(1)],
				},
			};

			expect(() => revise(database, [malformed])).toThrow(/FOREIGN KEY constraint failed/u);
			expect(database.getPublishedGeneration()).toStrictEqual(beforeGeneration);
			expect(database.getGenerationAdapters('generation')).toStrictEqual(beforeAdapters);
			expect(database.countRows('generation', 'symbol')).toBe(baseline.counts.symbols);
			expect(database.getSymbol('generation', persistedSymbolId)).toStrictEqual(beforeSymbol);

			const recovered = revise(database, [adapter]);
			expect(recovered.revision).toBe(baseline.revision + 1);
		} finally {
			database.close();
		}
	});

	it('reports a publication-checkpoint failure without reversing the committed revision', () => {
		const database = openDatabase();

		try {
			const adapter = adapterOf(seedOf('typescript', 'src/example.ts'));
			const baseline = publish(database, [adapter]);
			checkpointControl.fail = true;

			const report = revise(database, [adapter]);

			expect(report.revision).toBe(baseline.revision + 1);
			expect(report.persistence.publicationCheckpoint).toMatchObject({mode: 'failed', failed: true});
			expect(database.getPublishedGeneration()?.revision).toBe(report.revision);
		} finally {
			database.close();
		}
	});
});

describe('changed-adapter validation and explicit verification', () => {
	afterEach(cleanupTest);

	it('rolls back changed-adapter count and semantic validation failures', () => {
		const database = openDatabase();

		try {
			const adapter = adapterOf(seedOf('typescript', 'src/example.ts'));
			const baseline = publish(database, [adapter]);
			const facts = factsOf(adapter);
			const occurrence = firstOf(facts.occurrences);
			const bindingContext = firstOf(facts.bindingContexts);

			const duplicateContext: AdapterCommitType = {
				...adapter,
				facts: {
					...facts,
					occurrences: [{...occurrence, contexts: [...(occurrence.contexts ?? []), ...(occurrence.contexts ?? [])]}],
				},
			};
			expect(() => revise(database, [duplicateContext])).toThrow(/occurrence_context/u);
			expect(database.getPublishedGeneration()?.revision).toBe(baseline.revision);

			const unmatchedContext: AdapterCommitType = {
				...adapter,
				projects: [
					...adapter.projects,
					{name: 'other', projectFile: 'tsconfig.other.json', configHash: 'other', projectFileCount: 1, configDiagnosticCount: 0},
				],
				facts: {
					...facts,
					bindingContexts: [...facts.bindingContexts, {...bindingContext, context: 'other'}],
				},
			};
			expect(() => revise(database, [unmatchedContext])).toThrow(/matching symbol context/u);
			expect(database.getPublishedGeneration()?.revision).toBe(baseline.revision);
			expect(database.getGenerationAdapters('generation')).toHaveLength(1);
		} finally {
			database.close();
		}
	});

	it('retains full integrity, FK, and metadata-count checks in explicit verification', () => {
		const database = openDatabase();

		try {
			publish(database, [adapterOf(seedOf('typescript', 'src/example.ts'))]);
			const generation = database.getPublishedGeneration();
			const prepare = vi.spyOn(DatabaseSync.prototype, 'prepare');

			if (generation === null) {
				throw new Error('Expected a published generation');
			}

			expect(verifyPublishedIndex(database, generation)).toMatchObject({integrity: 'ok', metadataMatches: true});
			const statements = prepare.mock.calls.map(([sql]) => sql.toLowerCase());
			expect(statements.some((sql) => sql.includes('integrity_check'))).toBe(true);
			expect(statements.some((sql) => sql.includes('foreign_key_check'))).toBe(true);
			expect(statements.filter((sql) => sql.includes('count(*)'))).not.toHaveLength(0);
		} finally {
			database.close();
		}
	});
});
